import React, { useCallback, useMemo, useState } from 'react'
import { LayoutGrid } from 'lucide-react'
import { useAppStore } from '@/store'
import { selectDrawsWorktreeCardCustom } from '@/store/appearance/worktree-card-style'
import { useTranslate } from '@/i18n/use-translate'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { RepoIconGlyph } from '@/components/repo/repo-icon'
import { appearancesFor } from '@/components/repo/RepoMark'
import { normalizeRepoBadgeColor } from '../../../../../../shared/repository/appearance/repo-badge-color'
import { repoMarkKey } from '../../../../../../shared/repository/appearance/repo-mark-appearance'
import type { HostSectionRow } from '../../../../../../shared/sidebar-list/hosts/host-section-rows'
import type { GroupHeaderRow } from '../../../../../../shared/sidebar-list/row-types'
import { GroupMark } from '../rows/custom-group-appearance'
import { RepoHeaderMenuScope } from '../rows/repo-header-project-actions'
import type { SectionHeaderRowContext } from '../rows/section-header-row-context'

const EMPTY_SELECTED: ReadonlySet<string> = new Set()

function keyOf(row: GroupHeaderRow): string {
  return row.collapseKey ?? row.key
}

function projectSections(rows: HostSectionRow[], selected: ReadonlySet<string>) {
  const roots = new Map<string, GroupHeaderRow>()
  const unread = new Set<string>()
  const activeRoots = new Set<string>()
  const matchedKeys = new Set<string>()
  const matchedKeysByRoot = new Map<string, Set<string>>()
  const filtered: HostSectionRow[] = []
  let host: HostSectionRow | undefined
  let root: string | null = null
  let depth: number | null = null
  let matchedSectionCount = 0
  let singleRepo = false
  for (const row of rows) {
    if (row.type === 'host-header') {
      host = row
      root = null
      depth = null
      continue
    }
    if (row.type === 'header') {
      const level = row.projectGroupDepth ?? 0
      const key = keyOf(row)
      if (level === 0) {
        root = row.repo || row.projectGroup?.id ? key : null
        if (root && !roots.has(root)) {
          roots.set(root, row)
        }
      }
      if (depth !== null && level <= depth) {
        depth = null
      }
      if (depth === null && selected.has(key)) {
        depth = level
        matchedKeys.add(key)
        if (root) {
          activeRoots.add(root)
          let keysForRoot = matchedKeysByRoot.get(root)
          if (!keysForRoot) {
            keysForRoot = new Set<string>()
            matchedKeysByRoot.set(root, keysForRoot)
          }
          keysForRoot.add(key)
        }
        matchedSectionCount += 1
        singleRepo = matchedSectionCount === 1 && !!row.repo
        if (host) {
          filtered.push(host)
        }
        host = undefined
      }
    }
    if (root && row.type === 'item' && row.worktree.isUnread) {
      unread.add(root)
    }
    if (depth !== null) {
      filtered.push(row)
    }
  }
  return {
    roots: [...roots.values()],
    unread,
    activeRoots,
    matchedKeys,
    matchedKeysByRoot,
    single: singleRepo,
    rows: filtered.length ? filtered : rows
  }
}

