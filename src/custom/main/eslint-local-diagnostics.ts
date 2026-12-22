import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import path from 'node:path'
import type { TsNavDiagnosticsParams, TsNavDiagnosticsResult } from '../shared/ts-navigation-types'
import {
  normalizeEslintMessages,
  resolveEslintProject,
  type RawEslintMessage,
  type ResolvedEslintProject
} from './eslint-project-resolver'
import { ESLINT_WORKER_RESPONSE_PREFIX, ESLINT_WORKER_SCRIPT } from './eslint-worker-script'

const REQUEST_TIMEOUT_MS = 20_000
const MAX_ACTIVE_WORKERS = 3
const WORKER_IDLE_TIMEOUT_MS = 5 * 60_000
const PROJECT_CACHE_TTL_MS = 5_000

type PendingLintRequest = {
  id: number
  fileKey: string
  resolve: (result: TsNavDiagnosticsResult) => void
  timer: ReturnType<typeof setTimeout>
}

type WorkerResponse = {
  id?: number
  messages?: RawEslintMessage[]
}

function normalizeKey(targetPath: string): string {
  const resolved = path.resolve(targetPath)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

class EslintWorkerProcess {
  private readonly project: ResolvedEslintProject
  private child: ChildProcessWithoutNullStreams | null = null
  private seq = 0
  private pending = new Map<number, PendingLintRequest>()
  private stdoutBuffer = ''
  private lastUsedAt = Date.now()
  private idleTimer: ReturnType<typeof setTimeout> | null = null
  private disposed = false

  constructor(project: ResolvedEslintProject) {
    this.project = project
  }

  getLastUsedAt(): number {
    return this.lastUsedAt
  }

  matchesProject(project: ResolvedEslintProject): boolean {
    return (
      normalizeKey(this.project.configPath) === normalizeKey(project.configPath) &&
      normalizeKey(this.project.eslintPkgDir) === normalizeKey(project.eslintPkgDir) &&
      this.project.configType === project.configType
    )
  }

  private resetIdleTimer(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer)
    }
    this.idleTimer = setTimeout(() => {
      if (this.pending.size === 0) {
        this.stopChild()
      }
    }, WORKER_IDLE_TIMEOUT_MS)
    this.idleTimer.unref?.()
  }

  private ensureStarted(): ChildProcessWithoutNullStreams | null {
    this.lastUsedAt = Date.now()
    this.resetIdleTimer()
    if (this.disposed) {
      return null
    }
    if (this.child && !this.child.killed && this.child.exitCode === null) {
      return this.child
    }

    const child = spawn(process.execPath, ['-e', ESLINT_WORKER_SCRIPT], {
      cwd: this.project.configDir,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        ORCA_ESLINT_PKG_DIR: this.project.eslintPkgDir,
        ORCA_ESLINT_CONFIG_DIR: this.project.configDir,
        ORCA_ESLINT_CONFIG_PATH: this.project.configPath,
        ORCA_ESLINT_CONFIG_TYPE: this.project.configType
      },
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    })

    this.child = child
    this.stdoutBuffer = ''
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => this.handleStdout(chunk))
    // Drain stderr so plugin warnings never stall the pipe.
    child.stderr.resume()

    const onStop = (): void => {
      if (this.child === child) {
        this.child = null
      }
      this.resolveAllPendingEmpty()
    }
    child.on('exit', onStop)
    child.on('error', onStop)
    return child
  }

  private handleStdout(chunk: string): void {
    this.stdoutBuffer += chunk
    let newlineIdx = this.stdoutBuffer.indexOf('\n')
    while (newlineIdx !== -1) {
      const line = this.stdoutBuffer.slice(0, newlineIdx).replace(/\r$/, '')
      this.stdoutBuffer = this.stdoutBuffer.slice(newlineIdx + 1)
      if (line.startsWith(ESLINT_WORKER_RESPONSE_PREFIX)) {
        this.handleResponseLine(line.slice(ESLINT_WORKER_RESPONSE_PREFIX.length))
      }
      newlineIdx = this.stdoutBuffer.indexOf('\n')
    }
  }

  private handleResponseLine(rawJson: string): void {
    let parsed: WorkerResponse
    try {
      parsed = JSON.parse(rawJson) as WorkerResponse
    } catch {
      return
    }
    if (typeof parsed.id !== 'number') {
      return
    }
    const entry = this.pending.get(parsed.id)
    if (!entry) {
      return
    }
    this.pending.delete(parsed.id)
    clearTimeout(entry.timer)
    const diagnostics = Array.isArray(parsed.messages)
      ? normalizeEslintMessages(parsed.messages)
      : []
    entry.resolve({ diagnostics })
  }

  private resolveAllPendingEmpty(): void {
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer)
      entry.resolve({ diagnostics: [] })
    }
    this.pending.clear()
  }

  private stopChild(): void {
    if (this.child) {
      try {
        this.child.kill()
      } catch {
        // Ignore already-exited worker.
      }
      this.child = null
    }
    this.resolveAllPendingEmpty()
  }

  cancelFile(filePath: string): void {
    const key = normalizeKey(filePath)
    for (const [id, entry] of this.pending.entries()) {
      if (entry.fileKey === key) {
        clearTimeout(entry.timer)
        this.pending.delete(id)
        entry.resolve({ diagnostics: [] })
      }
    }
    if (this.child && !this.child.killed && this.child.exitCode === null) {
      try {
        this.child.stdin.write(`${JSON.stringify({ type: 'cancel', filePath })}\n`)
      } catch {
        // Ignore broken stdin pipe.
      }
    }
  }

  lintText(filePath: string, content: string): Promise<TsNavDiagnosticsResult> {
    const child = this.ensureStarted()
    if (!child) {
      return Promise.resolve({ diagnostics: [] })
    }

    const fileKey = normalizeKey(filePath)
    // Supersede any in-flight request for the same file so callers never wait on stale runs.
    for (const [id, entry] of this.pending.entries()) {
      if (entry.fileKey === fileKey) {
        clearTimeout(entry.timer)
        this.pending.delete(id)
        entry.resolve({ diagnostics: [] })
      }
    }

    const id = ++this.seq
    return new Promise<TsNavDiagnosticsResult>((resolve) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) {
          resolve({ diagnostics: [] })
          // Recycle a hung worker so subsequent edits recover cleanly.
          this.stopChild()
        }
      }, REQUEST_TIMEOUT_MS)

      this.pending.set(id, { id, fileKey, resolve, timer })
      try {
        child.stdin.write(`${JSON.stringify({ id, filePath, content })}\n`)
      } catch {
        clearTimeout(timer)
        this.pending.delete(id)
        resolve({ diagnostics: [] })
      }
    })
  }

  dispose(): void {
    this.disposed = true
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }
    this.stopChild()
  }
}

