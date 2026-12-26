import { existsSync } from 'node:fs'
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
import { resolveCanonicalTsServerPath, resolveTsServerScript } from './ts-workspace-resolver'

const MAX_ACTIVE_SERVERS = 4
const SCRIPT_CACHE_TTL_MS = 5_000
const MAX_SCRIPT_CACHE_ENTRIES = 200

type ServerEntry = {
  worktreeKey: string
  scriptPath: string
  process: TsServerProcess
}

type ScriptCacheEntry = {
  scriptPath: string | null
  canonicalKey: string | null
  expiresAt: number
}

function normalizePathKey(targetPath: string): string {
  const resolved = path.resolve(targetPath)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

export type TsServerProcessFactory = (
  worktreePath: string,
  tsServerScript: string
) => TsServerProcess

export class TsNavigationManager {
  private readonly servers = new Map<string, ServerEntry>()
  private readonly scriptCache = new Map<string, ScriptCacheEntry>()
  private readonly createServerProcess: TsServerProcessFactory

  constructor(createServerProcess?: TsServerProcessFactory) {
    this.createServerProcess =
      createServerProcess ?? ((worktreePath, script) => new TsServerProcess(worktreePath, script))
  }

  private resolveServerScriptCached(
    worktreePath: string,
    filePath: string
  ): { scriptPath: string; canonicalKey: string } | null {
    const worktreeKey = normalizePathKey(worktreePath)
    const dirKey = normalizePathKey(path.dirname(path.resolve(filePath)))
    const cacheKey = `${worktreeKey}::${dirKey}`
    const now = Date.now()
    const cached = this.scriptCache.get(cacheKey)
    if (
      cached &&
      now < cached.expiresAt &&
      (cached.scriptPath === null || existsSync(cached.scriptPath))
    ) {
      return cached.scriptPath && cached.canonicalKey
        ? { scriptPath: cached.scriptPath, canonicalKey: cached.canonicalKey }
        : null
    }

    const scriptPath = resolveTsServerScript(worktreePath, filePath)
    const canonicalKey = scriptPath
      ? normalizePathKey(resolveCanonicalTsServerPath(scriptPath))
      : null

    if (this.scriptCache.size >= MAX_SCRIPT_CACHE_ENTRIES) {
      this.scriptCache.clear()
    }
    this.scriptCache.set(cacheKey, {
      scriptPath,
      canonicalKey,
      expiresAt: now + SCRIPT_CACHE_TTL_MS
    })

    return scriptPath && canonicalKey ? { scriptPath, canonicalKey } : null
  }

  private getOrCreateServer(worktreePath: string, filePath: string): TsServerProcess | null {
    const resolved = this.resolveServerScriptCached(worktreePath, filePath)
    if (!resolved) {
      return null
    }

    const worktreeKey = normalizePathKey(worktreePath)
    const key = `${worktreeKey}::${resolved.canonicalKey}`
    const existing = this.servers.get(key)
    if (existing) {
      return existing.process
    }

    // Evict least-recently-used server when exceeding cap to bound memory across worktrees/versions.
    if (this.servers.size >= MAX_ACTIVE_SERVERS) {
      let oldestKey: string | null = null
      let oldestTime = Number.POSITIVE_INFINITY
      for (const [candidateKey, entry] of this.servers.entries()) {
        const lastUsed = entry.process.getLastUsedAt()
        if (lastUsed < oldestTime) {
          oldestTime = lastUsed
          oldestKey = candidateKey
        }
      }
      if (oldestKey !== null) {
        this.servers.get(oldestKey)?.process.dispose()
        this.servers.delete(oldestKey)
      }
    }

    const created = this.createServerProcess(worktreePath, resolved.scriptPath)
    this.servers.set(key, {
      worktreeKey,
      scriptPath: resolved.scriptPath,
      process: created
    })
    return created
  }

  syncFile(params: TsNavSyncFileParams): void {
    if (!params.worktreePath || !params.filePath) {
      return
    }
    const server = this.getOrCreateServer(params.worktreePath, params.filePath)
    if (!server) {
      return
    }
    const worktreeKey = normalizePathKey(params.worktreePath)
    for (const entry of this.servers.values()) {
      if (entry.worktreeKey === worktreeKey && entry.process !== server) {
        entry.process.closeFile(params.filePath)
      }
    }
    server.syncFile(params.filePath, params.content)
  }

  closeFile(params: TsNavCloseFileParams): void {
    if (!params.worktreePath || !params.filePath) {
      return
    }
    const worktreeKey = normalizePathKey(params.worktreePath)
    for (const entry of this.servers.values()) {
      if (entry.worktreeKey === worktreeKey) {
        entry.process.closeFile(params.filePath)
      }
    }
  }

  async getDefinition(params: TsNavPositionParams): Promise<TsNavDefinitionResult> {
    if (!params.worktreePath || !params.filePath) {
      return { locations: [] }
    }
    try {
      const server = this.getOrCreateServer(params.worktreePath, params.filePath)
      return server ? await server.getDefinition(params) : { locations: [] }
    } catch {
      return { locations: [] }
    }
  }

  async getReferences(params: TsNavPositionParams): Promise<TsNavReferencesResult> {
    if (!params.worktreePath || !params.filePath) {
      return { locations: [] }
    }
    try {
      const server = this.getOrCreateServer(params.worktreePath, params.filePath)
      return server ? await server.getReferences(params) : { locations: [] }
    } catch {
      return { locations: [] }
    }
  }

  async getHover(params: TsNavPositionParams): Promise<TsNavHoverResult> {
    if (!params.worktreePath || !params.filePath) {
      return null
    }
    try {
      const server = this.getOrCreateServer(params.worktreePath, params.filePath)
      return server ? await server.getHover(params) : null
    } catch {
      return null
    }
  }

  async getCompletions(params: TsNavPositionParams): Promise<TsNavCompletionsResult> {
    if (!params.worktreePath || !params.filePath) {
      return { items: [], isIncomplete: false }
    }
    try {
      const server = this.getOrCreateServer(params.worktreePath, params.filePath)
      return server ? await server.getCompletions(params) : { items: [], isIncomplete: false }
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
      const server = this.getOrCreateServer(params.worktreePath, params.filePath)
      return server ? await server.getCompletionDetail(params) : null
    } catch {
      return null
    }
  }

  async getDiagnostics(params: TsNavDiagnosticsParams): Promise<TsNavDiagnosticsResult> {
    if (!params.worktreePath || !params.filePath) {
      return { diagnostics: [] }
    }
    try {
      const server = this.getOrCreateServer(params.worktreePath, params.filePath)
      return server
        ? await server.getDiagnostics(params.filePath, params.content)
        : { diagnostics: [] }
    } catch {
      return { diagnostics: [] }
    }
  }

  disposeAll(): void {
    for (const entry of this.servers.values()) {
      entry.process.dispose()
    }
    this.servers.clear()
    this.scriptCache.clear()
  }
}
