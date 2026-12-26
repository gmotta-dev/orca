import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import path from 'node:path'
import type {
  TsNavCompletionDetailResult,
  TsNavCompletionsResult,
  TsNavDefinitionResult,
  TsNavDiagnosticsResult,
  TsNavHoverResult,
  TsNavReferencesResult
} from '../shared/ts-navigation-types'
import {
  buildTsOpenArgs,
  drainTsServerFrames,
  mapTsServerCompletionDetail,
  mapTsServerCompletions,
  mapTsServerDiagnostics,
  spanToTsNavLocation,
  spawnTsServerChild,
  toTsServerPath,
  type TsServerCompletionDetailEntry,
  type TsServerCompletionEntry,
  type TsServerDiagnostic,
  type TsServerResponseMessage,
  type TsServerSpan
} from './ts-server-protocol'

type PendingRequest = {
  resolve: (body: unknown) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

const REQUEST_TIMEOUT_MS = 45_000

export class TsServerProcess {
  private readonly worktreePath: string
  private readonly tsServerScript?: string
  private child: ChildProcessWithoutNullStreams | null = null
  private seq = 0
  private pending = new Map<number, PendingRequest>()
  private syncedContent = new Map<string, string>()
  private stdoutBuffer: Buffer = Buffer.alloc(0)
  private lastUsedAt = Date.now()
  private disposed = false

  constructor(worktreePath: string, tsServerScript?: string) {
    this.worktreePath = path.resolve(worktreePath)
    this.tsServerScript = tsServerScript
  }

  getLastUsedAt(): number {
    return this.lastUsedAt
  }

  private ensureStarted(hintFilePath?: string): ChildProcessWithoutNullStreams {
    this.lastUsedAt = Date.now()
    if (this.child && !this.child.killed && this.child.exitCode === null) {
      return this.child
    }

    const child = spawnTsServerChild(this.worktreePath, hintFilePath, this.tsServerScript)
    this.child = child
    this.stdoutBuffer = Buffer.alloc(0)
    this.syncedContent.clear()
    child.stdout.on('data', (chunk: Buffer) => this.handleStdoutChunk(chunk))
    const handleStop = (error: Error): void => {
      this.rejectAllPending(error)
      if (this.child === child) {
        this.child = null
        this.syncedContent.clear()
      }
    }
    child.on('exit', () => handleStop(new Error('tsserver exited')))
    child.on('error', handleStop)
    return child
  }

  private handleStdoutChunk(chunk: Buffer): void {
    const combined =
      this.stdoutBuffer.length === 0 ? chunk : Buffer.concat([this.stdoutBuffer, chunk])
    this.stdoutBuffer = drainTsServerFrames(combined, (bodyText) => this.handleMessage(bodyText))
  }

  private handleMessage(rawJson: string): void {
    let parsed: TsServerResponseMessage
    try {
      parsed = JSON.parse(rawJson) as TsServerResponseMessage
    } catch {
      return
    }

    if (parsed.type !== 'response' || typeof parsed.request_seq !== 'number') {
      return
    }

    const entry = this.pending.get(parsed.request_seq)
    if (!entry) {
      return
    }
    this.pending.delete(parsed.request_seq)
    clearTimeout(entry.timer)

    if (parsed.success === false) {
      entry.reject(new Error(parsed.message ?? 'tsserver request failed'))
    } else {
      entry.resolve(parsed.body)
    }
  }

  private rejectAllPending(error: Error): void {
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer)
      entry.reject(error)
    }
    this.pending.clear()
  }

  private sendNotification(
    command: string,
    args: Record<string, unknown>,
    hintFilePath?: string
  ): void {
    if (this.disposed) {
      return
    }
    const child = this.ensureStarted(hintFilePath)
    this.seq += 1
    child.stdin.write(
      `${JSON.stringify({ seq: this.seq, type: 'request', command, arguments: args })}\n`
    )
  }

  private sendRequest<T>(
    command: string,
    args: Record<string, unknown>,
    hintFilePath?: string
  ): Promise<T> {
    if (this.disposed) {
      return Promise.reject(new Error('tsserver is disposed'))
    }
    const child = this.ensureStarted(hintFilePath)
    this.seq += 1
    const requestSeq = this.seq

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestSeq)
        reject(new Error(`tsserver request "${command}" timed out`))
      }, REQUEST_TIMEOUT_MS)

      this.pending.set(requestSeq, {
        resolve: (body) => resolve(body as T),
        reject,
        timer
      })

      child.stdin.write(
        `${JSON.stringify({ seq: requestSeq, type: 'request', command, arguments: args })}\n`
      )
    })
  }

  private ensureFileOpen(filePath: string, content?: string): void {
    if (typeof content === 'string') {
      this.syncFile(filePath, content)
      return
    }
    const normalized = toTsServerPath(filePath)
    if (!this.syncedContent.has(normalized)) {
      this.sendNotification('open', buildTsOpenArgs(this.worktreePath, filePath), filePath)
    }
  }

  syncFile(filePath: string, content: string): void {
    const normalized = toTsServerPath(filePath)
    if (this.syncedContent.get(normalized) === content) {
      this.lastUsedAt = Date.now()
      return
    }
    this.sendNotification('open', buildTsOpenArgs(this.worktreePath, filePath, content), filePath)
    this.syncedContent.set(normalized, content)
  }

  closeFile(filePath: string): void {
    if (!this.child) {
      return
    }
    const normalized = toTsServerPath(filePath)
    if (!this.syncedContent.has(normalized)) {
      return
    }
    this.syncedContent.delete(normalized)
    this.sendNotification('close', { file: normalized })
  }

  private positionRequest<T>(
    command: string,
    params: { filePath: string; line: number; column: number; content?: string },
    extra?: Record<string, unknown>
  ): Promise<T> {
    this.ensureFileOpen(params.filePath, params.content)
    return this.sendRequest<T>(command, {
      file: toTsServerPath(params.filePath),
      line: params.line,
      offset: params.column,
      ...extra
    })
  }

  async getDefinition(params: {
    filePath: string
    line: number
    column: number
    content?: string
  }): Promise<TsNavDefinitionResult> {
    const body = await this.positionRequest<{ definitions?: TsServerSpan[] }>(
      'definitionAndBoundSpan',
      params
    )
    return {
      locations: (Array.isArray(body?.definitions) ? body.definitions : []).map(spanToTsNavLocation)
    }
  }

  async getReferences(params: {
    filePath: string
    line: number
    column: number
    content?: string
  }): Promise<TsNavReferencesResult> {
    const body = await this.positionRequest<{ refs?: TsServerSpan[] }>('references', params)
    return { locations: (Array.isArray(body?.refs) ? body.refs : []).map(spanToTsNavLocation) }
  }

  async getHover(params: {
    filePath: string
    line: number
    column: number
    content?: string
  }): Promise<TsNavHoverResult> {
    try {
      const body = await this.positionRequest<{ displayString?: string; documentation?: string }>(
        'quickinfo',
        params
      )
      if (!body?.displayString && !body?.documentation) {
        return null
      }
      return { displayString: body.displayString ?? '', documentation: body.documentation ?? '' }
    } catch {
      return null
    }
  }

  async getCompletions(params: {
    filePath: string
    line: number
    column: number
    content?: string
  }): Promise<TsNavCompletionsResult> {
    try {
      const body = await this.positionRequest<{ entries?: TsServerCompletionEntry[] }>(
        'completionInfo',
        params,
        { includeExternalModuleExports: false, includeInsertTextCompletions: true }
      )
      return mapTsServerCompletions(body?.entries)
    } catch {
      return { items: [], isIncomplete: false }
    }
  }

  async getCompletionDetail(params: {
    filePath: string
    line: number
    column: number
    name: string
  }): Promise<TsNavCompletionDetailResult> {
    try {
      const body = await this.sendRequest<TsServerCompletionDetailEntry[]>(
        'completionEntryDetails',
        {
          file: toTsServerPath(params.filePath),
          line: params.line,
          offset: params.column,
          entryNames: [params.name]
        }
      )
      return mapTsServerCompletionDetail(body)
    } catch {
      return null
    }
  }

  async getDiagnostics(filePath: string, content: string): Promise<TsNavDiagnosticsResult> {
    this.syncFile(filePath, content)
    const normalized = toTsServerPath(filePath)
    const [syntactic, semantic] = await Promise.all([
      this.sendRequest<TsServerDiagnostic[]>('syntacticDiagnosticsSync', {
        file: normalized,
        includeLinePosition: true
      }).catch(() => []),
      this.sendRequest<TsServerDiagnostic[]>('semanticDiagnosticsSync', {
        file: normalized,
        includeLinePosition: true
      }).catch(() => [])
    ])
    return { diagnostics: mapTsServerDiagnostics(syntactic, semantic) }
  }

  dispose(): void {
    this.disposed = true
    this.rejectAllPending(new Error('tsserver disposed'))
    if (this.child) {
      try {
        this.child.kill()
      } catch {
        // Ignore already-exited process.
      }
      this.child = null
    }
    this.syncedContent.clear()
  }
}
