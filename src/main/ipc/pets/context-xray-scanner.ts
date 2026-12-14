import { app } from 'electron'
import { createReadStream } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { createInterface } from 'node:readline'
import type { Store } from '../../persistence/loading-store/store'
import { listClaudeTranscriptFiles } from '../../claude-usage/transcript-file-discovery'
import { listCodexSessionFiles } from '../../codex-usage/codex-session-file-discovery'
import { estimateCostUsd as estimateClaudeCostUsd } from '../../claude-usage/claude-model-pricing'
import { estimateCostUsd as estimateCodexCostUsd } from '../../codex-usage/codex-usage-cost-estimate'
import { isDefinitiveAbsence } from '../../../shared/errors/definitive-filesystem-absence'
import type {
  ContextXRayAgent,
  ContextXRayProjectOption,
  ContextXRaySession,
  ContextXRaySnapshot
} from '../../../shared/pets/orca-tamagotchi-types'
import { finalizeSessionDiagnostics, type ParsedTranscriptMetrics } from './context-xray-classifier'
import {
  parseAntigravityTranscriptLines,
  parseClaudeTranscriptLines,
  parseCodexTranscriptLines
} from './context-xray-parsers'
import {
  buildProjectRoots,
  collectBotAutomationMarkers,
  detectBotOrAutomation,
  resolveSessionProject
} from './context-xray-attribution'

const MAX_FILES_PER_AGENT = 80
const MAX_FILE_BYTES = 24 * 1024 * 1024

type CachedFileEntry = {
  mtimeMs: number
  size: number
  metrics: ParsedTranscriptMetrics
}

type FileCandidate = { path: string; mtimeMs: number; size: number }
type ScanWorkItem = FileCandidate & { agent: ContextXRayAgent }

const parsedFileCache = new Map<string, CachedFileEntry>()

export async function listAntigravityTranscriptFiles(): Promise<string[]> {
  const root = join(app.getPath('userData'), 'agy-sessions')
  const files: string[] = []
  const sessionDirs = await readdir(root, { withFileTypes: true }).catch((error: unknown) =>
    isDefinitiveAbsence(error) ? [] : []
  )

  for (const sessionDir of sessionDirs) {
    if (!sessionDir.isDirectory()) {
      continue
    }
    const brainRoot = join(root, sessionDir.name, 'brain')
    const convDirs = await readdir(brainRoot, { withFileTypes: true }).catch(() => [])
    for (const convDir of convDirs) {
      if (!convDir.isDirectory()) {
        continue
      }
      const candidate = join(
        brainRoot,
        convDir.name,
        '.system_generated',
        'logs',
        'transcript.jsonl'
      )
      const exists = await stat(candidate)
        .then((s) => s.isFile())
        .catch(() => false)
      if (exists) {
        files.push(candidate)
      }
    }
  }

  return files
}

async function readLines(filePath: string): Promise<string[]> {
  const lines: string[] = []
  const stream = createReadStream(filePath, { encoding: 'utf8' })
  const rl = createInterface({ input: stream, crlfDelay: Infinity })
  for await (const line of rl) {
    if (line.length > 0) {
      lines.push(line)
    }
  }
  return lines
}

async function parseFileWithCache(
  agent: ContextXRayAgent,
  filePath: string,
  mtimeMs: number,
  size: number
): Promise<ParsedTranscriptMetrics | null> {
  if (size <= 0 || size > MAX_FILE_BYTES) {
    return null
  }
  const cacheKey = `${agent}:${filePath}`
  const cached = parsedFileCache.get(cacheKey)
  if (cached && cached.mtimeMs === mtimeMs && cached.size === size) {
    return cached.metrics
  }

  let lines: string[]
  try {
    lines = await readLines(filePath)
  } catch {
    return null
  }

  const fallbackId = basename(filePath, '.jsonl')
  let metrics: ParsedTranscriptMetrics
  if (agent === 'claude') {
    metrics = parseClaudeTranscriptLines(fallbackId, lines)
  } else if (agent === 'codex') {
    metrics = parseCodexTranscriptLines(fallbackId, lines)
  } else {
    const parts = filePath.replaceAll('\\', '/').split('/')
    const brainIdx = parts.lastIndexOf('brain')
    const convId = brainIdx !== -1 && parts[brainIdx + 1] ? parts[brainIdx + 1] : fallbackId
    metrics = parseAntigravityTranscriptLines(convId, lines)
  }

  if (metrics.lastTimestampMs === null) {
    metrics.lastTimestampMs = mtimeMs
  }
  if (metrics.firstTimestampMs === null) {
    metrics.firstTimestampMs = metrics.lastTimestampMs
  }

  parsedFileCache.set(cacheKey, { mtimeMs, size, metrics })
  return metrics
}

async function pickRecentFiles(
  filePaths: readonly string[],
  limit: number
): Promise<FileCandidate[]> {
  const withStats = await Promise.all(
    filePaths.map(async (filePath) => {
      try {
        const info = await stat(filePath)
        return info.isFile() ? { path: filePath, mtimeMs: info.mtimeMs, size: info.size } : null
      } catch {
        return null
      }
    })
  )
  return withStats
    .filter((entry): entry is FileCandidate => entry !== null)
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .slice(0, limit)
}

