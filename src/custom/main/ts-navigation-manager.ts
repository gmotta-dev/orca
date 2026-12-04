import path from 'node:path'
import type {
  TsNavCloseFileParams,
  TsNavCompletionDetailParams,
  TsNavCompletionDetailResult,
  TsNavCompletionsResult,
  TsNavDefinitionResult,
  TsNavDiagnosticsParams,
  TsNavDiagnosticsResult,
  TsNavHoverResult,
  TsNavPositionParams,
  TsNavReferencesResult,
  TsNavSyncFileParams
} from '../shared/ts-navigation-types'
import { TsServerProcess } from './ts-server-process'

const MAX_ACTIVE_SERVERS = 3

function normalizeWorktreeKey(worktreePath: string): string {
  const resolved = path.resolve(worktreePath)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

export class TsNavigationManager {
  private readonly servers = new Map<string, TsServerProcess>()

  private getOrCreateServer(worktreePath: string): TsServerProcess {
    const key = normalizeWorktreeKey(worktreePath)
    const existing = this.servers.get(key)
    if (existing) {
      return existing
    }

    // Evict least-recently-used server when exceeding cap to bound memory across worktrees.
    if (this.servers.size >= MAX_ACTIVE_SERVERS) {
      let oldestKey: string | null = null
      let oldestTime = Number.POSITIVE_INFINITY
      for (const [candidateKey, server] of this.servers.entries()) {
        const lastUsed = server.getLastUsedAt()
        if (lastUsed < oldestTime) {
          oldestTime = lastUsed
          oldestKey = candidateKey
        }
      }
      if (oldestKey !== null) {
        this.servers.get(oldestKey)?.dispose()
        this.servers.delete(oldestKey)
      }
    }

    const created = new TsServerProcess(worktreePath)
    this.servers.set(key, created)
    return created
  }

  syncFile(params: TsNavSyncFileParams): void {
    if (!params.worktreePath || !params.filePath) {
      return
    }
    this.getOrCreateServer(params.worktreePath).syncFile(params.filePath, params.content)
  }

  closeFile(params: TsNavCloseFileParams): void {
    if (!params.worktreePath || !params.filePath) {
      return
    }
    const key = normalizeWorktreeKey(params.worktreePath)
    this.servers.get(key)?.closeFile(params.filePath)
  }

  async getDefinition(params: TsNavPositionParams): Promise<TsNavDefinitionResult> {
    if (!params.worktreePath || !params.filePath) {
      return { locations: [] }
    }
    try {
      return await this.getOrCreateServer(params.worktreePath).getDefinition(params)
    } catch {
      return { locations: [] }
    }
  }

  async getReferences(params: TsNavPositionParams): Promise<TsNavReferencesResult> {
    if (!params.worktreePath || !params.filePath) {
      return { locations: [] }
    }
    try {
      return await this.getOrCreateServer(params.worktreePath).getReferences(params)
    } catch {
      return { locations: [] }
    }
  }

  async getHover(params: TsNavPositionParams): Promise<TsNavHoverResult> {
    if (!params.worktreePath || !params.filePath) {
      return null
    }
    try {
      return await this.getOrCreateServer(params.worktreePath).getHover(params)
    } catch {
      return null
    }
  }

  async getCompletions(params: TsNavPositionParams): Promise<TsNavCompletionsResult> {
    if (!params.worktreePath || !params.filePath) {
      return { items: [], isIncomplete: false }
    }
    try {
      return await this.getOrCreateServer(params.worktreePath).getCompletions(params)
    } catch {
      return { items: [], isIncomplete: false }
    }
  }

  async getCompletionDetail(
    params: TsNavCompletionDetailParams
  ): Promise<TsNavCompletionDetailResult> {
    if (!params.worktreePath || !params.filePath || !params.name) {
      return null
    }
    try {
      return await this.getOrCreateServer(params.worktreePath).getCompletionDetail(params)
    } catch {
      return null
    }
  }

  async getDiagnostics(params: TsNavDiagnosticsParams): Promise<TsNavDiagnosticsResult> {
    if (!params.worktreePath || !params.filePath) {
      return { diagnostics: [] }
    }
    try {
      return await this.getOrCreateServer(params.worktreePath).getDiagnostics(
        params.filePath,
        params.content
      )
    } catch {
      return { diagnostics: [] }
    }
  }

  disposeAll(): void {
    for (const server of this.servers.values()) {
      server.dispose()
    }
    this.servers.clear()
  }
}
