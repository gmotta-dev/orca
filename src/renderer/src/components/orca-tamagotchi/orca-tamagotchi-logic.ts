import type {
  ContextXRayAgent,
  ContextXRaySession,
  OrcaTamagotchiRange
} from '../../../../shared/pets/orca-tamagotchi-types'
import {
  computeOrcaLevel,
  rangeCutoffMs,
  type OrcaLevelInfo,
  type OrcaTamagotchiPrefs
} from './orca-tamagotchi-prefs'

export * from './orca-tamagotchi-prefs'
export * from './orca-tamagotchi-xray'

export type ProjectUsageRow = {
  key: string
  label: string
  tokens: number
  turns: number
  sessions: number
  costUsd: number | null
}

export type AgentUsageRow = {
  agent: ContextXRayAgent
  label: string
  tokens: number
  turns: number
  sessions: number
}

export type DailyActivityBar = {
  dayKey: string
  label: string
  tokens: number
  turns: number
  active: boolean
}

export type DayActiveDot = { label: string; active: boolean }

export type OrcaAnalyticsSummary = {
  totalTokens: number
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  cacheReuseRate: number | null
  turns: number
  sessionsCount: number
  estimatedCostUsd: number | null
  activeDays: number
  currentStreakDays: number
  last7DaysActive: DayActiveDot[]
  dailyBars: DailyActivityBar[]
  projectRows: ProjectUsageRow[]
  agentRows: AgentUsageRow[]
  turnsByAgent: Record<ContextXRayAgent, number>
  petCountInRange: number
  feedCountInRange: number
  xpFromTurns: number
  xpFromVolume: number
  xpFromConsistency: number
  xpFromCare: number
  periodXp: number
}

const WEEKDAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