export function estimateSessionCost(metrics: ParsedTranscriptMetrics): number | null {
  if (metrics.agent === 'claude') {
    return estimateClaudeCostUsd(metrics.model, {
      inputTokens: metrics.inputTokens,
      outputTokens: metrics.outputTokens,
      cacheReadTokens: metrics.cacheReadTokens,
      cacheWriteTokens: metrics.cacheWriteTokens,
      cacheWrite1hTokens: 0
    })
  }
  if (metrics.agent === 'codex') {
    return estimateCodexCostUsd(metrics.model, {
      inputTokens: metrics.inputTokens + metrics.cacheReadTokens,
      cachedInputTokens: metrics.cacheReadTokens,
      outputTokens: metrics.outputTokens,
      longContextInputTokens: 0,
      longContextCachedInputTokens: 0,
      longContextOutputTokens: 0
    })
  }
  return null
}

export async function scanContextXRaySnapshot(store: Store): Promise<ContextXRaySnapshot> {
  const [claudePaths, codexPaths, agyPaths] = await Promise.all([
    listClaudeTranscriptFiles().catch(() => []),
    listCodexSessionFiles().catch(() => []),
    listAntigravityTranscriptFiles().catch(() => [])
  ])

  const [recentClaude, recentCodex, recentAgy] = await Promise.all([
    pickRecentFiles(claudePaths, MAX_FILES_PER_AGENT),
    pickRecentFiles(codexPaths, MAX_FILES_PER_AGENT),
    pickRecentFiles(agyPaths, MAX_FILES_PER_AGENT)
  ])

  const { roots, canonicalProjects } = buildProjectRoots(store)
  const botMarkers = collectBotAutomationMarkers(store)
  const workItems: ScanWorkItem[] = [
    ...recentClaude.map((f) => ({ agent: 'claude' as const, ...f })),
    ...recentCodex.map((f) => ({ agent: 'codex' as const, ...f })),
    ...recentAgy.map((f) => ({ agent: 'antigravity' as const, ...f }))
  ]

  const sessions: ContextXRaySession[] = []
  const projectMap = new Map<string, ContextXRayProjectOption>(
    canonicalProjects.map((p) => [p.key, { key: p.key, label: p.label }])
  )

  for (let i = 0; i < workItems.length; i += 1) {
    if (i > 0 && i % 12 === 0) {
      await new Promise((resolve) => setImmediate(resolve))
    }
    const item = workItems[i]
    const metrics = await parseFileWithCache(item.agent, item.path, item.mtimeMs, item.size)
    if (!metrics) {
      continue
    }
    const totalChars =
      metrics.categoryChars.skills +
      metrics.categoryChars.docs +
      metrics.categoryChars.codeRead +
      metrics.categoryChars.codeEdit +
      metrics.categoryChars.terminal +
      metrics.categoryChars.chat
    const totalTokens =
      metrics.inputTokens +
      metrics.outputTokens +
      metrics.cacheReadTokens +
      metrics.cacheWriteTokens
    if (metrics.turns === 0 && totalTokens === 0 && totalChars === 0) {
      continue
    }

    const project = resolveSessionProject(metrics, roots, canonicalProjects)
    if (!projectMap.has(project.key)) {
      projectMap.set(project.key, project)
    }

    const lastActiveMs = metrics.lastTimestampMs ?? item.mtimeMs
    const firstActiveMs = metrics.firstTimestampMs ?? lastActiveMs
    const diagnostics = finalizeSessionDiagnostics(metrics)
    sessions.push({
      sessionId: `${item.agent}:${metrics.sessionId}`,
      agent: item.agent,
      projectKey: project.key,
      projectLabel: project.label,
      branch: metrics.branch,
      model: metrics.model,
      lastActiveAt: new Date(lastActiveMs).toISOString(),
      lastActiveMs,
      durationMinutes: Math.max(1, Math.round((lastActiveMs - firstActiveMs) / 60_000)),
      turns: Math.max(metrics.turns, totalChars > 0 ? 1 : 0),
      inputTokens: metrics.inputTokens,
      outputTokens: metrics.outputTokens,
      cacheReadTokens: metrics.cacheReadTokens,
      cacheWriteTokens: metrics.cacheWriteTokens,
      totalTokens,
      peakTurnTokens: metrics.peakTurnTokens,
      thinkingDurationMs: metrics.thinkingDurationMs,
      toolsDurationMs: metrics.toolsDurationMs,
      estimatedCostUsd: estimateSessionCost(metrics),
      isBotOrAutomation: detectBotOrAutomation(metrics, botMarkers),
      categoryChars: metrics.categoryChars,
      skillsRead: metrics.skillsRead,
      docsRead: metrics.docsRead,
      readCount: metrics.readCount,
      editCount: metrics.editCount,
      commandCount: metrics.commandCount,
      reReadFileCount: diagnostics.reReadFileCount,
      editLoopCount: diagnostics.editLoopCount,
      failedCommandCount: metrics.failedCommandCount,
      topConsumers: diagnostics.topConsumers,
      topRepeatedConsumers: diagnostics.topRepeatedConsumers
    })
  }

  sessions.sort((a, b) => b.lastActiveMs - a.lastActiveMs)
  return {
    scannedAt: Date.now(),
    sessions,
    knownProjects: [...projectMap.values()].sort((a, b) => a.label.localeCompare(b.label))
  }
}
