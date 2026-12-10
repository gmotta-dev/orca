import {
  createEmptyCategoryCounts,
  type ContextCategoryCounts,
  type ContextXRayAgent
} from '../../../shared/pets/orca-tamagotchi-types'
import { stripQuotes, type ToolClassification } from './context-xray-classifier'

export type ParsedTranscriptMetrics = {
  sessionId: string
  agent: ContextXRayAgent
  cwd: string | null
  branch: string | null
  model: string | null
  firstTimestampMs: number | null
  lastTimestampMs: number | null
  turns: number
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  categoryChars: ContextCategoryCounts
  skillsRead: string[]
  docsRead: string[]
  readCount: number
  editCount: number
  commandCount: number
  touchedPaths: string[]
  isAutomationHint: boolean
}

export function createInitialMetrics(
  sessionId: string,
  agent: ContextXRayAgent
): ParsedTranscriptMetrics {
  return {
    sessionId,
    agent,
    cwd: null,
    branch: null,
    model: null,
    firstTimestampMs: null,
    lastTimestampMs: null,
    turns: 0,
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    categoryChars: createEmptyCategoryCounts(),
    skillsRead: [],
    docsRead: [],
    readCount: 0,
    editCount: 0,
    commandCount: 0,
    touchedPaths: [],
    isAutomationHint: false
  }
}

export function recordTouch(state: ParsedTranscriptMetrics, pathValue: string | null): void {
  if (!pathValue || state.touchedPaths.length >= 60) {
    return
  }
  const clean = stripQuotes(pathValue)
  if (clean.length > 2) {
    state.touchedPaths.push(clean)
  }
}

export function updateTimeBounds(state: ParsedTranscriptMetrics, ms: number | null): void {
  if (ms === null) {
    return
  }
  if (state.firstTimestampMs === null || ms < state.firstTimestampMs) {
    state.firstTimestampMs = ms
  }
  if (state.lastTimestampMs === null || ms > state.lastTimestampMs) {
    state.lastTimestampMs = ms
  }
}

export function applyToolClassification(
  state: ParsedTranscriptMetrics,
  cls: ToolClassification,
  chars: number
): void {
  state.categoryChars[cls.category] += Math.max(0, chars)
  if (
    cls.skillLabel &&
    !state.skillsRead.includes(cls.skillLabel) &&
    state.skillsRead.length < 40
  ) {
    state.skillsRead.push(cls.skillLabel)
  }
  if (cls.docLabel && !state.docsRead.includes(cls.docLabel) && state.docsRead.length < 40) {
    state.docsRead.push(cls.docLabel)
  }
  if (cls.counter === 'read') {
    state.readCount += 1
  } else if (cls.counter === 'edit') {
    state.editCount += 1
  } else if (cls.counter === 'command') {
    state.commandCount += 1
  }
}
