export type OrcaTamagotchiRange = 'today' | '7d' | '30d' | 'all'

export type ContextXRayCategory = 'skills' | 'docs' | 'codeRead' | 'codeEdit' | 'terminal' | 'chat'

export type ContextXRayAgent = 'claude' | 'codex' | 'antigravity'

export type OrcaAccessoryId = 'none' | 'headphones' | 'shades' | 'crown'

export type ContextCategoryCounts = Record<ContextXRayCategory, number>

export type ContextConsumerKind = 'skill' | 'doc' | 'code' | 'terminal'

export type ContextConsumerEntry = {
  label: string
  kind: ContextConsumerKind
  chars: number
  count: number
  failedCount?: number
}

export type ContextXRaySession = {
  sessionId: string
  agent: ContextXRayAgent
  projectKey: string
  projectLabel: string
  branch: string | null
  model: string | null
  lastActiveAt: string
  lastActiveMs: number
  durationMinutes: number
  turns: number
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  totalTokens: number
  peakTurnTokens: number
  thinkingDurationMs: number
  toolsDurationMs: number
  estimatedCostUsd: number | null
  isBotOrAutomation: boolean
  categoryChars: ContextCategoryCounts
  skillsRead: string[]
  docsRead: string[]
  readCount: number
  editCount: number
  commandCount: number
  reReadFileCount: number
  editLoopCount: number
  failedCommandCount: number
  topConsumers: ContextConsumerEntry[]
  topRepeatedConsumers?: ContextConsumerEntry[]
}

export type ContextXRayProjectOption = {
  key: string
  label: string
}

export type ContextXRaySnapshot = {
  scannedAt: number
  sessions: ContextXRaySession[]
  knownProjects: ContextXRayProjectOption[]
}

export type ContextXRayTurnRequest = {
  sessionId: string
  providerSessionId?: string
  messageTimestampMs?: number
}

export type ContextXRayTurnSnapshot = {
  agent: ContextXRayAgent
  sessionId: string
  roundIndex: number
  totalRounds: number
  startedAtMs: number
  endedAtMs: number
  durationMs: number
  promptPreview: string | null
  internalTurns: number
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  totalTokens: number
  chatTotalTokens: number
  peakTurnTokens: number
  thinkingDurationMs: number
  toolsDurationMs: number
  estimatedCostUsd: number | null
  categoryChars: ContextCategoryCounts
  skillsRead: string[]
  docsRead: string[]
  readCount: number
  editCount: number
  commandCount: number
  reReadFileCount: number
  editLoopCount: number
  failedCommandCount: number
  topConsumers: ContextConsumerEntry[]
  topRepeatedConsumers?: ContextConsumerEntry[]
}

export function createEmptyCategoryCounts(): ContextCategoryCounts {
  return {
    skills: 0,
    docs: 0,
    codeRead: 0,
    codeEdit: 0,
    terminal: 0,
    chat: 0
  }
}
