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

export function deriveLiveOrcaMood(args: {
  entries: Iterable<AgentStatusEntry>
  acknowledgedAgentsByPaneKey: Record<string, number>
  now: number
  worktreeMetaMap: ReadonlyMap<string, WorktreeFilterMeta>
  ignoredProjectKeys: readonly string[]
  ignoreBotsAndAutomations: boolean
  ignoreInLiveSidebar: boolean
}): Exclude<MiniOrcaMood, 'sleep'> {
  const ignored = new Set(args.ignoredProjectKeys)
  let hasWorking = false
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
      return 'waiting'
    }
    if (entry.state === 'working' && entry.workingMode !== 'monitoring') {
      hasWorking = true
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

  if (hasWorking) {
    return 'working'
  }
  if (hasDone) {
    return 'happy'
  }
  return 'idle'
}
