import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import type {
  TsNavDiagnostic,
  TsNavDiagnosticsParams,
  TsNavDiagnosticsResult
} from '../shared/ts-navigation-types'

type EslintJsonMessage = {
  line?: number
  column?: number
  endLine?: number
  endColumn?: number
  message?: string
  severity?: number
  ruleId?: string | null
}

type EslintJsonFileResult = {
  messages?: EslintJsonMessage[]
}

const ESLINT_TIMEOUT_MS = 15_000
const activeRunsByFile = new Map<string, ChildProcessWithoutNullStreams>()

function findEslintWalkingUp(startDir: string): string | null {
  let currentDir = path.resolve(startDir)
  for (let depth = 0; depth < 8; depth += 1) {
    const candidate = path.join(currentDir, 'node_modules', 'eslint', 'bin', 'eslint.js')
    if (existsSync(candidate)) {
      return candidate
    }
    const parentDir = path.dirname(currentDir)
    if (parentDir === currentDir) {
      break
    }
    currentDir = parentDir
  }
  return null
}

function resolveLocalEslintBin(worktreePath: string, filePath?: string): string | null {
  if (filePath) {
    const fromFile = findEslintWalkingUp(path.dirname(filePath))
    if (fromFile) {
      return fromFile
    }
  }
  return findEslintWalkingUp(worktreePath)
}

function parseEslintOutput(stdout: string): TsNavDiagnostic[] {
  const trimmed = stdout.trim()
  if (!trimmed) {
    return []
  }
  const jsonStart = trimmed.indexOf('[')
  if (jsonStart === -1) {
    return []
  }
  let parsed: EslintJsonFileResult[]
  try {
    parsed = JSON.parse(trimmed.slice(jsonStart)) as EslintJsonFileResult[]
  } catch {
    return []
  }
  const messages = Array.isArray(parsed) ? (parsed[0]?.messages ?? []) : []
  const diagnostics: TsNavDiagnostic[] = []
  for (const msg of messages) {
    if (!msg.message) {
      continue
    }
    const startLine = Math.max(1, msg.line ?? 1)
    const startColumn = Math.max(1, msg.column ?? 1)
    const endLine = Math.max(startLine, msg.endLine ?? startLine)
    const endColumn = Math.max(startColumn + 1, msg.endColumn ?? startColumn + 1)
    diagnostics.push({
      startLine,
      startColumn,
      endLine,
      endColumn,
      message: msg.message,
      severity: msg.severity === 2 ? 'error' : 'warning',
      code: msg.ruleId ?? undefined,
      source: 'eslint'
    })
  }
  return diagnostics
}

export async function runLocalEslintDiagnostics(
  params: TsNavDiagnosticsParams
): Promise<TsNavDiagnosticsResult> {
  if (!params.worktreePath || !params.filePath) {
    return { diagnostics: [] }
  }
  const eslintBin = resolveLocalEslintBin(params.worktreePath, params.filePath)
  if (!eslintBin) {
    return { diagnostics: [] }
  }

  const key = path.resolve(params.filePath).toLowerCase()
  const existing = activeRunsByFile.get(key)
  if (existing) {
    try {
      existing.kill()
    } catch {
      // Ignore already-exited run.
    }
    activeRunsByFile.delete(key)
  }

  return new Promise<TsNavDiagnosticsResult>((resolve) => {
    const child = spawn(
      process.execPath,
      [eslintBin, '--stdin', '--stdin-filename', params.filePath, '--format', 'json'],
      {
        cwd: path.resolve(params.worktreePath),
        env: {
          ...process.env,
          ELECTRON_RUN_AS_NODE: '1'
        },
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true
      }
    )

    activeRunsByFile.set(key, child)
    let stdout = ''
    let settled = false

    const finish = (diagnostics: TsNavDiagnostic[]): void => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      if (activeRunsByFile.get(key) === child) {
        activeRunsByFile.delete(key)
      }
      resolve({ diagnostics })
    }

    const timer = setTimeout(() => {
      try {
        child.kill()
      } catch {
        // Ignore kill errors.
      }
      finish([])
    }, ESLINT_TIMEOUT_MS)

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8')
    })

    child.on('error', () => finish([]))
    child.on('close', () => finish(parseEslintOutput(stdout)))

    child.stdin.end(params.content, 'utf8')
  })
}
