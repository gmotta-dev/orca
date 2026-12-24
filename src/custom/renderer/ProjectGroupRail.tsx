import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { GroupMark } from '@/components/sidebar/worktree-list/rows/custom-group-appearance'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import type { ExecutionHostId } from '../../shared/execution-host/execution-host'
import { fitProjectGroupRail } from '../shared/project-group-rail-fit'
import {
  useProjectGroupEntries,
  useProjectGroupStatuses,
  type ProjectGroupEntry
} from './project-group-entries'
import { ProjectGroupMenu, type ProjectGroupMenuActions } from './ProjectGroupMenu'
import { ProjectGroupPanel } from './ProjectGroupPanel'
import {
  ProjectGroupCornerBadge,
  projectGroupBadgeCutout,
  projectGroupStatusLabel
} from './ProjectGroupStatusMark'
import { useProjectsHeaderStore } from './projects-header-store'

const BUBBLE = 30
const GAP = 6
const OPEN_DELAY_MS = 150
const CLOSE_DELAY_MS = 300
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
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const held = useRef(false)
  const content = useRef<HTMLDivElement>(null)
  const cancel = (): void => clearTimeout(timer.current)
  useEffect(() => () => clearTimeout(timer.current), [])
  const change = (next: boolean): void => {
    cancel()
    setOpen(next)
  }
  const later = (next: boolean, delay: number): void => {
    cancel()
    timer.current = setTimeout(() => {
      // A menu can close with the pointer still resting on the panel, which fires no enter event.
      if (next || (!held.current && !content.current?.matches(':hover'))) {
        setOpen(next)
      }
    }, delay)
  }
  return {
    open,
    content,
    change,
    cancel,
    enter: (event: React.PointerEvent) => {
      if (event.pointerType === 'mouse') {
        later(true, OPEN_DELAY_MS)
      }
    },
    leave: () => later(false, CLOSE_DELAY_MS),
    hold: (next: boolean) => {
      held.current = next
      if (!next) {
        later(false, CLOSE_DELAY_MS)
      }
    }
  }
}

function Rail({
  entries,
  activeGroupId,
  onSelect,
  actions
}: RailProps & { entries: readonly ProjectGroupEntry[] }): React.JSX.Element {
  const t = useTranslate()
  const rail = useRef<HTMLDivElement>(null)
  const panel = useHoverPanel()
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
            onPointerEnter={panel.enter}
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
                  onClick={() => onSelect(entry === active ? null : entry.group.id)}
                />
              </ProjectGroupMenu>
            ))}
            {hidden.length > 0 && (
              <OverflowBubble
                hidden={hidden}
                open={panel.open}
                onClick={() => panel.change(true)}
              />
            )}
          </div>
        </div>
      </PopoverAnchor>
      <PopoverContent
        ref={panel.content}
        tone="menu"
        side="right"
        align="start"
        sideOffset={12}
        collisionPadding={8}
        aria-label={title}
        className="scrollbar-sleek flex max-h-(--radix-popover-content-available-height) w-72 max-w-[calc(100vw-16px)] flex-col gap-0.5 overflow-y-auto p-1.5"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => {
          if (event.target instanceof Node && rail.current?.contains(event.target)) {
            event.preventDefault()
          }
        }}
        onPointerEnter={panel.cancel}
        onPointerLeave={panel.leave}
      >
        <ProjectGroupPanel
          entries={entries}
          activeGroupId={activeGroupId}
          onSelect={onSelect}
          onMenuOpenChange={panel.hold}
          actions={actions}
        />
      </PopoverContent>
    </Popover>
  )
}

function Bubble({
  entry: { group, projects, count, refs },
  active,
  onClick
}: {
  entry: ProjectGroupEntry
  active: boolean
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
  onClick
}: {
  hidden: readonly ProjectGroupEntry[]
  open: boolean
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
