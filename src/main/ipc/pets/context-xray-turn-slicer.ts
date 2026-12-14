import type {
  ContextXRayAgent,
  ContextXRayTurnSnapshot
} from '../../../shared/pets/orca-tamagotchi-types'
import { finalizeSessionDiagnostics, type ParsedTranscriptMetrics } from './context-xray-classifier'
import {
  parseAntigravityTranscriptLines,
  parseClaudeTranscriptLines,
  parseCodexTranscriptLines
} from './context-xray-parsers'
import { estimateSessionCost } from './context-xray-scanner'

type RawRoundSlice = {
  promptPreview: string | null
  lines: string[]
}

function cleanPreview(raw: string): string | null {
  const flat = raw.replace(/\s+/g, ' ').trim()
  if (!flat) {
    return null
  }
  return flat.length > 96 ? `${flat.slice(0, 95)}…` : flat
}

function parseJsonLine(line: string): Record<string, unknown> | null {
  if (!line || line.charCodeAt(0) !== 123) {
    return null
  }
  try {
    return JSON.parse(line) as Record<string, unknown>
  } catch {
    return null
  }
}

function extractUserPromptText(
  agent: ContextXRayAgent,
  rec: Record<string, unknown>
): string | null {
  if (agent === 'antigravity') {
    if (rec.type !== 'USER_INPUT') {
      return null
    }
    return typeof rec.content === 'string' ? (cleanPreview(rec.content) ?? '') : ''
  }
  if (agent === 'claude') {
    const msg = rec.message as Record<string, unknown> | undefined
    const isUser = rec.type === 'user' || msg?.role === 'user'
    if (!isUser || !msg) {
      return null
    }
    if (typeof msg.content === 'string') {
      return cleanPreview(msg.content) ?? ''
    }
    if (Array.isArray(msg.content)) {
      const textParts: string[] = []
      let hasToolResult = false
      for (const block of msg.content) {
        if (!block || typeof block !== 'object') {
          continue
        }
        const b = block as Record<string, unknown>
        if (b.type === 'tool_result') {
          hasToolResult = true
        } else if (b.type === 'text' && typeof b.text === 'string') {
          textParts.push(b.text)
        }
      }
      if (hasToolResult && textParts.length === 0) {
        return null
      }
      return cleanPreview(textParts.join(' ')) ?? ''
    }
    return null
  }
  const payload = rec.payload as Record<string, unknown> | undefined
  if (!payload || typeof payload !== 'object') {
    return null
  }
  if (rec.type === 'event_msg' && payload.type === 'user_message') {
    return typeof payload.message === 'string' ? (cleanPreview(payload.message) ?? '') : ''
  }
  if (rec.type === 'response_item' && payload.type === 'message' && payload.role === 'user') {
    if (typeof payload.content === 'string') {
      return cleanPreview(payload.content) ?? ''
    }
    if (Array.isArray(payload.content)) {
      const text = payload.content
        .map((c) =>
          c && typeof c === 'object' && typeof (c as { text?: unknown }).text === 'string'
            ? (c as { text: string }).text
            : ''
        )
        .join(' ')
      return cleanPreview(text) ?? ''
    }
    return ''
  }
  return null
}

function splitIntoRoundSlices(agent: ContextXRayAgent, lines: readonly string[]): RawRoundSlice[] {
  const slices: RawRoundSlice[] = []
  let current: RawRoundSlice | null = null
  for (const line of lines) {
    const rec = parseJsonLine(line)
    const prompt = rec ? extractUserPromptText(agent, rec) : null
    if (prompt !== null) {
      current = { promptPreview: prompt || null, lines: [line] }
      slices.push(current)
      continue
    }
    if (!current) {
      current = { promptPreview: null, lines: [] }
      slices.push(current)
    }
    current.lines.push(line)
  }
  return slices.filter((slice) => slice.lines.length > 0)
}

function parseSlice(
  agent: ContextXRayAgent,
  sessionId: string,
  lines: readonly string[]
): ParsedTranscriptMetrics {
  if (agent === 'claude') {
    return parseClaudeTranscriptLines(sessionId, lines)
  }
  if (agent === 'codex') {
    return parseCodexTranscriptLines(sessionId, lines)
  }
  return parseAntigravityTranscriptLines(sessionId, lines)
}

function readCumulativeCodexTotals(lines: readonly string[]): {
  maxIn: number
  maxOut: number
  maxCached: number
} | null {
  let maxIn = 0
  let maxOut = 0
  let maxCached = 0
  let sawTotal = false
  for (const line of lines) {
    const rec = parseJsonLine(line)
    const payload = rec?.payload as Record<string, unknown> | undefined
    if (rec?.type === 'event_msg' && payload?.type === 'token_count') {
      const info = payload.info as Record<string, unknown> | undefined
      const total = info?.total_token_usage as Record<string, unknown> | undefined
      if (total) {
        sawTotal = true
        maxIn = Math.max(maxIn, Number(total.input_tokens) || 0)
        maxOut = Math.max(maxOut, Number(total.output_tokens) || 0)
        maxCached = Math.max(maxCached, Number(total.cached_input_tokens) || 0)
      }
    }
  }
  return sawTotal ? { maxIn, maxOut, maxCached } : null
}

