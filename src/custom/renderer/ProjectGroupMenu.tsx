import React, { useState } from 'react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { appStoreActions } from '@/store/actions'
import type { ProjectGroupDialogs } from '@/components/sidebar/worktree-list/rows/use-project-group-dialogs'
import { DropdownMenu, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { getRepoExecutionHostId } from '../../shared/execution-host/execution-host'
import type { ProjectGroup } from '../../shared/project/groups/project-group-types'

const LazyMenuContent = lazyWithRetry(
  () =>
    import('@/components/sidebar/worktree-list/rows/ProjectGroupHeaderMenuContent').then((m) => ({
      default: m.ProjectGroupHeaderMenuContent
    })),
  { reloadKey: 'project-group-header-menu-content' }
)

export type ProjectGroupMenuActions = Pick<
  ProjectGroupDialogs,
  'handleRefreshProjectGroup' | 'handleRenameProjectGroup' | 'handleDeleteProjectGroup'
>

/** Right-click on the child opens the group's menu. */
export function ProjectGroupMenu({
  group,
  actions,
  onOpenChange,
  children
}: {
  group: ProjectGroup
  actions: ProjectGroupMenuActions
  onOpenChange: (open: boolean) => void
  children: React.ReactNode
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const change = (next: boolean): void => {
    setOpen(next)
    onOpenChange(next)
  }
  return (
    <div
      className="relative"
      onContextMenu={(event) => {
        event.preventDefault()
        event.stopPropagation()
        change(true)
      }}
    >
      {children}
      <DropdownMenu modal={false} open={open} onOpenChange={change}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-hidden
            tabIndex={-1}
            className="pointer-events-none absolute inset-0 opacity-0"
          />
        </DropdownMenuTrigger>
        {open && (
          <React.Suspense fallback={null}>
            <LazyMenuContent
              customAppearance
              groupId={group.id}
              hostId={getRepoExecutionHostId(group)}
              label={group.name}
              projectGroup={group}
              onCreateWorkspace={
                group.parentPath
                  ? (target) =>
                      appStoreActions.openModal('new-workspace-composer', {
                        initialProjectGroupId: target.id,
                        telemetrySource: 'sidebar'
                      })
                  : undefined
              }
              onRefreshProjectGroup={(target) => void actions.handleRefreshProjectGroup(target)}
              onRename={actions.handleRenameProjectGroup}
              onDelete={actions.handleDeleteProjectGroup}
            />
          </React.Suspense>
        )}
      </DropdownMenu>
    </div>
  )
}