function localDayKey(ms: number): string {
  const d = new Date(ms)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function filterTamagotchiSessions(
  sessions: readonly ContextXRaySession[],
  options: {
    range: OrcaTamagotchiRange
    ignoredProjectKeys: readonly string[]
    ignoreBotsAndAutomations: boolean
    startedAtMs?: number
    projectResetAtMs?: Readonly<Record<string, number>>
    nowMs?: number
  }
): ContextXRaySession[] {
  const nowMs = options.nowMs ?? Date.now()
  const cutoff = Math.max(rangeCutoffMs(options.range, nowMs), options.startedAtMs ?? 0)
  const ignored = new Set(options.ignoredProjectKeys)

  return sessions.filter((session) => {
    const projectCutoff = Math.max(cutoff, options.projectResetAtMs?.[session.projectKey] ?? 0)
    if (session.lastActiveMs < projectCutoff) {
      return false
    }
    if (options.ignoreBotsAndAutomations && session.isBotOrAutomation) {
      return false
    }
    return !ignored.has(session.projectKey)
  })
}

export function computeStreakDays(dayKeys: ReadonlySet<string>, nowMs: number): number {
  let streak = 0
  const cursor = new Date(nowMs)
  cursor.setHours(12, 0, 0, 0)
  if (!dayKeys.has(localDayKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1)
  }
  while (dayKeys.has(localDayKey(cursor.getTime()))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

function summarizeSessions(
  sessions: readonly ContextXRaySession[],
  petTimestamps: readonly number[],
  feedTimestamps: readonly number[],
  liveBonusTurns: number,
  nowMs: number
): OrcaAnalyticsSummary {
  let inputTokens = 0
  let outputTokens = 0
  let cacheReadTokens = 0
  let cacheWriteTokens = 0
  let turns = 0
  let knownCost = 0
  let hasCost = false
  const activeDaySet = new Set<string>()
  const dayBuckets = new Map<string, { tokens: number; turns: number }>()
  const projMap = new Map<string, ProjectUsageRow>()
  const turnsByAgent: Record<ContextXRayAgent, number> = { claude: 0, codex: 0, antigravity: 0 }
  const agentMap = new Map<ContextXRayAgent, AgentUsageRow>([
    ['claude', { agent: 'claude', label: 'Claude Code', tokens: 0, turns: 0, sessions: 0 }],
    ['codex', { agent: 'codex', label: 'Codex', tokens: 0, turns: 0, sessions: 0 }],
    [
      'antigravity',
      { agent: 'antigravity', label: 'Antigravity (Gemini)', tokens: 0, turns: 0, sessions: 0 }
    ]
  ])

  for (const s of sessions) {
    inputTokens += s.inputTokens
    outputTokens += s.outputTokens
    cacheReadTokens += s.cacheReadTokens
    cacheWriteTokens += s.cacheWriteTokens
    turns += s.turns
    turnsByAgent[s.agent] += s.turns

    if (s.estimatedCostUsd !== null) {
      knownCost += s.estimatedCostUsd
      hasCost = true
    }

    const dk = localDayKey(s.lastActiveMs)
    activeDaySet.add(dk)
    const bucket = dayBuckets.get(dk)
    if (bucket) {
      bucket.tokens += s.totalTokens
      bucket.turns += s.turns
    } else {
      dayBuckets.set(dk, { tokens: s.totalTokens, turns: s.turns })
    }

    const proj = projMap.get(s.projectKey)
    if (proj) {
      proj.tokens += s.totalTokens
      proj.turns += s.turns
      proj.sessions += 1
      if (s.estimatedCostUsd !== null) {
        proj.costUsd = (proj.costUsd ?? 0) + s.estimatedCostUsd
      }
    } else {
      projMap.set(s.projectKey, {
        key: s.projectKey,
        label: s.projectLabel,
        tokens: s.totalTokens,
        turns: s.turns,
        sessions: 1,
        costUsd: s.estimatedCostUsd
      })
    }

    const ag = agentMap.get(s.agent)
    if (ag) {
      ag.tokens += s.totalTokens
      ag.turns += s.turns
      ag.sessions += 1
    }
  }

  const totalTokens = inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens
  const cacheDenominator = inputTokens + cacheReadTokens + cacheWriteTokens
  const cacheReuseRate = cacheDenominator > 0 ? cacheReadTokens / cacheDenominator : null

  const last7DaysActive: DayActiveDot[] = []
  const dailyBars: DailyActivityBar[] = []
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(nowMs)
    d.setHours(12, 0, 0, 0)
    d.setDate(d.getDate() - offset)
    const dk = localDayKey(d.getTime())
    const b = dayBuckets.get(dk)
    const lbl = WEEKDAY_SHORT[d.getDay()] ?? '?'
    last7DaysActive.push({ label: lbl, active: activeDaySet.has(dk) })
    dailyBars.push({
      dayKey: dk,
      label: lbl,
      tokens: b?.tokens ?? 0,
      turns: b?.turns ?? 0,
      active: activeDaySet.has(dk)
    })
  }

  const effectiveTurns = turns + liveBonusTurns
  const xpFromTurns = effectiveTurns * 3
  const xpFromVolume = Math.floor(totalTokens / 250_000)
  const xpFromConsistency = activeDaySet.size * 40
  const xpFromCare = petTimestamps.length * 3 + feedTimestamps.length * 8
  const periodXp = xpFromTurns + xpFromVolume + xpFromConsistency + xpFromCare

  return {
    totalTokens,
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    cacheReuseRate,
    turns: effectiveTurns,
    sessionsCount: sessions.length,
    estimatedCostUsd: hasCost ? knownCost : null,
    activeDays: activeDaySet.size,
    currentStreakDays: computeStreakDays(activeDaySet, nowMs),
    last7DaysActive,
    dailyBars,
    projectRows: [...projMap.values()].sort((a, b) => b.tokens - a.tokens || b.turns - a.turns),
    agentRows: [...agentMap.values()].sort((a, b) => b.tokens - a.tokens || b.turns - a.turns),
    turnsByAgent,
    petCountInRange: petTimestamps.length,
    feedCountInRange: feedTimestamps.length,
    xpFromTurns,
    xpFromVolume,
    xpFromConsistency,
    xpFromCare,
    periodXp
  }
}

export function computeOrcaAnalytics(
  allSessions: readonly ContextXRaySession[],
  prefs: OrcaTamagotchiPrefs,
  range: OrcaTamagotchiRange,
  nowMs = Date.now()
): { period: OrcaAnalyticsSummary; lifetimeLevel: OrcaLevelInfo } {
  const lifetimeSessions = filterTamagotchiSessions(allSessions, {
    range: 'all',
    ignoredProjectKeys: prefs.ignoredProjectKeys,
    ignoreBotsAndAutomations: prefs.ignoreBotsAndAutomations,
    startedAtMs: prefs.startedAtMs,
    projectResetAtMs: prefs.projectResetAtMs,
    nowMs
  })
  const periodSessions = filterTamagotchiSessions(allSessions, {
    range,
    ignoredProjectKeys: prefs.ignoredProjectKeys,
    ignoreBotsAndAutomations: prefs.ignoreBotsAndAutomations,
    startedAtMs: prefs.startedAtMs,
    projectResetAtMs: prefs.projectResetAtMs,
    nowMs
  })

  const lifetimePets = prefs.petTimestamps.filter((ts) => ts >= prefs.startedAtMs)
  const lifetimeFeeds = prefs.feedTimestamps.filter((ts) => ts >= prefs.startedAtMs)
  const lifetimeSummary = summarizeSessions(
    lifetimeSessions,
    lifetimePets,
    lifetimeFeeds,
    prefs.liveBonusTurns,
    nowMs
  )
  const cutoff = Math.max(rangeCutoffMs(range, nowMs), prefs.startedAtMs)
  const petsInRange = prefs.petTimestamps.filter((ts) => ts >= cutoff)
  const feedsInRange = prefs.feedTimestamps.filter((ts) => ts >= cutoff)
  const periodSummary = summarizeSessions(periodSessions, petsInRange, feedsInRange, 0, nowMs)

  return {
    period: periodSummary,
    lifetimeLevel: computeOrcaLevel(lifetimeSummary.periodXp)
  }
}
