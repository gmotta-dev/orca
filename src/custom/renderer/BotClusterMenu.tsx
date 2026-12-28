import React, { useState } from 'react'
import { MessageCircle, Plus, Users } from 'lucide-react'
import { toast } from 'sonner'
import { BotAvatar } from '@/components/bots/avatars/BotAvatar'
import { FolderMenuContext } from '@/components/bots/BotFolderMenu'
import { openBotFromSidebar } from '@/components/bots/BotRow'
import {
  BotGroupContextMenuBody,
  BotRowContextMenuContent
} from '@/components/bots/BotRowContextMenu'
import { botErrorMessage } from '@/components/bots/bot-presentation'
import { botSidebarEntryKey } from '@/components/bots/bot-sidebar-entry-keys'
import type { FolderRow } from '@/components/bots/bot-sidebar-folders'
import type { BotSidebarSelectionEntry as Entry } from '@/components/bots/use-bot-sidebar-selection'
import { WorktreeTitleInlineRename } from '@/components/sidebar/workspace-card/identity/WorktreeTitleInlineRename'
import { Button } from '@/components/ui/button'
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { updateBot } from '@/lib/bot-catalog'
import { openBotGroup } from '@/lib/bot-group-catalog'
import { callBotRpc } from '@/lib/bot-hosts'
import { cn } from '@/lib/class-names'
import { BOT_NAME_MAX_LENGTH, type Bot } from '../../shared/bot-types'
import type { BotGroup } from '../../shared/bots/bot-group'
import { botGroupMemberBots } from '../../shared/bots/bot-group-roster'
import { BotCluster, BotMarkGlyph, clusterBots, useBotMarkedName } from './BotCluster'
import type { BotMark, BotMarks } from './bot-marks'

export type BotClusterEntry = FolderRow<Entry> | Extract<Entry, { kind: 'group' }>

const ROW_CLASS = 'w-full shrink-0 justify-start font-normal'

type MenuProps = {
  bots: readonly Bot[]
  marks: BotMarks
  isActive: (entry: Entry) => boolean
  onOpened: () => void
  onManageGroup: (group: BotGroup) => void
}

/** What a folder or a group chat holds, in a menu of its own beside the list. */
export function BotClusterMenu({
  entry,
  renameId,
  onRenameConsumed,
  ...props
}: MenuProps & {
  entry: BotClusterEntry
  /** A member whose name starts in edit mode. */
  renameId?: string
  onRenameConsumed: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const members = entry.kind === 'folder' ? entry.members : clusterBots([entry], props.bots)
  const count = members.length
  const hasChat = entry.kind === 'folder' && entry.members.some(({ kind }) => kind === 'group')
  return (
    <>
      <div className="flex items-baseline gap-2 px-2 py-1.5 text-xs">
        <span className="min-w-0 flex-1 truncate font-semibold">
          {entry.kind === 'folder' ? entry.folder.name : entry.group.name}
        </span>
        <span className="shrink-0 text-muted-foreground">
          {hasChat
            ? t('bots.folders.items', '{{count}} items', {
                count,
                defaultValue_one: '{{count}} item'
              })
            : t('bots.folders.size', '{{count}} bots', {
                count,
                defaultValue_one: '{{count}} bot'
              })}
        </span>
      </div>
      {entry.kind === 'group' ? (
        <GroupChatItems {...props} group={entry.group} />
      ) : count > 0 ? (
        entry.members.map((member) => (
          <MemberItem
            key={member.id}
            {...props}
            entry={member}
            beginRename={renameId === member.id}
            onRenameConsumed={onRenameConsumed}
          />
        ))
      ) : (
        <AddBotsItem row={entry} />
      )}
    </>
  )
}

function AddBotsItem({ row }: { row: FolderRow<Entry> }): React.JSX.Element {
  const t = useTranslate()
  const menu = React.use(FolderMenuContext)
  return row.folder.keys.length > 0 ? (
    <p className="px-2 py-1 text-xs text-muted-foreground">
      {t('bots.options.noneMatch', 'No bots match these filters.')}
    </p>
  ) : (
    <Button
      variant="ghost"
      size="sm"
      className={ROW_CLASS}
      onClick={() => menu?.edit({ kind: 'add', folder: row.folder })}
    >
      <Plus className="size-4" />
      {t('bots.folders.add', 'Add bots or group chats')}
    </Button>
  )
}

function openRoom(group: BotGroup, onOpened: () => void): void {
  void openBotGroup(group)
    .then((roomId) => {
      if (roomId !== null) {
        onOpened()
      }
    })
    .catch((error: unknown) => toast.error(botErrorMessage(error)))
}

function GroupChatItems({
  group,
  bots,
  marks,
  onOpened,
  onManageGroup
}: MenuProps & { group: BotGroup }): React.JSX.Element {
  const t = useTranslate()
  const members = botGroupMemberBots(group, bots)
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className={ROW_CLASS}
        onClick={() => openRoom(group, onOpened)}
      >
        <MessageCircle className="size-4" />
        {t('sidebar.rail.room', 'Group conversation')}
      </Button>
      {members.map((bot) => (
        <Button
          key={botSidebarEntryKey(bot)}
          variant="ghost"
          size="sm"
          className={ROW_CLASS}
          onClick={() => openBotFromSidebar(bot, onOpened)}
        >
          <BotAvatar bot={bot} className="size-5.5 rounded-full text-2xs" />
          <MemberName name={bot.name} mark={marks.get(botSidebarEntryKey(bot))} />
        </Button>
      ))}
      <Button variant="ghost" size="sm" className={ROW_CLASS} onClick={() => onManageGroup(group)}>
        <Users className="size-4" />
        {t('sidebar.rail.edit', 'Edit group')}
      </Button>
    </>
  )
}

