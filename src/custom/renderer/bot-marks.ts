import { useMemo, useState } from 'react'
import { createAgentStatusEpochSelector } from '@/lib/agent-status/evidence/agent-status-epoch-selector'
import type { useBotPreviewFacts } from '@/components/bots/BotCollapsedPreview'
import { botSidebarEntryKey } from '@/components/bots/bot-sidebar-entry-keys'
import type { BotSidebarSelectionEntry as Entry } from '@/components/bots/use-bot-sidebar-selection'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import type { BotGroup } from '../../shared/bots/bot-group'
import { botGroupStatus } from '../../shared/bots/bot-group-status'

export type BotMark = 'attention' | 'working' | 'unread'
export type BotMarks = ReadonlyMap<string, BotMark>
type Fact = ReturnType<typeof useBotPreviewFacts>[number]

const isWorking = ({ status }: Fact): boolean => status === 'working' || status === 'monitoring'

function botMark(fact: Fact): BotMark | null {
  if (fact.hostDown) {
    return null
  }
  if (fact.sortSignal === 'attention') {
    return 'attention'
  }
  // Unlike the sort signal, work outranks unread: a running bot always spins.
  return isWorking(fact) ? 'working' : fact.unread ? 'unread' : null
}

// Joined, so the store only re-renders when some group's status changes.
const createGroupStatusesSelector = () =>
  createAgentStatusEpochSelector((state: AppState, groups: readonly BotGroup[]) =>
    groups
      .map((group) => botGroupStatus(group, state.agentStatusByPaneKey, Date.now()) ?? '')
      .join(',')
  )

/** What each bot and group chat shows on its face, by sidebar entry. */
export function useBotMarks(facts: readonly Fact[], entries: readonly Entry[]): BotMarks {
  const chats = useMemo(() => entries.filter((entry) => entry.kind === 'group'), [entries])
  const groups = useMemo(() => chats.map(({ group }) => group), [chats])
  const [selectStatuses] = useState(createGroupStatusesSelector)
  const statuses = useAppStore((state) => selectStatuses(state, groups))
  const marks = new Map<string, BotMark>()
  for (const fact of facts) {
    const mark = botMark(fact)
    if (mark) {
      marks.set(botSidebarEntryKey(fact.bot), mark)
    }
  }
  const chatStatuses = statuses.split(',')
  chats.forEach(({ id, home }, index) => {
    const status = chatStatuses[index]
    if (status) {
      marks.set(id, status === 'permission' ? 'attention' : 'working')
    } else if (home.isUnread) {
      marks.set(id, 'unread')
    }
  })
  return marks
}

export function topBotMark(entries: readonly Entry[], marks: BotMarks): BotMark | null {
  const shown = new Set(entries.map(({ id }) => marks.get(id)))
  return (['attention', 'working', 'unread'] as const).find((mark) => shown.has(mark)) ?? null
}
