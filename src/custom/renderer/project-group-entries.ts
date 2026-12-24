import { useMemo } from 'react'
import { createProjectAggregateCountsSelector } from '@/components/sidebar/worktree-list/rows/ProjectWindowMarkerRow'
import { selectWorktreeActivityStatus } from '@/components/sidebar/workspace-card/activity/use-worktree-activity-status'
import { useAppStore } from '@/store'
import { useAllWorktrees } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import {
  getWorktreeExecutionHostId,
  type ExecutionHostId
} from '../../shared/execution-host/execution-host'
import {
  getFolderWorkspaceWorktree,
  getFolderWorkspaceWorktreeHostId
} from '../../shared/folder-workspaces/folder-workspace-worktree'
import { isRepoHiddenFromProjects } from '../../shared/project/catalog/hidden-projects'
import type { ProjectGroup } from '../../shared/project/groups/project-group-types'
import type { Repo } from '../../shared/repository/repo-types'
import {
  filterProjectGroupsForVisibleHosts,
  getVisibleSidebarHostIdSet
} from '../../shared/sidebar-list/hosts/host-filtering'
import { getProjectGroupSubtreeIds, orderProjectGroups } from '../shared/project-group-scope'
import {
  decodeProjectGroupStatuses,
  encodeProjectGroupStatuses,
  toProjectGroupStatus,
  type ProjectGroupStatusCount
} from '../shared/project-group-status'

type WorkspaceRef = { worktreeId: string; hostId: ExecutionHostId; unread: boolean }

export type ProjectGroupEntry = {
  group: ProjectGroup
  projects: readonly Repo[]
  count: number
  refs: readonly WorkspaceRef[]
  lastActivityAt: number
}

/** Groups on visible hosts with their whole subtree, the one last worked in first. */
export function useProjectGroupEntries(defaultHostId: ExecutionHostId): ProjectGroupEntry[] {
  const allGroups = useAppStore((s) => s.projectGroups)
  const repos = useAppStore((s) => s.repos)
  const folders = useAppStore(selectFolderWorkspaces)
  const worktrees = useAllWorktrees()
  const visibleHostIds = useAppStore((s) => s.visibleWorkspaceHostIds)
  const hostScope = useAppStore((s) => s.workspaceHostScope)
  return useMemo(() => {
    const groups = filterProjectGroupsForVisibleHosts(
      allGroups,
      getVisibleSidebarHostIdSet(visibleHostIds, hostScope),
      defaultHostId
    )
    const entries = orderProjectGroups(groups).map((group) => {
      const groupIds = getProjectGroupSubtreeIds(groups, group.id)
      const projects = repos.filter(
        (repo) =>
          repo.projectGroupId &&
          groupIds.has(repo.projectGroupId) &&
          !isRepoHiddenFromProjects(repo)
      )
      const repoById = new Map(projects.map((repo) => [repo.id, repo]))
      const refs: WorkspaceRef[] = []
      let lastActivityAt = 0
      for (const worktree of worktrees) {
        const repo = repoById.get(worktree.repoId)
        if (repo && !worktree.isArchived) {
          const hostId = getWorktreeExecutionHostId(worktree, repo, defaultHostId)
          refs.push({ worktreeId: worktree.id, hostId, unread: worktree.isUnread })
          lastActivityAt = Math.max(lastActivityAt, worktree.lastActivityAt)
        }
      }
      for (const folder of folders) {
        const workspace = getFolderWorkspaceWorktree(folder)
        if (groupIds.has(folder.projectGroupId) && !workspace.isArchived) {
          const hostId = getFolderWorkspaceWorktreeHostId(folder)
          refs.push({ worktreeId: workspace.id, hostId, unread: workspace.isUnread })
          lastActivityAt = Math.max(lastActivityAt, workspace.lastActivityAt)
        }
      }
      return { group, projects, count: repoById.size, refs, lastActivityAt }
    })
    // Stable, so a group and its busy child tie with the parent first.
    return entries.sort((left, right) => right.lastActivityAt - left.lastActivityAt)
  }, [allGroups, defaultHostId, folders, hostScope, repos, visibleHostIds, worktrees])
}

/** What the workspaces are doing, most urgent first; empty when all are quiet. */
export function useProjectGroupStatuses(refs: readonly WorkspaceRef[]): ProjectGroupStatusCount[] {
  const select = useMemo(
    () =>
      createProjectAggregateCountsSelector(refs, (state) =>
        encodeProjectGroupStatuses(
          refs.map((ref) =>
            toProjectGroupStatus(
              selectWorktreeActivityStatus(state, ref.worktreeId, ref.hostId),
              ref.unread
            )
          )
        )
      ),
    [refs]
  )
  const encoded = useAppStore(select)
  return useMemo(() => decodeProjectGroupStatuses(encoded), [encoded])
}
