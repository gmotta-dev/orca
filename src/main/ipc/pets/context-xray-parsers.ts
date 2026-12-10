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

export function parseClaudeTranscriptLines(
  sessionId: string,
  lines: Iterable<string>
): ParsedTranscriptMetrics {
  const state = createInitialMetrics(sessionId, 'claude')
  const toolMetaById = new Map<string, PendingToolMeta>()
  const seenTurnIds = new Set<string>()
  let lastMs: number | null = null
  let lastKind: 'user' | 'assistant' | 'tool_result' | null = null

  for (const line of lines) {
    const rec = parseJsonObject(line)
    if (!rec) {
      continue
    }
    if (typeof rec.sessionId === 'string' && rec.sessionId.length > 0) {
      state.sessionId = rec.sessionId
    }
    if (typeof rec.cwd === 'string' && rec.cwd.length > 0 && !state.cwd) {
      state.cwd = rec.cwd
    }
    if (typeof rec.gitBranch === 'string' && rec.gitBranch.length > 0) {
      state.branch = rec.gitBranch
    }
    if (rec.isSidechain === true) {
      state.isAutomationHint = true
    }
    const tsMs = parseTimestampMs(rec.timestamp)
    updateTimeBounds(state, tsMs)

    const msg = rec.message as Record<string, unknown> | undefined
    if (!msg || typeof msg !== 'object') {
      continue
    }
    if (typeof msg.model === 'string' && msg.model.length > 0) {
      state.model = msg.model
    }

    const usage = msg.usage as Record<string, unknown> | undefined
    if (usage && typeof usage === 'object') {
      const msgId = typeof msg.id === 'string' ? msg.id : null
      const reqId = typeof rec.requestId === 'string' ? rec.requestId : null
      const dedupeKey = msgId && reqId ? `${msgId}:${reqId}` : (msgId ?? reqId)
      if (!dedupeKey || !seenTurnIds.has(dedupeKey)) {
        if (dedupeKey) {
          seenTurnIds.add(dedupeKey)
        }
        const inTok = Number(usage.input_tokens) || 0
        const outTok = Number(usage.output_tokens) || 0
        const cacheRead = Number(usage.cache_read_input_tokens) || 0
        const cacheWrite = Number(usage.cache_creation_input_tokens) || 0
        state.turns += 1
        state.inputTokens += inTok
        state.outputTokens += outTok
        state.cacheReadTokens += cacheRead
        state.cacheWriteTokens += cacheWrite
        recordTurnPeak(state, inTok + cacheRead + cacheWrite + outTok)
      }
    }

    let hasToolResult = false
    const content = msg.content
    if (typeof content === 'string') {
      state.categoryChars.chat += content.length
    } else if (Array.isArray(content)) {
      for (const block of content) {
        if (!block || typeof block !== 'object') {
          continue
        }
        const b = block as Record<string, unknown>
        if (b.type === 'tool_use' && typeof b.name === 'string') {
          const cls = classifyToolCall(b.name, b.input)
          if (typeof b.id === 'string') {
            toolMetaById.set(b.id, toPendingToolMeta(cls))
          }
          recordTouch(state, extractFilePathFromArgs(b.input))
          applyToolClassification(state, cls, textLengthOf(b.input))
        } else if (b.type === 'tool_result') {
          hasToolResult = true
          const id = typeof b.tool_use_id === 'string' ? b.tool_use_id : ''
          const failed = isFailedCommandOutput(b.content, b.is_error === true)
          recordToolResultMetrics(
            state,
            toolMetaById.get(id),
            'codeRead',
            textLengthOf(b.content),
            failed
          )
        } else if (b.type === 'text' || b.type === 'thinking') {
          state.categoryChars.chat += textLengthOf(b.text ?? b.thinking)
        }
      }
    }

    const nextKind: 'user' | 'assistant' | 'tool_result' = hasToolResult
      ? 'tool_result'
      : rec.type === 'assistant' || msg.role === 'assistant'
        ? 'assistant'
        : 'user'
    if (tsMs !== null) {
      if (nextKind === 'assistant' && (lastKind === 'user' || lastKind === 'tool_result')) {
        recordPhaseDelta(state, 'thinking', lastMs, tsMs)
      } else if (nextKind === 'tool_result' && lastKind === 'assistant') {
        recordPhaseDelta(state, 'tools', lastMs, tsMs)
      }
      lastMs = tsMs
      lastKind = nextKind
    }
  }

  return state
}

