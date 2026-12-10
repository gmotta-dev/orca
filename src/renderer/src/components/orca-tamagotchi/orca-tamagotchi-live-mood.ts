import type { AgentStatusEntry } from '../../../../shared/agent-status/contracts/agent-status-types'
import {
  AGENT_STATUS_STALE_AFTER_MS,
  isAgentStatusFresh
} from '../../../../shared/agent-status/contracts/agent-status-freshness'
import {
  agentAttentionTurnAt,
  isAgentTurnUnacknowledged
} from '@/attention/agent-attention-acknowledgement'
import type { MiniOrcaMood } from './MiniOrcaSvg'

export type WorktreeFilterMeta = {
  projectKey: string
  isBotOrAutomation: boolean
}

export function buildWorktreeMetaIndex(
  repos: readonly { id: string; displayName?: string | null; path: string }[],
  worktreesByRepo: Record<
    string,
    readonly { id: string; botOwner?: unknown; automationProvenance?: unknown }[]
  >
): { map: Map<string, WorktreeFilterMeta>; repoLabels: string[] } {
  const repoLabelById = new Map<string, string>()
  for (const repo of repos) {
    const label = repo.displayName?.trim() || repo.path.split(/[\\/]/).at(-1) || repo.id
    repoLabelById.set(repo.id, label)
  }
  const map = new Map<string, WorktreeFilterMeta>()
  for (const [repoId, list] of Object.entries(worktreesByRepo)) {
    const projectKey = (repoLabelById.get(repoId) ?? repoId).trim().toLowerCase()
    for (const wt of list) {
      map.set(wt.id, {
        projectKey,
        isBotOrAutomation: Boolean(wt.botOwner || wt.automationProvenance)
      })
    }
  }
  return { map, repoLabels: [...repoLabelById.values()] }
}

export function shouldIgnoreLiveEntry(
  entry: AgentStatusEntry,
  worktreeMetaMap: ReadonlyMap<string, WorktreeFilterMeta>,
  ignoredProjects: ReadonlySet<string>,
  ignoreBotsAndAutomations: boolean
): boolean {
  if (!entry.worktreeId) {
    return false
  }
  const meta = worktreeMetaMap.get(entry.worktreeId)
  if (!meta) {
    return false
  }
  if (ignoreBotsAndAutomations && meta.isBotOrAutomation) {
    return true
  }
  return ignoredProjects.has(meta.projectKey)
}

export type AquariumAgitationLevel = 0 | 1 | 2 | 3 | 4

export type LiveOrcaStatus = {
  mood: Exclude<MiniOrcaMood, 'sleep'>
  activeWorkingCount: number
  agitationLevel: AquariumAgitationLevel
}

export function agitationLevelForWorkingCount(activeWorkingCount: number): AquariumAgitationLevel {
  if (activeWorkingCount <= 0) {
    return 0
  }
  if (activeWorkingCount === 1) {
    return 1
  }
  if (activeWorkingCount === 2) {
    return 2
  }
  if (activeWorkingCount === 3) {
    return 3
  }
  return 4
}

export function deriveLiveOrcaStatus(args: {
  entries: Iterable<AgentStatusEntry>
  acknowledgedAgentsByPaneKey: Record<string, number>
  now: number
  worktreeMetaMap: ReadonlyMap<string, WorktreeFilterMeta>
  ignoredProjectKeys: readonly string[]
  ignoreBotsAndAutomations: boolean
  ignoreInLiveSidebar: boolean
}): LiveOrcaStatus {
  const ignored = new Set(args.ignoredProjectKeys)
  let hasWaiting = false
  let activeWorkingCount = 0
  let hasDone = false

  for (const entry of args.entries) {
    if (!isAgentStatusFresh(entry, args.now, AGENT_STATUS_STALE_AFTER_MS)) {
      continue
    }
    if (
      args.ignoreInLiveSidebar &&
      shouldIgnoreLiveEntry(entry, args.worktreeMetaMap, ignored, args.ignoreBotsAndAutomations)
    ) {
      continue
    }
    if (entry.state === 'blocked' || entry.state === 'waiting') {
      hasWaiting = true
    } else if (entry.state === 'working' && entry.workingMode !== 'monitoring') {
      activeWorkingCount += 1
    } else if (
      entry.state === 'done' &&
      isAgentTurnUnacknowledged(
        args.acknowledgedAgentsByPaneKey[entry.paneKey] ?? 0,
        agentAttentionTurnAt(entry)
      )
    ) {
      hasDone = true
    }
  }

  const mood: Exclude<MiniOrcaMood, 'sleep'> = hasWaiting
    ? 'waiting'
    : activeWorkingCount > 0
      ? 'working'
      : hasDone
        ? 'happy'
        : 'idle'

  return {
    mood,
    activeWorkingCount,
    agitationLevel: agitationLevelForWorkingCount(activeWorkingCount)
  }
}

export function deriveLiveOrcaMood(args: {
  entries: Iterable<AgentStatusEntry>
  acknowledgedAgentsByPaneKey: Record<string, number>
  now: number
  worktreeMetaMap: ReadonlyMap<string, WorktreeFilterMeta>
  ignoredProjectKeys: readonly string[]
  ignoreBotsAndAutomations: boolean
  ignoreInLiveSidebar: boolean
}): Exclude<MiniOrcaMood, 'sleep'> {
  return deriveLiveOrcaStatus(args).mood
}
