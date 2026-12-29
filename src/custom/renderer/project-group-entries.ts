import { useMemo } from 'react'
import { selectAgentRowsUnread } from '@/components/sidebar/workspace-card/activity/worktree-card-agent-ack-inputs'
import type { AppState } from '@/store/types'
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

type UnseenAgentState = Pick<AppState, 'agentStatusByPaneKey' | 'acknowledgedAgentsByPaneKey'>

/** One digit per workspace: 1 while it holds a chat turn not seen yet, the chat icons' own rule. */
function createUnseenAgentsSelector(
  refs: readonly WorkspaceRef[]
): (state: UnseenAgentState) => string {
  let statuses: UnseenAgentState['agentStatusByPaneKey'] | undefined
  let acknowledged: UnseenAgentState['acknowledgedAgentsByPaneKey'] | undefined
  let result = ''
  return (state) => {
    if (
      state.agentStatusByPaneKey !== statuses ||
      state.acknowledgedAgentsByPaneKey !== acknowledged
    ) {
      statuses = state.agentStatusByPaneKey
      acknowledged = state.acknowledgedAgentsByPaneKey
      const { projection } = state.agentStatusByPaneKey
      result = refs
        .map(({ worktreeId }) => {
          const agents = projection.keys(worktreeId).map((paneKey) => ({ paneKey }))
          return selectAgentRowsUnread(state, agents).includes(true) ? '1' : '0'
        })
        .join('')
    }
    return result
  }
}

/** What the workspaces are doing, most urgent first; empty when all are quiet. */
export function useProjectGroupStatuses(refs: readonly WorkspaceRef[]): ProjectGroupStatusCount[] {
  const selectUnseen = useMemo(() => createUnseenAgentsSelector(refs), [refs])
  const unseen = useAppStore(selectUnseen)
  const select = useMemo(
    () =>
      createProjectAggregateCountsSelector(refs, (state) =>
        encodeProjectGroupStatuses(
          refs.map((ref, index) =>
            toProjectGroupStatus(
              selectWorktreeActivityStatus(state, ref.worktreeId, ref.hostId),
              ref.unread || unseen[index] === '1'
            )
          )
        )
      ),
    [refs, unseen]
  )
  const encoded = useAppStore(select)
  return useMemo(() => decodeProjectGroupStatuses(encoded), [encoded])
}
