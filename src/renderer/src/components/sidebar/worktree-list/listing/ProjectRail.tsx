import React, { useMemo, useState } from 'react'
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

function keyOf(row: GroupHeaderRow): string {
  return row.collapseKey ?? row.key
}

function projectSections(rows: HostSectionRow[], selected: string | null) {
  const roots = new Map<string, GroupHeaderRow>()
  const unread = new Set<string>()
  const filtered: HostSectionRow[] = []
  let host: HostSectionRow | undefined
  let root: string | null = null
  let activeRoot: string | null = null
  let depth: number | null = null
  let single = false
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
      if (selected === key) {
        depth = level
        activeRoot = root
        single = !!row.repo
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
    activeRoot,
    single,
    rows: filtered.length ? filtered : rows
  }
}

export function useProjectRail(rows: HostSectionRow[], enabled: boolean, reveal: boolean) {
  const custom = useAppStore(selectDrawsWorktreeCardCustom)
  const [selected, select] = useState<string | null>(null)
  const visible = enabled && custom
  const section = useMemo(
    () => (visible ? projectSections(rows, reveal ? null : selected) : null),
    [visible, rows, selected, reveal]
  )
  React.useEffect(() => {
    if (selected && !section?.activeRoot) {
      select(null)
    }
  }, [section, selected])
  return section && section.roots.length ? { ...section, select } : null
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
      <Tile label={all} active={!rail.activeRoot} onClick={() => rail.select(null)}>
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
                active={rail.activeRoot === key}
                color={appearance?.color ?? normalizeRepoBadgeColor(group?.color) ?? undefined}
                unread={rail.unread.has(key)}
                onClick={() => {
                  rail.select(key)
                  if (header.collapsedGroups.has(key)) {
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
