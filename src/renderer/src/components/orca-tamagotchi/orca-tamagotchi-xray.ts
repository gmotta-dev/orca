import {
  createEmptyCategoryCounts,
  type ContextCategoryCounts,
  type ContextConsumerEntry,
  type ContextXRayAgent,
  type ContextXRayCategory,
  type ContextXRaySession
} from '../../../../shared/pets/orca-tamagotchi-types'

export type LabelCountItem = { label: string; count: number }

export const XRAY_CATEGORY_META: readonly {
  key: ContextXRayCategory
  label: string
  barClass: string
}[] = [
  { key: 'skills', label: 'Skills (SKILL.md)', barClass: 'bg-purple-400' },
  { key: 'docs', label: 'Docs & Rules (*.md)', barClass: 'bg-sky-400' },
  { key: 'codeRead', label: 'Code Reads', barClass: 'bg-indigo-400' },
  { key: 'codeEdit', label: 'Code Edits / Diffs', barClass: 'bg-emerald-400' },
  { key: 'terminal', label: 'Terminal / Logs', barClass: 'bg-orange-400' },
  { key: 'chat', label: 'Conversation', barClass: 'bg-slate-400' }
]

export function formatDurationMs(ms: number): string {
  const totalSec = Math.round(ms / 1000)
  if (totalSec < 60) {
    return `${totalSec}s`
  }
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  if (mins < 60) {
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`
  }
  const hrs = Math.floor(mins / 60)
  const remMins = mins % 60
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`
}

export type ProjectSummaryCard = {
  key: string
  label: string
  tokens: number
  turns: number
  sessions: number
  costUsd: number | null
  agents: ContextXRayAgent[]
  cacheReuseRate: number | null
  categoryPercents: Record<ContextXRayCategory, number>
  docsSkillsPercent: number
  wasteCount: number
}

export type ContextXRayBreakdown = {
  totalChars: number
  estimatedTokens: number
  totalTokens: number
  turns: number
  estimatedCostUsd: number | null
  agentsUsed: ContextXRayAgent[]
  cacheReuseRate: number | null
  peakTurnTokens: number
  avgTurnTokens: number
  thinkingDurationMs: number
  toolsDurationMs: number
  avgTurnDurationMs: number
  reReadFileCount: number
  editLoopCount: number
  failedCommandCount: number
  topConsumers: ContextConsumerEntry[]
  topRepeatedConsumers: ContextConsumerEntry[]
  sessionsAnalyzed: number
  sessionsWithDocsOrSkills: number
  categoryChars: ContextCategoryCounts
  categoryPercents: Record<ContextXRayCategory, number>
  topSkills: LabelCountItem[]
  topDocs: LabelCountItem[]
  readCount: number
  editCount: number
  commandCount: number
}

function toCategoryPercents(categoryChars: ContextCategoryCounts): {
  totalChars: number
  percents: Record<ContextXRayCategory, number>
} {
  const totalChars =
    categoryChars.skills +
    categoryChars.docs +
    categoryChars.codeRead +
    categoryChars.codeEdit +
    categoryChars.terminal +
    categoryChars.chat
  const pct = (val: number): number => (totalChars > 0 ? Math.round((val / totalChars) * 100) : 0)
  return {
    totalChars,
    percents: {
      skills: pct(categoryChars.skills),
      docs: pct(categoryChars.docs),
      codeRead: pct(categoryChars.codeRead),
      codeEdit: pct(categoryChars.codeEdit),
      terminal: pct(categoryChars.terminal),
      chat: pct(categoryChars.chat)
    }
  }
}

export function computeProjectSummaries(
  filteredSessions: readonly ContextXRaySession[]
): ProjectSummaryCard[] {
  type Accumulator = {
    key: string
    label: string
    tokens: number
    turns: number
    sessions: number
    inputTokens: number
    cacheReadTokens: number
    cacheWriteTokens: number
    costUsd: number | null
    agents: Set<ContextXRayAgent>
    categoryChars: ContextCategoryCounts
    wasteCount: number
  }
  const byProject = new Map<string, Accumulator>()

  for (const s of filteredSessions) {
    let acc = byProject.get(s.projectKey)
    if (!acc) {
      acc = {
        key: s.projectKey,
        label: s.projectLabel,
        tokens: 0,
        turns: 0,
        sessions: 0,
        inputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        costUsd: null,
        agents: new Set<ContextXRayAgent>(),
        categoryChars: createEmptyCategoryCounts(),
        wasteCount: 0
      }
      byProject.set(s.projectKey, acc)
    }
    acc.tokens += s.totalTokens
    acc.turns += s.turns
    acc.sessions += 1
    acc.inputTokens += s.inputTokens
    acc.cacheReadTokens += s.cacheReadTokens
    acc.cacheWriteTokens += s.cacheWriteTokens
    if (s.estimatedCostUsd !== null) {
      acc.costUsd = (acc.costUsd ?? 0) + s.estimatedCostUsd
    }
    acc.agents.add(s.agent)
    acc.categoryChars.skills += s.categoryChars.skills
    acc.categoryChars.docs += s.categoryChars.docs
    acc.categoryChars.codeRead += s.categoryChars.codeRead
    acc.categoryChars.codeEdit += s.categoryChars.codeEdit
    acc.categoryChars.terminal += s.categoryChars.terminal
    acc.categoryChars.chat += s.categoryChars.chat
    acc.wasteCount += s.reReadFileCount + s.editLoopCount + s.failedCommandCount
  }

  return [...byProject.values()]
    .map((acc) => {
      const { percents } = toCategoryPercents(acc.categoryChars)
      const cacheDenom = acc.inputTokens + acc.cacheReadTokens + acc.cacheWriteTokens
      return {
        key: acc.key,
        label: acc.label,
        tokens: acc.tokens,
        turns: acc.turns,
        sessions: acc.sessions,
        costUsd: acc.costUsd,
        agents: [...acc.agents],
        cacheReuseRate: cacheDenom > 0 ? acc.cacheReadTokens / cacheDenom : null,
        categoryPercents: percents,
        docsSkillsPercent: percents.docs + percents.skills,
        wasteCount: acc.wasteCount
      }
    })
    .sort((a, b) => b.tokens - a.tokens || b.turns - a.turns)
}

export function computeContextXRayBreakdown(
  filteredSessions: readonly ContextXRaySession[],
  selectedProjectKey: string
): ContextXRayBreakdown {
  const scoped =
    selectedProjectKey === 'all'
      ? filteredSessions
      : filteredSessions.filter((s) => s.projectKey === selectedProjectKey)

  const categoryChars = createEmptyCategoryCounts()
  const skillCounts = new Map<string, number>()
  const docCounts = new Map<string, number>()
  const consumerMap = new Map<string, ContextConsumerEntry>()
  const agentsUsed = new Set<ContextXRayAgent>()
  let sessionsWithDocsOrSkills = 0
  let readCount = 0
  let editCount = 0
  let commandCount = 0
  let totalTokens = 0
  let turns = 0
  let inputTokens = 0
  let cacheReadTokens = 0
  let cacheWriteTokens = 0
  let estimatedCostUsd: number | null = null
  let peakTurnTokens = 0
  let thinkingDurationMs = 0
  let toolsDurationMs = 0
  let reReadFileCount = 0
  let editLoopCount = 0
  let failedCommandCount = 0

  for (const s of scoped) {
    categoryChars.skills += s.categoryChars.skills
    categoryChars.docs += s.categoryChars.docs
    categoryChars.codeRead += s.categoryChars.codeRead
    categoryChars.codeEdit += s.categoryChars.codeEdit
    categoryChars.terminal += s.categoryChars.terminal
    categoryChars.chat += s.categoryChars.chat
    readCount += s.readCount
    editCount += s.editCount
    commandCount += s.commandCount
    totalTokens += s.totalTokens
    turns += s.turns
    inputTokens += s.inputTokens
    cacheReadTokens += s.cacheReadTokens
    cacheWriteTokens += s.cacheWriteTokens
    if (s.estimatedCostUsd !== null) {
      estimatedCostUsd = (estimatedCostUsd ?? 0) + s.estimatedCostUsd
    }
    agentsUsed.add(s.agent)
    peakTurnTokens = Math.max(peakTurnTokens, s.peakTurnTokens)
    thinkingDurationMs += s.thinkingDurationMs
    toolsDurationMs += s.toolsDurationMs
    reReadFileCount += s.reReadFileCount
    editLoopCount += s.editLoopCount
    failedCommandCount += s.failedCommandCount

    if (s.skillsRead.length > 0 || s.docsRead.length > 0) {
      sessionsWithDocsOrSkills += 1
    }
    for (const sk of s.skillsRead) {
      skillCounts.set(sk, (skillCounts.get(sk) ?? 0) + 1)
    }
    for (const doc of s.docsRead) {
      docCounts.set(doc, (docCounts.get(doc) ?? 0) + 1)
    }
    const seenInSession = new Set<string>()
    for (const consumer of [...s.topConsumers, ...(s.topRepeatedConsumers ?? [])]) {
      const key = `${consumer.kind}:${consumer.label}`
      if (seenInSession.has(key)) {
        continue
      }
      seenInSession.add(key)
      const existing = consumerMap.get(key)
      if (!existing) {
        consumerMap.set(key, { ...consumer })
      } else {
        existing.chars += consumer.chars
        existing.count += consumer.count
        if (consumer.failedCount) {
          existing.failedCount = (existing.failedCount ?? 0) + consumer.failedCount
        }
      }
    }
  }

  const { totalChars, percents } = toCategoryPercents(categoryChars)
  const cacheDenom = inputTokens + cacheReadTokens + cacheWriteTokens
  const totalMeasuredMs = thinkingDurationMs + toolsDurationMs

  return {
    totalChars,
    estimatedTokens: Math.round(totalChars / 4),
    totalTokens,
    turns,
    estimatedCostUsd,
    agentsUsed: [...agentsUsed],
    cacheReuseRate: cacheDenom > 0 ? cacheReadTokens / cacheDenom : null,
    peakTurnTokens,
    avgTurnTokens: turns > 0 ? Math.round(totalTokens / turns) : 0,
    thinkingDurationMs,
    toolsDurationMs,
    avgTurnDurationMs: turns > 0 && totalMeasuredMs > 0 ? Math.round(totalMeasuredMs / turns) : 0,
    reReadFileCount,
    editLoopCount,
    failedCommandCount,
    topConsumers: [...consumerMap.values()].sort((a, b) => b.chars - a.chars).slice(0, 6),
    topRepeatedConsumers: [...consumerMap.values()]
      .filter((entry) => entry.count >= 2)
      .sort((a, b) => b.count - a.count || b.chars - a.chars)
      .slice(0, 8),
    sessionsAnalyzed: scoped.length,
    sessionsWithDocsOrSkills,
    categoryChars,
    categoryPercents: percents,
    topSkills: [...skillCounts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
    topDocs: [...docCounts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
    readCount,
    editCount,
    commandCount
  }
}
