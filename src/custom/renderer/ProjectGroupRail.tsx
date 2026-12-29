import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { GroupMark } from '@/components/sidebar/worktree-list/rows/custom-group-appearance'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ExecutionHostId } from '../../shared/execution-host/execution-host'
import { fitProjectGroupRail } from '../shared/project-group-rail-fit'
import {
  useProjectGroupEntries,
  useProjectGroupStatuses,
  type ProjectGroupEntry
} from './project-group-entries'
import { ProjectGroupMenu, type ProjectGroupMenuActions } from './ProjectGroupMenu'
import { ProjectGroupPanel, ProjectGroupTitle } from './ProjectGroupPanel'
import { ProjectGroupTree } from './ProjectGroupTree'
import {
  ProjectGroupCornerBadge,
  projectGroupBadgeCutout,
  projectGroupStatusLabel
} from './ProjectGroupStatusMark'
import { useProjectsHeaderStore } from './projects-header-store'

const BUBBLE = 30
const GAP = 6
const OPEN_DELAY_MS = 150
const SWITCH_DELAY_MS = 80
const CLOSE_DELAY_MS = 300
const ALL_GROUPS = ''
const CARD_IN_USE = '[data-worktree-card-menu-open], input:focus'
const BUBBLE_SIZE = {
  '--sl-mark-size': `${BUBBLE}px`,
  '--sl-glyph-size': '17px',
  gap: GAP
} as React.CSSProperties
const BUBBLE_CLASS =
  'relative block shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring'

type RailProps = {
  defaultHostId: ExecutionHostId
  activeGroupId: string | null
  onSelect: (groupId: string | null) => void
  actions: ProjectGroupMenuActions
}

/** Group bubbles, drawn in the Projects header by the list that they scope. */
export function ProjectGroupRail(props: RailProps): React.JSX.Element | null {
  const target = useProjectsHeaderStore((s) => s.groupsTarget)
  const entries = useProjectGroupEntries(props.defaultHostId)
  return target && entries.length > 0
    ? createPortal(<Rail {...props} entries={entries} />, target)
    : null
}

function useWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }
    const measure = (): void => setWidth(element.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return width
}

/** Opens on a resting pointer; stays while the pointer, or a menu opened from it, is in use. */
function useHoverPanel() {
  const [open, setOpen] = useState(false)
  // Kept after closing, so the exit animation still draws what was open.
  const [target, setTarget] = useState(ALL_GROUPS)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const held = useRef(false)
  const content = useRef<HTMLDivElement>(null)
  const cancel = (): void => clearTimeout(timer.current)
  useEffect(() => () => clearTimeout(timer.current), [])
  const change = (next: boolean): void => {
    cancel()
    setOpen(next)
  }
  const show = (next: string): void => {
    cancel()
    setTarget(next)
    setOpen(true)
  }
  const closeLater = (): void => {
    cancel()
    timer.current = setTimeout(() => {
      // A menu can close with the pointer still resting on the panel, which fires no enter event.
      const panel = content.current
      if (!held.current && !panel?.matches(':hover') && !panel?.querySelector(CARD_IN_USE)) {
        setOpen(false)
      }
    }, CLOSE_DELAY_MS)
  }
  return {
    open,
    target,
    content,
    show,
    change,
    cancel,
    enter: (event: React.PointerEvent, next: string) => {
      if (event.pointerType === 'mouse') {
        cancel()
        timer.current = setTimeout(() => show(next), open ? SWITCH_DELAY_MS : OPEN_DELAY_MS)
      }
    },
    leave: closeLater,
    hold: (next: boolean) => {
      held.current = next
      if (!next) {
        closeLater()
      }
    }
  }
}

/** The order holds while a panel is open, so a bubble never moves from under the pointer. */
function useSteadyOrder(
  entries: readonly ProjectGroupEntry[],
  hold: boolean
): readonly ProjectGroupEntry[] {
  const [settled, setSettled] = useState(entries)
  if (!hold && settled !== entries) {
    setSettled(entries)
  }
  return useMemo(() => {
    if (!hold) {
      return entries
    }
    const ranks = new Map(settled.map((entry, index) => [entry.group.id, index]))
    const rank = (entry: ProjectGroupEntry): number => ranks.get(entry.group.id) ?? ranks.size
    return [...entries].sort((left, right) => rank(left) - rank(right))
  }, [entries, hold, settled])
}

