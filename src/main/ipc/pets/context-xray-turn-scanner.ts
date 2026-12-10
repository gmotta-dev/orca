import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { basename } from 'node:path'
import { createInterface } from 'node:readline'
import { listClaudeTranscriptFiles } from '../../claude-usage/transcript-file-discovery'
import { listCodexSessionFiles } from '../../codex-usage/codex-session-file-discovery'
import type {
  ContextXRayAgent,
  ContextXRayTurnRequest,
  ContextXRayTurnSnapshot
} from '../../../shared/pets/orca-tamagotchi-types'
import { parseTimestampMs } from './context-xray-classifier'
import { listAntigravityTranscriptFiles } from './context-xray-scanner'
import {
  extractTranscriptTurnSnapshots,
  pickMatchingTurnSnapshot
} from './context-xray-turn-slicer'

export { extractTranscriptTurnSnapshots, pickMatchingTurnSnapshot }

async function readLines(filePath: string): Promise<string[]> {
  const lines: string[] = []
  const rl = createInterface({
    input: createReadStream(filePath, { encoding: 'utf8' }),
    crlfDelay: Infinity
  })
  for await (const line of rl) {
    if (line.length > 0) {
      lines.push(line)
    }
  }
  return lines
}

function fileMatchesTargetIds(
  agent: ContextXRayAgent,
  filePath: string,
  targetIds: readonly string[]
): boolean {
  const normalized = filePath.replaceAll('\\', '/')
  if (agent === 'antigravity') {
    const parts = normalized.split('/')
    const brainIdx = parts.lastIndexOf('brain')
    const convId = brainIdx !== -1 ? parts[brainIdx + 1] : undefined
    return Boolean(convId && targetIds.includes(convId))
  }
  const base = basename(filePath, '.jsonl')
  return targetIds.some((id) => base === id || base.endsWith(id) || base.includes(id))
}

export async function scanTurnXRaySnapshot(
  request: ContextXRayTurnRequest
): Promise<ContextXRayTurnSnapshot | null> {
  const targetIds = [request.providerSessionId, request.sessionId].filter(
    (id): id is string => typeof id === 'string' && id.trim().length > 0
  )
  if (targetIds.length === 0) {
    return null
  }

  const [agyPaths, claudePaths, codexPaths] = await Promise.all([
    listAntigravityTranscriptFiles().catch(() => []),
    listClaudeTranscriptFiles().catch(() => []),
    listCodexSessionFiles().catch(() => [])
  ])

  const candidates: { agent: ContextXRayAgent; filePath: string }[] = [
    ...agyPaths.map((filePath) => ({ agent: 'antigravity' as const, filePath })),
    ...claudePaths.map((filePath) => ({ agent: 'claude' as const, filePath })),
    ...codexPaths.map((filePath) => ({ agent: 'codex' as const, filePath }))
  ]

  const match = candidates.find((c) => fileMatchesTargetIds(c.agent, c.filePath, targetIds))
  if (!match) {
    return null
  }

  try {
    const info = await stat(match.filePath)
    const lines = await readLines(match.filePath)
    const id = targetIds[0]
    const rounds = extractTranscriptTurnSnapshots(match.agent, id, lines, info.mtimeMs)
    const targetMs =
      request.messageTimestampMs !== undefined
        ? (parseTimestampMs(request.messageTimestampMs) ?? undefined)
        : undefined
    return pickMatchingTurnSnapshot(rounds, targetMs)
  } catch {
    return null
  }
}
