import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronRight, MessageCircle, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { openBotWorkspace } from '@/lib/bot-catalog'
import { openBotGroup } from '@/lib/bot-group-catalog'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { botGroupFaces } from '../../../../shared/bots/bot-group-face-layout'
import { botGroupMemberBots } from '../../../../shared/bots/bot-group-roster'
import type { BotPreviewSignal } from '../../../../shared/bots/bot-collapsed-preview'
import { BotGroupFaces } from './BotGroupFaces'
import { BotAvatar } from './avatars/BotAvatar'
import { botErrorMessage } from './bot-presentation'
import { botSidebarEntryKey, type getHostKeyedBotSidebarEntries } from './bot-sidebar-entry-keys'

export type BotPanel = 'hover' | 'pinned' | BotGroup | null

export function useBotRailPanel(onOpened: () => void) {
  const [panel, setPanel] = useState<BotPanel>(null)
  const onOpenBot = useCallback(() => {
    setPanel(null)
    onOpened()
  }, [onOpened])
  return { panel, setPanel, onOpenBot }
}

function moveFocus(e: React.KeyboardEvent<HTMLDivElement>): void {
  if (
    !['ArrowDown', 'ArrowUp'].includes(e.key) ||
    (e.target instanceof Element && e.target.closest('input,textarea,[contenteditable]'))
  ) {
    return
  }
  const buttons = Array.from(
    e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),[tabindex="0"]')
  ).filter((node) => node.offsetWidth > 0)
  if (!buttons.length) {
    return
  }
  e.preventDefault()
  e.stopPropagation()
  const index = buttons.indexOf(document.activeElement as HTMLElement)
  buttons[(index + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length].focus()
}

