import { useAppStore } from '@/store'
import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import { markSidebarWorktreeActiveImmediately } from '../rows/option-dom'

export const handleImmediateWorktreeActivate = (worktreeId: string, rowKey?: string): void => {
  // Update the active row directly on pointer input to avoid virtualized rerender latency; store state reconciles afterward.
  markSidebarWorktreeActiveImmediately(worktreeId, rowKey)
}

export const handleOpenRepoSettings = (projectId: string, sectionId?: string): void => {
  const state = useAppStore.getState()
  state.openSettingsTarget({ pane: 'repo', repoId: projectId, ...(sectionId ? { sectionId } : {}) })
  state.openSettingsPage()
}

export const handleOpenWorktreeVisibility = (repo: Repo): void => {
  useAppStore.getState().openModal('worktree-visibility', {
    repoId: repo.id,
    hostId: getRepoExecutionHostId(repo)
  })
}

export const handleRemoveProject = (repo: Repo): void => {
  useAppStore.getState().openModal('confirm-remove-folder', {
    repoId: repo.id,
    displayName: repo.displayName,
    hostId: getRepoExecutionHostId(repo)
  })
}

export const handleCreateFolderWorkspace = (projectGroup: ProjectGroup): void => {
  if (projectGroup.parentPath) {
    useAppStore.getState().openModal('new-workspace-composer', {
      initialProjectGroupId: projectGroup.id,
      telemetrySource: 'sidebar'
    })
  }
}
