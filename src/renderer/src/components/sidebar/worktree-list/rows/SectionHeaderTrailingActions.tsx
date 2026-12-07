import React from 'react'
import {
  isSingleHostProjectHeader,
  type GroupHeaderRow
} from '../../../../../../shared/sidebar-list/row-types'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { FolderWorkspacePathStatus } from '../../../../../../shared/folder-workspaces/folder-workspace-path-status'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import { ProjectHeaderActions } from './ProjectHeaderActions'
import { isFolderWorkspaceCreateDisabled } from './FolderPathStatusIndicator'
import {
  ProjectGroupCreateWorkspaceButton,
  ProjectGroupHeaderMenu
} from './project-group-header-actions'
import {
  RepoHeaderCreateWorkspaceButton,
  RepoHeaderProjectActionsMenu
} from './repo-header-project-actions'
import type { SectionHeaderRowContext } from './section-header-row-context'

export function SectionHeaderTrailingActions(props: {
  ctx: SectionHeaderRowContext
  row: GroupHeaderRow
  label: string
  collapseAffordance: React.ReactNode
  isProjectGroupHeader: boolean
  projectGroupIdForHeader: string | undefined
  projectGroupHostIdForHeader: ExecutionHostId | undefined
  folderBackedProjectGroup: ProjectGroup | null
  projectGroupPathStatus: FolderWorkspacePathStatus | null
}): React.JSX.Element {
  const {
    ctx,
    row,
    label,
    collapseAffordance,
    isProjectGroupHeader,
    projectGroupIdForHeader,
    projectGroupHostIdForHeader,
    folderBackedProjectGroup,
    projectGroupPathStatus
  } = props
  return (
    <ProjectHeaderActions>
      {collapseAffordance}

      {isProjectGroupHeader && !row.repo && projectGroupIdForHeader ? (
        <ProjectGroupHeaderMenu
          groupId={projectGroupIdForHeader}
          hostId={projectGroupHostIdForHeader}
          label={label}
          projectGroup={folderBackedProjectGroup}
          onRefreshProjectGroup={ctx.onRefreshProjectGroup}
          onRename={ctx.onRenameProjectGroup}
          onDelete={ctx.onDeleteProjectGroup}
        />
      ) : null}

      {folderBackedProjectGroup ? (
        <ProjectGroupCreateWorkspaceButton
          projectGroup={folderBackedProjectGroup}
          label={label}
          pathStatus={projectGroupPathStatus}
          disabled={isFolderWorkspaceCreateDisabled(projectGroupPathStatus)}
          onCreate={ctx.onCreateFolderWorkspace}
        />
      ) : null}

      {row.repo && ctx.groupBy === 'repo' ? (
        <RepoHeaderProjectActionsMenu
          repo={row.repo}
          hostRepos={row.hostRepos}
          label={label}
          projectGroups={ctx.projectGroups}
          actions={ctx.projectActions}
        />
      ) : null}

      {row.repo && ctx.groupBy === 'repo' ? (
        <RepoHeaderCreateWorkspaceButton
          key={`${row.repo.executionHostId ?? 'local'}:${row.repo.connectionId ?? ''}`}
          repo={row.repo}
          label={label}
          pinHost={isSingleHostProjectHeader(row)}
          onCreateForRepo={ctx.projectActions.onCreateForRepo}
        />
      ) : null}
    </ProjectHeaderActions>
  )
}
