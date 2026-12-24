import React from 'react'
import { LayoutGrid } from 'lucide-react'
import { GroupMark } from '@/components/sidebar/worktree-list/rows/custom-group-appearance'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { normalizeRepoBadgeColor } from '../../shared/repository/appearance/repo-badge-color'
import { useProjectGroupStatuses, type ProjectGroupEntry } from './project-group-entries'
import { ProjectGroupMenu, type ProjectGroupMenuActions } from './ProjectGroupMenu'
import { ProjectGroupStatusMark, projectGroupStatusLabel } from './ProjectGroupStatusMark'

const projectGroupColor = ({ group, projects }: ProjectGroupEntry): string =>
  normalizeRepoBadgeColor(group.color) ??
  normalizeRepoBadgeColor(projects[0]?.badgeColor) ??
  'var(--muted-foreground)'

const ROW_CLASS =
  'flex w-full min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring'

/** The rail as a list: every group with its name and what its workspaces are doing. */
export function ProjectGroupPanel({
  entries,
  activeGroupId,
  onSelect,
  onMenuOpenChange,
  actions
}: {
  entries: readonly ProjectGroupEntry[]
  activeGroupId: string | null
  onSelect: (groupId: string | null) => void
  onMenuOpenChange: (open: boolean) => void
  actions: ProjectGroupMenuActions
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      <button
        type="button"
        aria-pressed={activeGroupId === null}
        className={cn(ROW_CLASS, activeGroupId === null && 'bg-accent')}
        onClick={() => onSelect(null)}
      >
        <span className="flex size-7 shrink-0 items-center justify-center text-muted-foreground">
          <LayoutGrid className="size-4" />
        </span>
        <span className="truncate text-[13px] font-medium">
          {t('projectGroupRail.all', 'All projects')}
        </span>
      </button>
      {entries.map((entry) => (
        <ProjectGroupMenu
          key={entry.group.id}
          group={entry.group}
          actions={actions}
          onOpenChange={onMenuOpenChange}
        >
          <PanelRow
            entry={entry}
            active={entry.group.id === activeGroupId}
            onClick={() => onSelect(entry.group.id === activeGroupId ? null : entry.group.id)}
          />
        </ProjectGroupMenu>
      ))}
    </>
  )
}

/** A group's mark, name, project count and what its workspaces are doing. */
function GroupSummary({
  entry: { group, projects, count, refs },
  solid
}: {
  entry: ProjectGroupEntry
  solid: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const statuses = useProjectGroupStatuses(refs)
  return (
    <>
      <GroupMark group={group} projects={projects} solid={solid} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium leading-4">{group.name}</span>
        <span className="block truncate text-[11px] leading-4 text-muted-foreground">
          {t('customGroup.projects', '{{count}} projects', {
            count,
            defaultValue_one: '{{count}} project'
          })}
        </span>
      </span>
      {statuses.length > 0 && (
        <span className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
          {statuses.map(({ status, count: workspaces }) => (
            <span
              key={status}
              title={projectGroupStatusLabel(status, t)}
              className="flex items-center gap-1"
            >
              <ProjectGroupStatusMark status={status} />
              <span className="sr-only">{projectGroupStatusLabel(status, t)}</span>
              {workspaces}
            </span>
          ))}
        </span>
      )}
    </>
  )
}

/** Names the group a hover menu shows, washed in the group's color. */
export function ProjectGroupTitle({ entry }: { entry: ProjectGroupEntry }): React.JSX.Element {
  const tint = projectGroupColor(entry)
  return (
    <div
      className="flex shrink-0 items-center gap-2.5 border-b border-border px-3 py-2.5"
      style={{
        background: `linear-gradient(to right, color-mix(in srgb, ${tint} 16%, transparent), color-mix(in srgb, ${tint} 4%, transparent))`
      }}
    >
      <GroupSummary entry={entry} solid />
    </div>
  )
}

function PanelRow({
  entry,
  active,
  onClick
}: {
  entry: ProjectGroupEntry
  active: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={active}
      data-project-group-row={entry.group.id}
      className={cn(ROW_CLASS, active && 'bg-accent')}
      onClick={onClick}
    >
      <GroupSummary entry={entry} solid={active} />
    </button>
  )
}
