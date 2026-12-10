import type { ContextXRayCategory } from '../../../shared/pets/orca-tamagotchi-types'
import {
  applyToolClassification,
  classifyToolCall,
  createInitialMetrics,
  extractFilePathFromArgs,
  parseTimestampMs,
  recordTouch,
  textLengthOf,
  updateTimeBounds,
  type ParsedTranscriptMetrics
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
  const toolCategoryById = new Map<string, ContextXRayCategory>()
  const seenTurnIds = new Set<string>()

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
    updateTimeBounds(state, parseTimestampMs(rec.timestamp))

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
        state.turns += 1
        state.inputTokens += Number(usage.input_tokens) || 0
        state.outputTokens += Number(usage.output_tokens) || 0
        state.cacheReadTokens += Number(usage.cache_read_input_tokens) || 0
        state.cacheWriteTokens += Number(usage.cache_creation_input_tokens) || 0
      }
    }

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
            toolCategoryById.set(b.id, cls.category)
          }
          recordTouch(state, extractFilePathFromArgs(b.input))
          applyToolClassification(state, cls, textLengthOf(b.input))
        } else if (b.type === 'tool_result') {
          const id = typeof b.tool_use_id === 'string' ? b.tool_use_id : ''
          state.categoryChars[toolCategoryById.get(id) ?? 'codeRead'] += textLengthOf(b.content)
        } else if (b.type === 'text' || b.type === 'thinking') {
          state.categoryChars.chat += textLengthOf(b.text ?? b.thinking)
        }
      }
    }
  }

  return state
}

export function parseCodexTranscriptLines(
  sessionId: string,
  lines: Iterable<string>
): ParsedTranscriptMetrics {
  const state = createInitialMetrics(sessionId, 'codex')
  const toolCategoryByCallId = new Map<string, ContextXRayCategory>()
  let maxTotalInput = 0
  let maxTotalOutput = 0
  let maxTotalCached = 0

  for (const line of lines) {
    const rec = parseJsonObject(line)
    if (!rec) {
      continue
    }
    updateTimeBounds(state, parseTimestampMs(rec.timestamp))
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
      if (total) {
        const nextIn = Number(total.input_tokens) || 0
        const nextOut = Number(total.output_tokens) || 0
        const nextCached = Number(total.cached_input_tokens) || 0
        if (nextIn > maxTotalInput || nextOut > maxTotalOutput) {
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
        const cls = classifyToolCall(payload.name, payload.arguments)
        if (typeof payload.call_id === 'string') {
          toolCategoryByCallId.set(payload.call_id, cls.category)
        }
        recordTouch(state, extractFilePathFromArgs(payload.arguments))
        applyToolClassification(state, cls, textLengthOf(payload.arguments))
      } else if (payload.type === 'function_call_output') {
        const callId = typeof payload.call_id === 'string' ? payload.call_id : ''
        state.categoryChars[toolCategoryByCallId.get(callId) ?? 'terminal'] += textLengthOf(
          payload.output
        )
      } else if (payload.type === 'message') {
        state.categoryChars.chat += textLengthOf(payload.content)
      }
    }
  }

  state.cacheReadTokens = maxTotalCached
  state.inputTokens = Math.max(0, maxTotalInput - maxTotalCached)
  state.outputTokens = maxTotalOutput
  return state
}

export function parseAntigravityTranscriptLines(
  sessionId: string,
  lines: Iterable<string>
): ParsedTranscriptMetrics {
  const state = createInitialMetrics(sessionId, 'antigravity')
  let pendingToolCategories: ContextXRayCategory[] = []

  for (const line of lines) {
    const rec = parseJsonObject(line)
    if (!rec) {
      continue
    }
    updateTimeBounds(state, parseTimestampMs(rec.created_at))
    if (typeof rec.model === 'string' && rec.model.length > 0) {
      state.model = rec.model
    }

    if (rec.type === 'USER_INPUT') {
      state.categoryChars.chat += textLengthOf(rec.content)
      pendingToolCategories = []
    } else if (rec.type === 'PLANNER_RESPONSE') {
      const inTok = Number(rec.input_tokens) || 0
      const cacheTok = Number(rec.cache_read_tokens) || 0
      const outTok = Number(rec.output_tokens) || 0
      if (inTok > 0 || outTok > 0 || cacheTok > 0) {
        state.turns += 1
        state.inputTokens += inTok
        state.cacheReadTokens += cacheTok
        state.outputTokens += outTok
      }
      if (typeof rec.content === 'string') {
        state.categoryChars.chat += rec.content.length
      }
      if (typeof rec.thinking === 'string') {
        state.categoryChars.chat += rec.thinking.length
      }
      const calls = Array.isArray(rec.tool_calls) ? rec.tool_calls : []
      pendingToolCategories = []
      for (const call of calls) {
        if (!call || typeof call !== 'object') {
          continue
        }
        const c = call as Record<string, unknown>
        if (typeof c.name !== 'string') {
          continue
        }
        const cls = classifyToolCall(c.name, c.args)
        pendingToolCategories.push(cls.category)
        recordTouch(state, extractFilePathFromArgs(c.args))
        applyToolClassification(state, cls, textLengthOf(c.args))
      }
    } else if (rec.type === 'GENERIC') {
      const cat = pendingToolCategories.shift() ?? 'codeRead'
      state.categoryChars[cat] += textLengthOf(rec.content)
      if (typeof rec.content === 'string') {
        const dirMatch = /Directory:\s*([^\r\n]+)/i.exec(rec.content)
        if (dirMatch?.[1]) {
          recordTouch(state, dirMatch[1].trim())
        }
      }
    }
  }

  return state
}
