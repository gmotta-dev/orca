import React from 'react'
import {
  getCustomProjectBoxHeaderConfig,
  getSectionHeaderTitleClass
} from '@/components/sidebar/worktree-list/rows/custom-project-boxes'
import { GroupMark } from '@/components/sidebar/worktree-list/rows/custom-group-appearance'
import { getSidebarHeaderVisual } from '@/components/sidebar/worktree-list/rows/header-visuals'
import { SectionHeaderCollapseAffordance } from '@/components/sidebar/worktree-list/rows/SectionHeaderCollapseAffordance'
import { SectionMark } from '@/components/sidebar/worktree-list/rows/SectionMark'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { GroupHeaderRow } from '../../shared/sidebar-list/row-types'
import { PINNED_GROUP_KEY } from '../../shared/sidebar-list/sections/group-keys'

/** The sidebar's Custom section header without its drag and project actions. */
export function ProjectGroupTreeHeader({
  row,
  first,
  active,
  collapsed,
  onToggle
}: {
  row: GroupHeaderRow
  first: boolean
  active: boolean
  collapsed: boolean
  onToggle: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { group, enabled, style } = getCustomProjectBoxHeaderConfig(true, 'repo', row)
  const visual = getSidebarHeaderVisual(row.icon, [], t)
  const flat = Boolean(group || enabled)
  const pinned = row.key === PINNED_GROUP_KEY
  return (
    <div className={cn(!first && (flat ? 'pt-[var(--sl-project-gap,15px)]' : 'pt-1'))}>
      <button
        type="button"
        aria-expanded={!collapsed}
        data-layout-active-project={active && flat ? '' : undefined}
        data-custom-project-header={enabled ? '' : undefined}
        data-custom-group-header={group ? '' : undefined}
        className={cn(
          'group relative flex items-center gap-1.5 pr-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring',
          flat ? 'mx-1.5 h-9 w-[calc(100%-0.75rem)] rounded-full' : 'h-7 w-full'
        )}
        style={style}
        onClick={onToggle}
      >
        {group ? (
          <GroupMark group={group} projects={row.projectGroupRepos} />
        ) : (
          !pinned && <SectionMark row={row} color={undefined} visual={visual} custom={enabled} />
        )}
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          <span
            data-layout-title={flat ? '' : undefined}
            className={cn(
              'min-w-0 truncate leading-4',
              getSectionHeaderTitleClass(flat, Boolean(group), pinned)
            )}
          >
            {row.label ?? visual.label}
          </span>
          {flat && (
            <span
              data-layout-count=""
              className="shrink-0 text-xs font-normal tabular-nums text-muted-foreground"
            >
              {row.count}
            </span>
          )}
        </span>
        {row.count > 0 && (
          <SectionHeaderCollapseAffordance collapsed={collapsed} onToggle={onToggle} />
        )}
      </button>
    </div>
  )
}