function MemberName({
  name,
  mark
}: {
  name: string
  mark: BotMark | undefined
}): React.JSX.Element {
  return (
    <>
      <span className="min-w-0 flex-1 truncate text-left">{name}</span>
      {mark && <BotMarkGlyph mark={mark} />}
    </>
  )
}

function MemberItem({
  entry,
  bots,
  marks,
  isActive,
  onOpened,
  onManageGroup,
  beginRename,
  onRenameConsumed
}: MenuProps & {
  entry: Entry
  beginRename: boolean
  onRenameConsumed: () => void
}): React.JSX.Element {
  const [renameRequested, setRenameRequested] = useState(false)
  const markedName = useBotMarkedName()
  const owner = entry.kind === 'bot' ? entry.bot : entry.group
  const mark = marks.get(entry.id)
  const active = isActive(entry)
  const picture =
    entry.kind === 'bot' ? (
      <BotAvatar bot={entry.bot} className="size-5.5 shrink-0 rounded-full text-2xs" />
    ) : (
      <BotCluster bots={clusterBots([entry], bots)} className="size-5.5" />
    )
  if (renameRequested || beginRename) {
    return (
      <div className="flex h-8 shrink-0 items-center gap-1.5 px-2.5 text-sm">
        {picture}
        <WorktreeTitleInlineRename
          displayName={owner.name}
          editingPresentation="field"
          editingClassName="flex-1"
          inputClassName="h-6 focus-visible:ring-inset"
          maxLength={BOT_NAME_MAX_LENGTH}
          beginEditing
          onRename={(name) => renameEntry(entry, name)}
          onEditingChange={(editing) => {
            if (!editing) {
              setRenameRequested(false)
              onRenameConsumed()
            }
          }}
        />
      </div>
    )
  }
  const startRename = (): void => setRenameRequested(true)
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={markedName(owner.name, mark)}
          aria-current={active || undefined}
          className={cn(ROW_CLASS, active && 'bg-accent text-accent-foreground')}
          onClick={() =>
            entry.kind === 'bot'
              ? openBotFromSidebar(entry.bot, onOpened)
              : openRoom(entry.group, onOpened)
          }
        >
          {picture}
          <MemberName name={owner.name} mark={mark} />
        </Button>
      </ContextMenuTrigger>
      {entry.kind === 'bot' ? (
        <BotRowContextMenuContent bot={entry.bot} home={entry.home} onRename={startRename} />
      ) : (
        <ContextMenuContent className="w-52">
          <BotGroupContextMenuBody
            group={entry.group}
            home={entry.home}
            windowKey={null}
            onRename={startRename}
            onManageMembers={() => onManageGroup(entry.group)}
          />
        </ContextMenuContent>
      )}
    </ContextMenu>
  )
}

async function renameEntry(entry: Entry, name: string): Promise<void> {
  try {
    await (entry.kind === 'group'
      ? callBotRpc(entry.group, 'bots.groups.update', {
          groupId: entry.group.id,
          revision: entry.group.revision,
          name
        })
      : updateBot(entry.bot, { name }))
  } catch (error) {
    throw new Error(botErrorMessage(error))
  }
}
