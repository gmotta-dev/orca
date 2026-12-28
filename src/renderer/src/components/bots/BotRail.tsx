import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, Users } from 'lucide-react'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import {
  BotCluster,
  BotMarkedPicture,
  clusterBots,
  useBotMarkedName
} from '../../../../custom/renderer/BotCluster'
import { BotClusterMenu, type BotClusterEntry } from '../../../../custom/renderer/BotClusterMenu'
import { topBotMark, type BotMarks } from '../../../../custom/renderer/bot-marks'
import { BotAvatar } from './avatars/BotAvatar'
import { BotFolderProvider } from './BotFolderProvider'
import { openBotFromSidebar } from './BotRow'
import type { FolderRow } from './bot-sidebar-folders'
import type { BotSidebarSelectionEntry as Entry } from './use-bot-sidebar-selection'

const OPEN_DELAY_MS = 150
// Counted from the pointer's last move, so crossing other faces on the way to a menu keeps it.
const SWITCH_REST_MS = 120
const CLOSE_DELAY_MS = 300

export type BotPanel = 'hover' | 'pinned' | null
/** The open menu of a folder or group chat, beside the rail or the panel it was opened from. */
export type BotFlyout = {
  key: string
  from: 'rail' | 'panel'
  pinned: boolean
  renameId?: string
} | null

export function useBotRailPanel(onOpened: () => void) {
  const [panel, setPanel] = useState<BotPanel>(null)
  const [flyout, setFlyout] = useState<BotFlyout>(null)
  const onOpenBot = useCallback(() => {
    setPanel(null)
    setFlyout(null)
    onOpened()
  }, [onOpened])
  return { panel, setPanel, flyout, setFlyout, onOpenBot }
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

function clusterKeyAt(target: EventTarget): string | null {
  return target instanceof Element
    ? (target.closest<HTMLElement>('[data-bot-cluster]')?.dataset.botCluster ?? null)
    : null
}

type FlyoutProps = {
  flyout: NonNullable<BotFlyout>
  edge: React.RefObject<HTMLElement | null>
  entry: BotClusterEntry
  children: React.ReactNode
  onClose: () => void
  onPointerEnter: () => void
  onPointerLeave: () => void
  onPin: () => void
}

function ClusterFlyout({
  flyout,
  edge,
  entry,
  children,
  onClose,
  onPointerEnter,
  onPointerLeave,
  onPin
}: FlyoutProps): React.JSX.Element {
  // Level with the row, but always clear of the whole panel or rail.
  const anchor = useMemo(
    () => ({
      current: {
        getBoundingClientRect: () => {
          const outer = edge.current?.getBoundingClientRect() ?? new DOMRect()
          const row = edge.current
            ?.querySelector(`[data-bot-cluster="${CSS.escape(flyout.key)}"]`)
            ?.getBoundingClientRect()
          const { top, height } = row ?? outer
          return new DOMRect(outer.left, top, outer.width, height)
        }
      }
    }),
    [edge, flyout.key]
  )
  return (
    <Popover open onOpenChange={(open) => !open && onClose()}>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent
        tone="menu"
        side="right"
        align="start"
        sideOffset={flyout.from === 'rail' ? 12 : 6}
        alignOffset={-5}
        collisionPadding={8}
        aria-label={entry.kind === 'folder' ? entry.folder.name : entry.group.name}
        onOpenAutoFocus={(e) => {
          if (!flyout.pinned || flyout.renameId) {
            e.preventDefault()
          }
        }}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => {
          // Cancels a rename first; the next Escape closes the menu.
          if (e.target instanceof HTMLInputElement) {
            e.preventDefault()
          }
        }}
        onInteractOutside={(e) => {
          if (e.target instanceof Element && clusterKeyAt(e.target)) {
            e.preventDefault()
          }
        }}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        // Portal events bubble through React to the panel's own hover tracking.
        onPointerMove={(e) => e.stopPropagation()}
        onPointerDownCapture={onPin}
        onFocusCapture={onPin}
        onKeyDown={moveFocus}
        className="scrollbar-sleek flex max-h-[min(70vh,var(--radix-popover-content-available-height))] w-56 flex-col overflow-y-auto p-1"
      >
        {children}
      </PopoverContent>
    </Popover>
  )
}