export function extractTranscriptTurnSnapshots(
  agent: ContextXRayAgent,
  sessionId: string,
  lines: readonly string[],
  fallbackMs = Date.now()
): ContextXRayTurnSnapshot[] {
  const slices = splitIntoRoundSlices(agent, lines)
  if (slices.length === 0) {
    return []
  }

  let prevCodexIn = 0
  let prevCodexOut = 0
  let prevCodexCached = 0
  const rawRounds: { slice: RawRoundSlice; metrics: ParsedTranscriptMetrics }[] = []

  for (const slice of slices) {
    const metrics = parseSlice(agent, sessionId, slice.lines)
    if (agent === 'codex') {
      const cum = readCumulativeCodexTotals(slice.lines)
      if (cum) {
        const deltaIn = Math.max(0, cum.maxIn - prevCodexIn)
        const deltaOut = Math.max(0, cum.maxOut - prevCodexOut)
        const deltaCached = Math.max(0, cum.maxCached - prevCodexCached)
        metrics.cacheReadTokens = deltaCached
        metrics.inputTokens = Math.max(0, deltaIn - deltaCached)
        metrics.outputTokens = deltaOut
        prevCodexIn = Math.max(prevCodexIn, cum.maxIn)
        prevCodexOut = Math.max(prevCodexOut, cum.maxOut)
        prevCodexCached = Math.max(prevCodexCached, cum.maxCached)
      }
    }
    rawRounds.push({ slice, metrics })
  }

  const chatTotalTokens = rawRounds.reduce(
    (sum, r) =>
      sum +
      r.metrics.inputTokens +
      r.metrics.outputTokens +
      r.metrics.cacheReadTokens +
      r.metrics.cacheWriteTokens,
    0
  )

  return rawRounds.map(({ slice, metrics }, idx) => {
    const totalTokens =
      metrics.inputTokens +
      metrics.outputTokens +
      metrics.cacheReadTokens +
      metrics.cacheWriteTokens
    const diag = finalizeSessionDiagnostics(metrics)
    const startedAtMs = metrics.firstTimestampMs ?? fallbackMs
    const endedAtMs = metrics.lastTimestampMs ?? startedAtMs
    return {
      agent,
      sessionId: `${agent}:${sessionId}`,
      roundIndex: idx + 1,
      totalRounds: rawRounds.length,
      startedAtMs,
      endedAtMs,
      durationMs: Math.max(0, endedAtMs - startedAtMs),
      promptPreview: slice.promptPreview,
      internalTurns: Math.max(metrics.turns, 1),
      inputTokens: metrics.inputTokens,
      outputTokens: metrics.outputTokens,
      cacheReadTokens: metrics.cacheReadTokens,
      cacheWriteTokens: metrics.cacheWriteTokens,
      totalTokens,
      chatTotalTokens,
      peakTurnTokens: metrics.peakTurnTokens,
      thinkingDurationMs: metrics.thinkingDurationMs,
      toolsDurationMs: metrics.toolsDurationMs,
      estimatedCostUsd: estimateSessionCost(metrics),
      categoryChars: metrics.categoryChars,
      skillsRead: metrics.skillsRead,
      docsRead: metrics.docsRead,
      readCount: metrics.readCount,
      editCount: metrics.editCount,
      commandCount: metrics.commandCount,
      reReadFileCount: diag.reReadFileCount,
      editLoopCount: diag.editLoopCount,
      failedCommandCount: metrics.failedCommandCount,
      topConsumers: diag.topConsumers,
      topRepeatedConsumers: diag.topRepeatedConsumers
    }
  })
}

export function pickMatchingTurnSnapshot(
  rounds: readonly ContextXRayTurnSnapshot[],
  messageTimestampMs?: number
): ContextXRayTurnSnapshot | null {
  if (rounds.length === 0) {
    return null
  }
  if (!messageTimestampMs || !Number.isFinite(messageTimestampMs)) {
    return rounds.at(-1) ?? null
  }
  const toleranceMs = 10_000
  for (const round of rounds) {
    if (
      messageTimestampMs >= round.startedAtMs - toleranceMs &&
      messageTimestampMs <= round.endedAtMs + toleranceMs
    ) {
      return round
    }
  }
  let best = rounds[0]
  let bestDist = Math.abs(best.endedAtMs - messageTimestampMs)
  for (const round of rounds) {
    const dist = Math.abs(round.endedAtMs - messageTimestampMs)
    if (dist < bestDist) {
      best = round
      bestDist = dist
    }
  }
  return best
}
