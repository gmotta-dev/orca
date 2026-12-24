import type React from 'react'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { LazyBotCreationDialog, LazyBotGroupMembersDialog } from './create/lazy-bot-dialogs'

export type BotCreationMode = 'new' | 'import' | null

export function SidebarBotsSectionDialogs({
  creation,
  setCreation,
  editingGroup,
  setEditingGroup,
  newGroupBots,
  onCreated
}: {
  creation: BotCreationMode
  setCreation: (mode: BotCreationMode) => void
  editingGroup: BotGroup | 'new' | null
  setEditingGroup: (group: BotGroup | 'new' | null) => void
  newGroupBots: readonly Bot[] | undefined
  onCreated: () => void
}): React.JSX.Element {
  return (
    <>
      {creation ? (
        <LazyBotCreationDialog
          mode={creation}
          onClose={() => setCreation(null)}
          onCreated={onCreated}
          onImport={() => setCreation('import')}
        />
      ) : null}
      {editingGroup ? (
        <LazyBotGroupMembersDialog
          group={editingGroup === 'new' ? undefined : editingGroup}
          availableBots={editingGroup === 'new' ? newGroupBots : undefined}
          onClose={() => setEditingGroup(null)}
        />
      ) : null}
    </>
  )
}
