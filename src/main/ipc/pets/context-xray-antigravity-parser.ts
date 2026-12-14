import {
  applyToolClassification,
  classifyToolCall,
  createInitialMetrics,
  extractFilePathFromArgs,
  isFailedCommandOutput,
  parseTimestampMs,
  recordPhaseDelta,
  recordToolResultMetrics,
  recordTouch,
  recordTurnPeak,
  textLengthOf,
  toPendingToolMeta,
  updateTimeBounds,
  type ParsedTranscriptMetrics,
  type PendingToolMeta
} from './context-xray-classifier'

const ORCA_BOT_PREAMBLE_RE =
  /^\s*(?:<USER_REQUEST>\s*)?\[Orca(?:\s+rules\s+update:\s|:\s+your other chats active in the last\s)/i

function parseJsonObject(line: string): Record<string, unknown> | null {
  if (!line || line.charCodeAt(0) !== 123) {
    return null
  }
  try {
    return JSON.parse(line) as Record<string, unknown>
  } catch {
    return null
  }
}

export function parseAntigravityTranscriptLines(
  sessionId: string,
  lines: Iterable<string>
): ParsedTranscriptMetrics {
  const state = createInitialMetrics(sessionId, 'antigravity')
  let pendingTools: PendingToolMeta[] = []
  let lastMs: number | null = null
  let lastType: 'USER_INPUT' | 'PLANNER_RESPONSE' | 'GENERIC' | null = null

  for (const line of lines) {
    const rec = parseJsonObject(line)
    if (!rec) {
      continue
    }
    const tsMs = parseTimestampMs(rec.created_at)
    updateTimeBounds(state, tsMs)
    if (typeof rec.model === 'string' && rec.model.length > 0) {
      state.model = rec.model
    }

    if (rec.type === 'USER_INPUT') {
      if (typeof rec.content === 'string' && ORCA_BOT_PREAMBLE_RE.test(rec.content)) {
        state.isAutomationHint = true
      }
      state.categoryChars.chat += textLengthOf(rec.content)
      pendingTools = []
      lastMs = tsMs ?? lastMs
      lastType = 'USER_INPUT'
    } else if (rec.type === 'PLANNER_RESPONSE') {
      if (lastType === 'USER_INPUT' || lastType === 'GENERIC') {
        recordPhaseDelta(state, 'thinking', lastMs, tsMs)
      }
      const inTok = Number(rec.input_tokens) || 0
      const cacheTok = Number(rec.cache_read_tokens) || 0
      const outTok = Number(rec.output_tokens) || 0
      if (inTok > 0 || outTok > 0 || cacheTok > 0) {
        state.turns += 1
        state.inputTokens += inTok
        state.cacheReadTokens += cacheTok
        state.outputTokens += outTok
        recordTurnPeak(state, inTok + cacheTok + outTok)
      }
      if (typeof rec.content === 'string') {
        state.categoryChars.chat += rec.content.length
      }
      if (typeof rec.thinking === 'string') {
        state.categoryChars.chat += rec.thinking.length
      }
      const calls = Array.isArray(rec.tool_calls) ? rec.tool_calls : []
      pendingTools = []
      for (const call of calls) {
        if (!call || typeof call !== 'object') {
          continue
        }
        const c = call as Record<string, unknown>
        if (typeof c.name !== 'string') {
          continue
        }
        const cls = classifyToolCall(c.name, c.args)
        pendingTools.push(toPendingToolMeta(cls))
        recordTouch(state, extractFilePathFromArgs(c.args))
        applyToolClassification(state, cls, textLengthOf(c.args))
      }
      lastMs = tsMs ?? lastMs
      lastType = 'PLANNER_RESPONSE'
    } else if (rec.type === 'GENERIC') {
      if (lastType === 'PLANNER_RESPONSE' || lastType === 'GENERIC') {
        recordPhaseDelta(state, 'tools', lastMs, tsMs)
      }
      const meta = pendingTools.shift()
      const failed = isFailedCommandOutput(rec.content)
      recordToolResultMetrics(state, meta, 'codeRead', textLengthOf(rec.content), failed)
      if (typeof rec.content === 'string') {
        const dirMatch = /Directory:\s*([^\r\n]+)/i.exec(rec.content)
        if (dirMatch?.[1]) {
          recordTouch(state, dirMatch[1].trim())
        }
      }
      lastMs = tsMs ?? lastMs
      lastType = 'GENERIC'
    }
  }

  return state
}
