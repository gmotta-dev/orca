import {
  createEmptyCategoryCounts,
  type ContextCategoryCounts,
  type ContextConsumerEntry,
  type ContextConsumerKind,
  type ContextXRayAgent,
  type ContextXRayCategory
} from '../../../shared/pets/orca-tamagotchi-types'
import { stripQuotes, type ToolClassification } from './context-xray-classifier'

const MAX_STEP_GAP_MS = 5 * 60 * 1000
const MAX_CONSUMERS_TRACKED = 120
const MAX_TOP_CONSUMERS = 12

export type PendingToolMeta = {
  category: ContextXRayCategory
  consumerKind?: ContextConsumerKind
  consumerLabel?: string
  isCommand?: boolean
}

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
  peakTurnTokens: number
  thinkingDurationMs: number
  toolsDurationMs: number
  categoryChars: ContextCategoryCounts
  skillsRead: string[]
  docsRead: string[]
  readCount: number
  editCount: number
  commandCount: number
  fileReadCounts: Record<string, number>
  fileEditCounts: Record<string, number>
  failedCommandCount: number
  consumerTotals: Record<string, ContextConsumerEntry>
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
    peakTurnTokens: 0,
    thinkingDurationMs: 0,
    toolsDurationMs: 0,
    categoryChars: createEmptyCategoryCounts(),
    skillsRead: [],
    docsRead: [],
    readCount: 0,
    editCount: 0,
    commandCount: 0,
    fileReadCounts: {},
    fileEditCounts: {},
    failedCommandCount: 0,
    consumerTotals: {},
    touchedPaths: [],
    isAutomationHint: false
  }
}

export function toPendingToolMeta(cls: ToolClassification): PendingToolMeta {
  return {
    category: cls.category,
    consumerKind: cls.consumerKind,
    consumerLabel: cls.consumerLabel,
    isCommand: cls.counter === 'command'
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

export function recordTurnPeak(state: ParsedTranscriptMetrics, turnTokens: number): void {
  if (turnTokens > state.peakTurnTokens) {
    state.peakTurnTokens = turnTokens
  }
}

export function recordPhaseDelta(
  state: ParsedTranscriptMetrics,
  phase: 'thinking' | 'tools',
  prevMs: number | null,
  nextMs: number | null
): void {
  if (prevMs === null || nextMs === null) {
    return
  }
  const delta = nextMs - prevMs
  if (delta <= 0 || delta > MAX_STEP_GAP_MS) {
    return
  }
  if (phase === 'thinking') {
    state.thinkingDurationMs += delta
  } else {
    state.toolsDurationMs += delta
  }
}

function recordConsumerChars(
  state: ParsedTranscriptMetrics,
  kind: ContextConsumerKind | undefined,
  label: string | undefined,
  chars: number,
  options?: { incrementCount?: boolean; failed?: boolean }
): void {
  if (!kind || !label) {
    return
  }
  const key = `${kind}:${label}`
  const existing = state.consumerTotals[key]
  if (existing) {
    existing.chars += Math.max(0, chars)
    if (options?.incrementCount) {
      existing.count += 1
    }
    if (options?.failed) {
      existing.failedCount = (existing.failedCount ?? 0) + 1
    }
    return
  }
  if (Object.keys(state.consumerTotals).length >= MAX_CONSUMERS_TRACKED) {
    return
  }
  state.consumerTotals[key] = {
    label,
    kind,
    chars: Math.max(0, chars),
    count: options?.incrementCount ? 1 : 0,
    ...(options?.failed ? { failedCount: 1 } : {})
  }
}

export function isFailedCommandOutput(value: unknown, explicitError = false): boolean {
  if (explicitError) {
    return true
  }
  const text =
    typeof value === 'string'
      ? value
      : Array.isArray(value)
        ? value
            .map((item) =>
              item &&
              typeof item === 'object' &&
              typeof (item as { text?: unknown }).text === 'string'
                ? (item as { text: string }).text
                : ''
            )
            .join('\n')
        : ''
  if (!text) {
    return false
  }
  return (
    /(?:exit\s*(?:code|status)|exited with (?:code|status)|failed with exit code)\s*[:=]?\s*-?[1-9]\d*/i.test(
      text
    ) || /command failed/i.test(text.slice(0, 240))
  )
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
    if (cls.normalizedPath) {
      state.fileReadCounts[cls.normalizedPath] = (state.fileReadCounts[cls.normalizedPath] ?? 0) + 1
    }
  } else if (cls.counter === 'edit') {
    state.editCount += 1
    if (cls.normalizedPath) {
      state.fileEditCounts[cls.normalizedPath] = (state.fileEditCounts[cls.normalizedPath] ?? 0) + 1
    }
  } else if (cls.counter === 'command') {
    state.commandCount += 1
  }
  recordConsumerChars(state, cls.consumerKind, cls.consumerLabel, chars, { incrementCount: true })
}

export function recordToolResultMetrics(
  state: ParsedTranscriptMetrics,
  meta: PendingToolMeta | undefined,
  fallbackCategory: ContextXRayCategory,
  outputChars: number,
  failed: boolean
): void {
  const category = meta?.category ?? fallbackCategory
  state.categoryChars[category] += Math.max(0, outputChars)
  if (failed && meta?.isCommand) {
    state.failedCommandCount += 1
  }
  recordConsumerChars(state, meta?.consumerKind, meta?.consumerLabel, outputChars, {
    failed: failed && Boolean(meta?.isCommand)
  })
}

export function finalizeSessionDiagnostics(state: ParsedTranscriptMetrics): {
  reReadFileCount: number
  editLoopCount: number
  topConsumers: ContextConsumerEntry[]
  topRepeatedConsumers: ContextConsumerEntry[]
} {
  let reReadFileCount = 0
  for (const count of Object.values(state.fileReadCounts)) {
    if (count >= 3) {
      reReadFileCount += 1
    }
  }
  let editLoopCount = 0
  for (const count of Object.values(state.fileEditCounts)) {
    if (count >= 5) {
      editLoopCount += 1
    }
  }
  const allConsumers = Object.values(state.consumerTotals)
  const topConsumers = allConsumers
    .filter((entry) => entry.chars > 0)
    .sort((a, b) => b.chars - a.chars)
    .slice(0, MAX_TOP_CONSUMERS)
  const topRepeatedConsumers = allConsumers
    .filter((entry) => entry.count >= 2)
    .sort((a, b) => b.count - a.count || b.chars - a.chars)
    .slice(0, MAX_TOP_CONSUMERS)
  return { reReadFileCount, editLoopCount, topConsumers, topRepeatedConsumers }
}
