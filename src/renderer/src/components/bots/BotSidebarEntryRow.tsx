import React from 'react'
import { botGroupMemberBots } from '../../../../shared/bots/bot-sidebar-entries'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { getHostKeyedBotSidebarEntries } from './bot-sidebar-entry-keys'
import { BotGroupRow } from './BotGroupRow'
import { BotSidebarDragFrame, BotSidebarEntry, type BotSidebarEntryDrag } from './BotSidebarEntry'
import type { useBotSidebarReorder } from './use-bot-sidebar-reorder'
import type { useBotSidebarSelection } from './use-bot-sidebar-selection'

type SidebarBotEntry = ReturnType<typeof getHostKeyedBotSidebarEntries>[number]

export function BotSidebarEntryRow({
  entry,
  index,
  drag,
  entrySelection,
  pendingRenameKey,
  setPendingRenameKey,
  bots,
  allBots,
  tabScoped,
  keyboardPreview,
  activeGroupId,
  isActiveHome,
  rail,
  draggable,
  singleBotExpanded,
  onOpenBot,
  onShowGroup,
  onEditGroup,
  onDeleteGroup,
  onShortcutWorkersChange
}: {
  entry: SidebarBotEntry
  index: number
  drag: ReturnType<typeof useBotSidebarReorder>
  entrySelection: ReturnType<ReturnType<typeof useBotSidebarSelection>>
  pendingRenameKey: string | null
  setPendingRenameKey: React.Dispatch<React.SetStateAction<string | null>>
  bots: readonly Bot[]
  allBots: readonly Bot[]
  tabScoped: boolean
  keyboardPreview: boolean
  activeGroupId: string | null | undefined
  isActiveHome: (bot: Bot, homeId: string) => boolean
  rail: boolean
  draggable: boolean
  singleBotExpanded: boolean
  onOpenBot: () => void
  onShowGroup: (group: BotGroup) => void
  onEditGroup: (group: BotGroup) => void
  onDeleteGroup: (group: BotGroup) => void
  onShortcutWorkersChange: React.ComponentProps<typeof BotSidebarEntry>['onShortcutWorkersChange']
}): React.JSX.Element {
  const entryDrag: BotSidebarEntryDrag | undefined = draggable
    ? {
        index,
        dragging: drag.state.draggingGroupId === entry.id,
        settling: drag.state.draggingGroupId !== null,
        offset: drag.state.previewOffsetsById?.get(entry.id) ?? 0,
        onPointerDown: (event) => drag.onHandlePointerDown(event, entry.id)
      }
    : undefined
  const rename = {
    beginRename: pendingRenameKey === entry.id,
    onBeginRenameConsumed: () => setPendingRenameKey((c) => (c === entry.id ? null : c))
  }
  return entry.kind === 'group' ? (
    <BotSidebarDragFrame id={entry.id} drag={entryDrag}>
      <BotGroupRow
        group={entry.group}
        home={entry.home}
        members={botGroupMemberBots(entry.group, tabScoped ? allBots : bots)}
        isActive={!keyboardPreview && activeGroupId === entry.group.id}
        onOpen={onOpenBot}
        onShowGroup={rail ? () => onShowGroup(entry.group) : undefined}
        onManageMembers={() => onEditGroup(entry.group)}
        onDelete={() => onDeleteGroup(entry.group)}
        dragHandle={draggable}
        {...rename}
        selection={entrySelection}
      />
    </BotSidebarDragFrame>
  ) : (
    <BotSidebarEntry
      bot={entry.bot}
      home={entry.home}
      isActive={isActiveHome(entry.bot, entry.home.id)}
      onOpen={onOpenBot}
      drag={entryDrag}
      alwaysExpanded={singleBotExpanded}
      ignoreSleepingWorkers={tabScoped}
      onShortcutWorkersChange={onShortcutWorkersChange}
      {...rename}
      selection={entrySelection}
    />
  )
}