type CachedProjectEntry = {
  project: ResolvedEslintProject | null
  expiresAt: number
}

export class EslintDiagnosticsManager {
  private readonly workers = new Map<string, EslintWorkerProcess>()
  private readonly projectCache = new Map<string, CachedProjectEntry>()

  private resolveProjectCached(
    worktreePath: string,
    filePath: string
  ): ResolvedEslintProject | null {
    const dirKey = `${normalizeKey(worktreePath)}\0${normalizeKey(path.dirname(filePath))}`
    const now = Date.now()
    const cached = this.projectCache.get(dirKey)
    if (cached && cached.expiresAt > now) {
      return cached.project
    }
    const resolved = resolveEslintProject(worktreePath, filePath)
    this.projectCache.set(dirKey, { project: resolved, expiresAt: now + PROJECT_CACHE_TTL_MS })
    return resolved
  }

  private getOrCreateWorker(project: ResolvedEslintProject): EslintWorkerProcess {
    const key = normalizeKey(project.configDir)
    const existing = this.workers.get(key)
    if (existing) {
      if (existing.matchesProject(project)) {
        return existing
      }
      existing.dispose()
      this.workers.delete(key)
    }

    if (this.workers.size >= MAX_ACTIVE_WORKERS) {
      let oldestKey: string | null = null
      let oldestTime = Number.POSITIVE_INFINITY
      for (const [candidateKey, worker] of this.workers.entries()) {
        const lastUsed = worker.getLastUsedAt()
        if (lastUsed < oldestTime) {
          oldestTime = lastUsed
          oldestKey = candidateKey
        }
      }
      if (oldestKey !== null) {
        this.workers.get(oldestKey)?.dispose()
        this.workers.delete(oldestKey)
      }
    }

    const created = new EslintWorkerProcess(project)
    this.workers.set(key, created)
    return created
  }

  async getDiagnostics(params: TsNavDiagnosticsParams): Promise<TsNavDiagnosticsResult> {
    if (!params.worktreePath || !params.filePath) {
      return { diagnostics: [] }
    }
    const project = this.resolveProjectCached(params.worktreePath, params.filePath)
    if (!project) {
      return { diagnostics: [] }
    }
    try {
      return await this.getOrCreateWorker(project).lintText(params.filePath, params.content)
    } catch {
      return { diagnostics: [] }
    }
  }

  cancelFile(filePath: string): void {
    if (!filePath) {
      return
    }
    for (const worker of this.workers.values()) {
      worker.cancelFile(filePath)
    }
  }

  disposeAll(): void {
    for (const worker of this.workers.values()) {
      worker.dispose()
    }
    this.workers.clear()
    this.projectCache.clear()
  }
}

const defaultManager = new EslintDiagnosticsManager()

export function runLocalEslintDiagnostics(
  params: TsNavDiagnosticsParams
): Promise<TsNavDiagnosticsResult> {
  return defaultManager.getDiagnostics(params)
}

export function cancelLocalEslintForFile(filePath: string): void {
  defaultManager.cancelFile(filePath)
}

export function disposeLocalEslintDiagnostics(): void {
  defaultManager.disposeAll()
}