export function BotRail({
  entries,
  bots,
  marks,
  panel,
  setPanel,
  flyout,
  setFlyout,
  isActiveHome,
  activeGroupId,
  folderProps,
  onOpenBot,
  onEdit,
  dialogs,
  children
}: {
  entries: readonly (Entry | FolderRow<Entry>)[]
  bots: readonly Bot[]
  marks: BotMarks
  panel: BotPanel
  setPanel: React.Dispatch<React.SetStateAction<BotPanel>>
  flyout: BotFlyout
  setFlyout: React.Dispatch<React.SetStateAction<BotFlyout>>
  isActiveHome: (bot: Bot, homeId: string) => boolean
  activeGroupId: string | null | undefined
  folderProps: Omit<React.ComponentProps<typeof BotFolderProvider>, 'children'>
  onOpenBot: () => void
  onEdit: (group: BotGroup) => void
  dialogs: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const markedName = useBotMarkedName()
  const title = t('bots.section.title', 'Bots')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const anchor = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  // What the running timer will open, so moves over one target don't restart its first opening.
  const next = useRef<string | null | undefined>(undefined)
  const cancel = () => {
    clearTimeout(timer.current)
    next.current = undefined
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  const later = (delay: number, run: () => void) => {
    cancel()
    timer.current = setTimeout(() => {
      next.current = undefined
      run()
    }, delay)
  }
  const closeFlyout = () => setFlyout(null)
  const close = () => {
    cancel()
    setPanel(null)
    closeFlyout()
  }
  const leave = () =>
    later(CLOSE_DELAY_MS, () => {
      setPanel((current) => (current === 'hover' ? null : current))
      setFlyout((current) => (current?.pinned ? current : null))
    })
  const pin = () => setPanel((current) => (current === 'hover' ? 'pinned' : current))
  const pinFlyout = () =>
    setFlyout((current) => (current && !current.pinned ? { ...current, pinned: true } : current))
  const hoverRail = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.buttons || panel === 'pinned' || flyout?.pinned) {
      return
    }
    const key = clusterKeyAt(e.target)
    if (key ? flyout?.key === key : panel === 'hover') {
      cancel()
      return
    }
    const opened = panel !== null || flyout !== null
    if (!opened && next.current === key) {
      return
    }
    later(opened ? SWITCH_REST_MS : OPEN_DELAY_MS, () => {
      setPanel(key ? null : 'hover')
      setFlyout(key ? { key, from: 'rail', pinned: false } : null)
    })
    next.current = key
  }
  const hoverPanel = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.buttons || flyout?.pinned) {
      return
    }
    const key = clusterKeyAt(e.target)
    if (key === (flyout?.key ?? null)) {
      cancel()
      return
    }
    later(key ? SWITCH_REST_MS : CLOSE_DELAY_MS, () =>
      setFlyout(key ? { key, from: 'panel', pinned: false } : null)
    )
  }
  const toggle = () => {
    cancel()
    closeFlyout()
    setPanel((current) => (!current || current === 'hover' ? 'pinned' : null))
  }
  const openEntry = entries.find((entry) => entry.id === flyout?.key)
  const menu = flyout && openEntry && openEntry.kind !== 'bot' && (
    <ClusterFlyout
      key={flyout.key}
      flyout={flyout}
      edge={flyout.from === 'rail' ? anchor : panelRef}
      entry={openEntry}
      onClose={closeFlyout}
      onPointerEnter={cancel}
      onPointerLeave={leave}
      onPin={pinFlyout}
    >
      <BotClusterMenu
        entry={openEntry}
        bots={bots}
        marks={marks}
        isActive={(entry) =>
          entry.kind === 'bot'
            ? isActiveHome(entry.bot, entry.home.id)
            : activeGroupId === entry.group.id
        }
        renameId={flyout.renameId}
        onRenameConsumed={() =>
          setFlyout((current) => current && { ...current, renameId: undefined })
        }
        onOpened={onOpenBot}
        onManageGroup={(group) => {
          close()
          onEdit(group)
        }}
      />
    </ClusterFlyout>
  )
  return (
    // The menus sit outside the list, so they need its folder actions; their dialog outlives them.
    <BotFolderProvider {...folderProps}>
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
            onPointerEnter={cancel}
            onPointerMove={hoverRail}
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
              <div className="ml-auto flex shrink-0 items-center gap-1.5">
                {entries.map((entry) => {
                  if (entry.kind === 'bot') {
                    const mark = marks.get(entry.id)
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        className="shrink-0 rounded-full"
                        aria-label={markedName(entry.bot.name, mark)}
                        onClick={() => openBotFromSidebar(entry.bot, onOpenBot)}
                      >
                        <BotMarkedPicture mark={mark} className="size-6">
                          <BotAvatar bot={entry.bot} className="size-6 rounded-full text-2xs" />
                        </BotMarkedPicture>
                      </button>
                    )
                  }
                  const members = entry.kind === 'folder' ? entry.members : [entry]
                  const faces = clusterBots(members, bots)
                  // An empty folder is only managed from the panel.
                  if (entry.kind === 'folder' && !faces.length) {
                    return null
                  }
                  const mark = topBotMark(members, marks)
                  const open = flyout?.key === entry.id
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      data-bot-cluster={entry.id}
                      className="shrink-0 rounded-full hover:[&_[data-bot-cluster-disc]]:bg-foreground/20 aria-expanded:[&_[data-bot-cluster-disc]]:bg-foreground/20"
                      aria-label={markedName(
                        entry.kind === 'folder' ? entry.folder.name : entry.group.name,
                        mark
                      )}
                      aria-haspopup="dialog"
                      aria-expanded={open}
                      onClick={() => {
                        cancel()
                        setPanel(null)
                        setFlyout({ key: entry.id, from: 'rail', pinned: true })
                      }}
                    >
                      <BotCluster
                        bots={faces}
                        mark={mark}
                        fallback={<Users className="size-4" />}
                      />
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
          ref={panelRef}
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
          onPointerMove={hoverPanel}
          onPointerLeave={leave}
          onPointerDownCapture={pin}
          onFocusCapture={pin}
          onKeyDown={moveFocus}
          className="flex max-h-[min(70vh,var(--radix-popover-content-available-height))] w-72 max-w-[calc(100vw-16px)] flex-col bg-worktree-sidebar text-worktree-sidebar-foreground"
        >
          {children}
          {flyout?.from === 'panel' && menu}
        </PopoverContent>
      </Popover>
      {flyout?.from === 'rail' && menu}
      {/* Outside the panel, so a dialog stays up when the panel closes. */}
      {dialogs}
    </BotFolderProvider>
  )
}