export function useProjectRail(rows: HostSectionRow[], enabled: boolean, reveal: boolean) {
  const custom = useAppStore(selectDrawsWorktreeCardCustom)
  const [selected, setSelected] = useState<ReadonlySet<string>>(EMPTY_SELECTED)
  const visible = enabled && custom
  const section = useMemo(
    () => (visible ? projectSections(rows, reveal ? EMPTY_SELECTED : selected) : null),
    [visible, rows, selected, reveal]
  )
  React.useEffect(() => {
    if (selected.size === 0) {
      return
    }
    const matched = section?.matchedKeys
    if (!matched || matched.size === 0) {
      setSelected(EMPTY_SELECTED)
      return
    }
    let changed = false
    for (const key of selected) {
      if (!matched.has(key)) {
        changed = true
        break
      }
    }
    if (changed) {
      setSelected(new Set([...selected].filter((key) => matched.has(key))))
    }
  }, [section, selected])

  const clear = useCallback(() => {
    setSelected(EMPTY_SELECTED)
  }, [])

  const toggle = useCallback(
    (key: string) => {
      setSelected((prev) => {
        const next = new Set(prev)
        const matchedForRoot = section?.matchedKeysByRoot.get(key)
        if (next.has(key) || (matchedForRoot && matchedForRoot.size > 0)) {
          next.delete(key)
          if (matchedForRoot) {
            for (const matchedKey of matchedForRoot) {
              next.delete(matchedKey)
            }
          }
        } else {
          next.add(key)
        }
        return next.size === 0 ? EMPTY_SELECTED : next
      })
    },
    [section]
  )

  const focus = useCallback((key: string) => {
    setSelected(new Set([key]))
  }, [])

  return section && section.roots.length ? { ...section, clear, toggle, focus } : null
}

export type Rail = NonNullable<ReturnType<typeof useProjectRail>>

function Tile({
  label,
  active,
  color,
  children,
  onClick,
  unread
}: {
  label: string
  active: boolean
  color?: string
  children: React.ReactNode
  onClick: () => void
  unread?: boolean
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="project-rail-tile relative flex size-[34px] shrink-0 items-center justify-center rounded-lg focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={label}
          aria-pressed={active}
          onClick={onClick}
          style={
            { '--rail-color': color ?? 'var(--worktree-sidebar-foreground)' } as React.CSSProperties
          }
        >
          {children}
          {unread && (
            <span className="absolute -right-px -top-px size-1.5 rounded-full bg-blue-400 ring-2 ring-worktree-sidebar" />
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function ProjectRail({
  rail,
  header
}: {
  rail: Rail
  header: SectionHeaderRowContext
}): React.JSX.Element {
  const t = useTranslate()
  const marks = useAppStore((s) => appearancesFor(s.repos))
  const all = t('sidebar.rail.all', 'All projects')
  return (
    <nav
      aria-label={all}
      className="flex w-11 shrink-0 flex-col items-center gap-2 border-r border-sidebar-border pt-1"
    >
      <Tile label={all} active={rail.activeRoots.size === 0} onClick={rail.clear}>
        <LayoutGrid className="size-[18px]" />
      </Tile>
      <div className="w-8 border-t border-sidebar-border" />
      <div className="scrollbar-sleek flex min-h-0 w-full flex-col items-center gap-1.5 overflow-y-auto py-0.5">
        {rail.roots.map((row) => {
          const key = keyOf(row)
          const group =
            row.projectGroup && 'createdFrom' in row.projectGroup ? row.projectGroup : null
          const appearance = row.repo ? marks.get(repoMarkKey(row.repo)) : undefined
          const label = row.label ?? row.repo?.displayName ?? group?.name ?? key
          const isActive = rail.activeRoots.has(key)
          return (
            <RepoHeaderMenuScope
              key={key}
              repo={row.repo ?? null}
              hostRepos={row.hostRepos}
              label={label}
              projectGroups={header.projectGroups}
              actions={header.projectActions}
            >
              <Tile
                label={label}
                active={isActive}
                color={appearance?.color ?? normalizeRepoBadgeColor(group?.color) ?? undefined}
                unread={rail.unread.has(key)}
                onClick={() => {
                  rail.toggle(key)
                  if (!isActive && header.collapsedGroups.has(key)) {
                    header.toggleGroupWithScrollAnchor(key)
                  }
                }}
              >
                {row.repo ? (
                  <RepoIconGlyph
                    repoIcon={appearance?.icon ?? row.repo.repoIcon}
                    className="size-[18px] text-base"
                    iconClassName="size-[18px]"
                  />
                ) : (
                  group && <GroupMark group={group} projects={row.projectGroupRepos} />
                )}
              </Tile>
            </RepoHeaderMenuScope>
          )
        })}
      </div>
    </nav>
  )
}