export function BotRail({
  entries,
  bots,
  facts,
  panel,
  setPanel,
  onOpenBot,
  onEdit,
  dialogs,
  children
}: {
  entries: readonly ReturnType<typeof getHostKeyedBotSidebarEntries>[number][]
  bots: readonly Bot[]
  facts: readonly { bot: Bot; sortSignal: BotPreviewSignal }[]
  panel: BotPanel
  setPanel: React.Dispatch<React.SetStateAction<BotPanel>>
  onOpenBot: () => void
  onEdit: (group: BotGroup) => void
  dialogs: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const title = t('bots.section.title', 'Bots')
  const signals = new Map(facts.map((fact) => [botSidebarEntryKey(fact.bot), fact.sortSignal]))
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const anchor = useRef<HTMLDivElement>(null)
  const cancel = () => clearTimeout(timer.current)
  useEffect(() => () => clearTimeout(timer.current), [])
  const close = () => {
    cancel()
    setPanel(null)
  }
  const leave = () => {
    cancel()
    timer.current = setTimeout(
      () => setPanel((current) => (current === 'hover' ? null : current)),
      300
    )
  }
  const pin = () => setPanel((current) => (current === 'hover' ? 'pinned' : current))
  const group = panel && typeof panel === 'object' ? panel : null
  const members = (item: BotGroup) =>
    botGroupMemberBots(
      item,
      bots.filter((bot) => bot.hostId === item.hostId)
    )
  const openBot = (bot: Bot) => {
    void openBotWorkspace(bot)
      .then((opened) => {
        if (opened) {
          onOpenBot()
        }
      })
      .catch((error: unknown) => toast.error(botErrorMessage(error)))
  }
  const toggle = () => {
    cancel()
    setPanel((current) => (!current || current === 'hover' ? 'pinned' : null))
  }
  return (
    <>
      <Popover
        open={!!panel}
        onOpenChange={(open) => {
          if (!open) {
            close()
          }
        }}
      >
        <PopoverAnchor asChild>
          <div
            ref={anchor}
            className="mx-2 flex h-11 shrink-0 items-center gap-2 border-y border-sidebar-border px-1"
            onPointerEnter={(e) => {
              cancel()
              if (e.pointerType === 'mouse' && !panel) {
                timer.current = setTimeout(() => setPanel((current) => current ?? 'hover'), 150)
              }
            }}
            onPointerLeave={leave}
            onPointerDown={cancel}
          >
            <button
              type="button"
              className="h-full shrink-0 px-1 text-[13px] font-semibold"
              aria-expanded={!!panel}
              onClick={toggle}
            >
              {title}
            </button>
            <div className="flex min-w-0 flex-1 items-center overflow-x-auto py-1 [scrollbar-width:none]">
              <div className="ml-auto flex shrink-0 items-center gap-1">
                {entries.map((entry) => {
                  if (entry.kind === 'group') {
                    const faces = botGroupFaces(members(entry.group).slice(0, 2), (bot) => bot.id)
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        className="shrink-0"
                        aria-label={entry.group.name}
                        aria-haspopup="dialog"
                        onClick={() => setPanel(entry.group)}
                      >
                        {faces.length ? (
                          <BotGroupFaces faces={faces} slot={24} className="size-6" />
                        ) : (
                          <Users className="size-5" />
                        )}
                      </button>
                    )
                  }
                  const signal = signals.get(entry.id)
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      className="relative shrink-0"
                      aria-label={entry.bot.name}
                      onClick={() => openBot(entry.bot)}
                    >
                      <BotAvatar bot={entry.bot} className="size-6 rounded-full text-2xs" />
                      {signal && (
                        <span
                          className="absolute bottom-0 right-0 size-1.5 rounded-full ring-2 ring-worktree-sidebar"
                          style={{
                            background:
                              signal === 'attention'
                                ? 'var(--color-status-warning-text)'
                                : signal === 'working'
                                  ? 'var(--color-agent-working)'
                                  : 'var(--color-blue-400)'
                          }}
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
            <button
              type="button"
              className="h-full shrink-0 px-1 text-muted-foreground"
              aria-label={title}
              aria-expanded={!!panel}
              onClick={toggle}
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </PopoverAnchor>
        <PopoverContent
          tone="panel"
          side="right"
          align="start"
          sideOffset={12}
          collisionPadding={8}
          aria-label={title}
          onOpenAutoFocus={(e) => {
            if (panel === 'hover') {
              e.preventDefault()
            }
          }}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            if (e.target instanceof Node && anchor.current?.contains(e.target)) {
              e.preventDefault()
            }
          }}
          onPointerEnter={cancel}
          onPointerLeave={leave}
          onPointerDownCapture={pin}
          onFocusCapture={pin}
          onKeyDown={moveFocus}
          className="flex max-h-[min(70vh,var(--radix-popover-content-available-height))] w-72 max-w-[calc(100vw-16px)] flex-col bg-worktree-sidebar text-worktree-sidebar-foreground"
        >
          <Popover
            open={!!group}
            onOpenChange={(open) => {
              if (!open) {
                setPanel((current) => (current && typeof current === 'object' ? 'pinned' : current))
              }
            }}
          >
            <PopoverAnchor className="flex min-h-0 flex-col">{children}</PopoverAnchor>
            {group && (
              <PopoverContent
                tone="menu"
                side="right"
                sideOffset={6}
                align="start"
                collisionPadding={8}
                onKeyDown={moveFocus}
                className="scrollbar-sleek flex max-h-[min(70vh,var(--radix-popover-content-available-height))] w-56 flex-col overflow-y-auto p-1"
              >
                <div className="truncate px-2 py-1.5 text-xs font-semibold">{group.name}</div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 justify-start"
                  onClick={() =>
                    void openBotGroup(group)
                      .then(onOpenBot)
                      .catch((error: unknown) => toast.error(botErrorMessage(error)))
                  }
                >
                  <MessageCircle className="size-4" />
                  {t('sidebar.rail.room', 'Group conversation')}
                </Button>
                {members(group).map((bot) => (
                  <Button
                    variant="ghost"
                    size="sm"
                    key={botSidebarEntryKey(bot)}
                    className="shrink-0 justify-start"
                    onClick={() => openBot(bot)}
                  >
                    <BotAvatar bot={bot} className="size-5 rounded-full text-2xs" />
                    <span className="truncate">{bot.name}</span>
                  </Button>
                ))}
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 justify-start"
                  onClick={() => {
                    close()
                    onEdit(group)
                  }}
                >
                  <Users className="size-4" />
                  {t('sidebar.rail.edit', 'Edit group')}
                </Button>
              </PopoverContent>
            )}
          </Popover>
        </PopoverContent>
      </Popover>
      {/* Outside the panel, so a dialog stays up when the panel closes. */}
      {dialogs}
    </>
  )
}