export function parseCodexTranscriptLines(
  sessionId: string,
  lines: Iterable<string>
): ParsedTranscriptMetrics {
  const state = createInitialMetrics(sessionId, 'codex')
  const toolMetaByCallId = new Map<string, PendingToolMeta>()
  let maxTotalInput = 0
  let maxTotalOutput = 0
  let maxTotalCached = 0
  let lastMs: number | null = null
  let lastKind: 'call' | 'output' | 'message' | null = null

  for (const line of lines) {
    const rec = parseJsonObject(line)
    if (!rec) {
      continue
    }
    const tsMs = parseTimestampMs(rec.timestamp)
    updateTimeBounds(state, tsMs)
    const payload = rec.payload as Record<string, unknown> | undefined
    if (!payload || typeof payload !== 'object') {
      continue
    }

    if (rec.type === 'session_meta') {
      if (typeof payload.id === 'string' && payload.id.length > 0) {
        state.sessionId = payload.id
      }
      if (typeof payload.cwd === 'string' && payload.cwd.length > 0) {
        state.cwd = payload.cwd
      }
      const git = payload.git as Record<string, unknown> | undefined
      if (git && typeof git.branch === 'string' && git.branch.length > 0) {
        state.branch = git.branch
      }
    } else if (rec.type === 'turn_context') {
      if (typeof payload.cwd === 'string' && payload.cwd.length > 0 && !state.cwd) {
        state.cwd = payload.cwd
      }
      if (typeof payload.model === 'string' && payload.model.length > 0) {
        state.model = payload.model
      }
    } else if (rec.type === 'event_msg' && payload.type === 'token_count') {
      const info = payload.info as Record<string, unknown> | undefined
      const total = info?.total_token_usage as Record<string, unknown> | undefined
      const last = info?.last_token_usage as Record<string, unknown> | undefined
      if (last) {
        recordTurnPeak(state, (Number(last.input_tokens) || 0) + (Number(last.output_tokens) || 0))
      }
      if (total) {
        const nextIn = Number(total.input_tokens) || 0
        const nextOut = Number(total.output_tokens) || 0
        const nextCached = Number(total.cached_input_tokens) || 0
        if (nextIn > maxTotalInput || nextOut > maxTotalOutput) {
          if (!last) {
            recordTurnPeak(
              state,
              Math.max(0, nextIn - maxTotalInput) + Math.max(0, nextOut - maxTotalOutput)
            )
          }
          state.turns += 1
          maxTotalInput = Math.max(maxTotalInput, nextIn)
          maxTotalOutput = Math.max(maxTotalOutput, nextOut)
          maxTotalCached = Math.max(maxTotalCached, nextCached)
        }
      } else if (last) {
        state.turns += 1
        maxTotalInput += Number(last.input_tokens) || 0
        maxTotalOutput += Number(last.output_tokens) || 0
        maxTotalCached += Number(last.cached_input_tokens) || 0
      }
    } else if (rec.type === 'response_item') {
      if (payload.type === 'function_call' && typeof payload.name === 'string') {
        if (lastKind === 'output' || lastKind === 'message') {
          recordPhaseDelta(state, 'thinking', lastMs, tsMs)
        }
        const cls = classifyToolCall(payload.name, payload.arguments)
        if (typeof payload.call_id === 'string') {
          toolMetaByCallId.set(payload.call_id, toPendingToolMeta(cls))
        }
        recordTouch(state, extractFilePathFromArgs(payload.arguments))
        applyToolClassification(state, cls, textLengthOf(payload.arguments))
        lastMs = tsMs ?? lastMs
        lastKind = 'call'
      } else if (payload.type === 'function_call_output') {
        if (lastKind === 'call') {
          recordPhaseDelta(state, 'tools', lastMs, tsMs)
        }
        const callId = typeof payload.call_id === 'string' ? payload.call_id : ''
        const failed = isFailedCommandOutput(payload.output)
        recordToolResultMetrics(
          state,
          toolMetaByCallId.get(callId),
          'terminal',
          textLengthOf(payload.output),
          failed
        )
        lastMs = tsMs ?? lastMs
        lastKind = 'output'
      } else if (payload.type === 'message') {
        if (lastKind === 'output') {
          recordPhaseDelta(state, 'thinking', lastMs, tsMs)
        }
        state.categoryChars.chat += textLengthOf(payload.content)
        lastMs = tsMs ?? lastMs
        lastKind = 'message'
      }
    }
  }

  state.cacheReadTokens = maxTotalCached
  state.inputTokens = Math.max(0, maxTotalInput - maxTotalCached)
  state.outputTokens = maxTotalOutput
  return state
}

export { parseAntigravityTranscriptLines } from './context-xray-antigravity-parser'
