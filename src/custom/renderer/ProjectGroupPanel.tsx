import React from 'react'
import { LayoutGrid } from 'lucide-react'
import { GroupMark } from '@/components/sidebar/worktree-list/rows/custom-group-appearance'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useProjectGroupStatuses, type ProjectGroupEntry } from './project-group-entries'
import { ProjectGroupMenu, type ProjectGroupMenuActions } from './ProjectGroupMenu'
import { ProjectGroupStatusMark, projectGroupStatusLabel } from './ProjectGroupStatusMark'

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

function PanelRow({
  entry: { group, projects, count, refs },
  active,
  onClick
}: {
  entry: ProjectGroupEntry
  active: boolean
  onClick: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const statuses = useProjectGroupStatuses(refs)
  return (
    <button
      type="button"
      aria-pressed={active}
      data-project-group-row={group.id}
      className={cn(ROW_CLASS, active && 'bg-accent')}
      onClick={onClick}
    >
      <GroupMark group={group} projects={projects} solid={active} />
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
    </button>
  )
}