function Rail({
  entries: recentEntries,
  activeGroupId,
  onSelect,
  actions
}: RailProps & { entries: readonly ProjectGroupEntry[] }): React.JSX.Element {
  const t = useTranslate()
  const rail = useRef<HTMLDivElement>(null)
  const panel = useHoverPanel()
  const entries = useSteadyOrder(recentEntries, panel.open)
  const target = entries.find((entry) => entry.group.id === panel.target)
  const capacity = Math.floor((useWidth(rail) + GAP) / (BUBBLE + GAP))
  const active = entries.find((entry) => entry.group.id === activeGroupId)
  const { shown, hidden } = useMemo(
    () => fitProjectGroupRail(entries, active, capacity),
    [active, capacity, entries]
  )
  const title = t('projectGroupRail.title', 'Groups')
  return (
    <Popover open={panel.open} onOpenChange={panel.change}>
      <PopoverAnchor asChild>
        <div ref={rail} role="group" aria-label={title} className="flex min-w-0 flex-1 justify-end">
          <div
            className="flex shrink-0 items-center"
            style={BUBBLE_SIZE}
            onPointerLeave={panel.leave}
          >
            {shown.map((entry) => (
              <ProjectGroupMenu
                key={entry.group.id}
                group={entry.group}
                actions={actions}
                onOpenChange={() => panel.change(false)}
              >
                <Bubble
                  entry={entry}
                  active={entry === active}
                  onPointerEnter={(event) => panel.enter(event, entry.group.id)}
                  onClick={() => onSelect(entry === active ? null : entry.group.id)}
                />
              </ProjectGroupMenu>
            ))}
            {hidden.length > 0 && (
              <OverflowBubble
                hidden={hidden}
                open={panel.open && !target}
                onPointerEnter={(event) => panel.enter(event, ALL_GROUPS)}
                onClick={() => panel.show(ALL_GROUPS)}
              />
            )}
          </div>
        </div>
      </PopoverAnchor>
      <PopoverContent
        ref={panel.content}
        tone="menu"
        side="bottom"
        align="end"
        sideOffset={8}
        collisionPadding={8}
        aria-label={target?.group.name ?? title}
        className={cn(
          'flex max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-16px)] flex-col',
          target ? 'p-0' : 'scrollbar-sleek gap-0.5 overflow-y-auto p-1.5'
        )}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onFocusOutside={(event) => {
          // A pane can take focus back mid-press; closing then would swallow the click.
          if (panel.content.current?.matches(':hover') || rail.current?.matches(':hover')) {
            event.preventDefault()
          }
        }}
        onInteractOutside={(event) => {
          if (event.target instanceof Node && rail.current?.contains(event.target)) {
            event.preventDefault()
          }
        }}
        onPointerEnter={panel.cancel}
        onPointerLeave={panel.leave}
      >
        {target ? (
          <>
            <ProjectGroupTitle entry={target} />
            <ProjectGroupTree
              key={target.group.id}
              entry={target}
              onOpenWorkspace={() => panel.change(false)}
            />
          </>
        ) : (
          <ProjectGroupPanel
            entries={entries}
            activeGroupId={activeGroupId}
            onSelect={onSelect}
            onMenuOpenChange={panel.hold}
            actions={actions}
          />
        )}
      </PopoverContent>
    </Popover>
  )
}

function Bubble({
  entry: { group, projects, count, refs },
  active,
  onPointerEnter,
  onClick
}: {
  entry: ProjectGroupEntry
  active: boolean
  onPointerEnter: (event: React.PointerEvent) => void
  onClick: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const status = useProjectGroupStatuses(refs)[0]?.status
  const countLabel = t('customGroup.projects', '{{count}} projects', {
    count,
    defaultValue_one: '{{count}} project'
  })
  const statusLabel = status && projectGroupStatusLabel(status, t)
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={[group.name, countLabel, statusLabel].filter(Boolean).join(', ')}
      data-project-group-bubble={group.id}
      className={BUBBLE_CLASS}
      onPointerEnter={onPointerEnter}
      onClick={onClick}
    >
      <span className="block" style={projectGroupBadgeCutout(status)}>
        <GroupMark group={group} projects={projects} solid={active} />
      </span>
      <ProjectGroupCornerBadge status={status} />
    </button>
  )
}

function OverflowBubble({
  hidden,
  open,
  onPointerEnter,
  onClick
}: {
  hidden: readonly ProjectGroupEntry[]
  open: boolean
  onPointerEnter: (event: React.PointerEvent) => void
  onClick: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const refs = useMemo(() => hidden.flatMap((entry) => entry.refs), [hidden])
  const status = useProjectGroupStatuses(refs)[0]?.status
  const label = t('projectGroupRail.more', '{{count}} more groups', {
    count: hidden.length,
    defaultValue_one: '{{count}} more group'
  })
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={[label, status && projectGroupStatusLabel(status, t)].filter(Boolean).join(', ')}
      className={BUBBLE_CLASS}
      onPointerEnter={onPointerEnter}
      onClick={onClick}
    >
      <span
        className="flex items-center justify-center rounded-full bg-foreground/10 text-[11px] font-semibold text-muted-foreground"
        style={{ width: BUBBLE, height: BUBBLE, ...projectGroupBadgeCutout(status) }}
      >
        +{hidden.length}
      </span>
      <ProjectGroupCornerBadge status={status} />
    </button>
  )
}
