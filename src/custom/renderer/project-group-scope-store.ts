import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { create } from 'zustand'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { selectDrawsWorktreeCardCustom } from '@/store/appearance/worktree-card-style'
import { useCurrentWindowProjectScope } from '@/lib/workspace/ownership/window-ownership-client'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import {
  findFolderWorkspaceByKey,
  getKnownSidebarWorktreeById
} from '@/components/sidebar/worktree-list/navigation/folder-reveal'
import { hasRenderedSidebarRowKey } from '@/components/sidebar/worktree-list/listing/rendered-row-keys'
import { readSidebarWorkspaceOwner } from '@/components/sidebar/sidebar-reveal-target-state'
import type { SidebarWorktreeFilters } from '@/components/sidebar/worktree-list/listing/use-filters'
import type { ExecutionHostId } from '../../shared/execution-host/execution-host'
import type { ProjectGroup } from '../../shared/project/groups/project-group-types'
import type { VirtualizedScrollAnchor } from '@/lib/list-interaction/virtualized-scrolling/useVirtualizedScrollAnchor'
import type { HostSectionRow } from '../../shared/sidebar-list/hosts/host-section-rows'
import type { Worktree } from '../../shared/worktree/types'
import { getProjectGroupSubtreeIds, narrowToProjectGroup } from '../shared/project-group-scope'

const STORAGE_KEY = 'orca.custom.project-group-scope.v1'
const GROUP_ROW_PREFIX = 'project-group:'

function readStoredGroupId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

export const useProjectGroupScopeStore = create<{ activeGroupId: string | null }>(() => ({
  activeGroupId: readStoredGroupId()
}))

export function setActiveProjectGroup(activeGroupId: string | null): void {
  useProjectGroupScopeStore.setState({ activeGroupId })
  try {
    if (activeGroupId) {
      window.localStorage.setItem(STORAGE_KEY, activeGroupId)
    } else {
      window.localStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // Storage can be unavailable; the choice then lasts for this window.
  }
}

/** Custom style replaces project group headers with the group rail. */
export function selectProjectGroupRailShown(state: AppState): boolean {
  return selectDrawsWorktreeCardCustom(state) && (state.projectGroups?.length ?? 0) > 0
}

export function useProjectGroupRailShown(): boolean {
  const scoped = useCurrentWindowProjectScope() !== undefined
  return useAppStore(selectProjectGroupRailShown) && !scoped
}

/** The state the list renders from, for shortcut targets computed while it is unmounted. */
export function withProjectGroupScope(state: AppState): AppState {
  return selectProjectGroupRailShown(state)
    ? {
        ...state,
        ...narrowToProjectGroup(
          state,
          state.repos,
          useProjectGroupScopeStore.getState().activeGroupId
        )
      }
    : state
}

export function useProjectGroupScope(args: {
  filterState: SidebarWorktreeFilters['filterState']
  projectGroups: readonly ProjectGroup[]
}) {
  const { filterState, projectGroups } = args
  const repos = useAppStore((s) => s.repos)
  const shown = useProjectGroupRailShown()
  const storedGroupId = useProjectGroupScopeStore((s) => s.activeGroupId)
  const activeGroup = shown
    ? (projectGroups.findLast((group) => group.id === storedGroupId) ?? null)
    : null
  const activeGroupId = activeGroup?.id ?? null
  return useMemo(() => {
    if (!activeGroupId) {
      return { shown, activeGroup, activeGroupId, filterState, projectGroups }
    }
    const narrowed = narrowToProjectGroup(
      { filterRepoIds: filterState.filterRepoIds, projectGroups },
      repos,
      activeGroupId
    )
    return {
      shown,
      activeGroup,
      activeGroupId,
      filterState: { ...filterState, filterRepoIds: narrowed.filterRepoIds },
      projectGroups: narrowed.projectGroups
    }
  }, [activeGroup, activeGroupId, filterState, projectGroups, repos, shown])
}

/** Moves the rail to a workspace's group when the active one does not list it. */
function followWorkspace(
  workspaceId: string,
  hostId: ExecutionHostId | null | undefined,
  worktreeMap: ReadonlyMap<string, Worktree>,
  worktrees: readonly Worktree[]
): void {
  const state = useAppStore.getState()
  const { activeGroupId } = useProjectGroupScopeStore.getState()
  if (!activeGroupId || !state.projectGroups.some((group) => group.id === activeGroupId)) {
    return
  }
  const folders = selectFolderWorkspaces(state)
  const folder = findFolderWorkspaceByKey(workspaceId, folders, hostId)
  const worktree = getKnownSidebarWorktreeById(workspaceId, worktreeMap, folders, worktrees, hostId)
  if (!worktree || readSidebarWorkspaceOwner(workspaceId, hostId).section !== 'projects') {
    return
  }
  const groupId = folder
    ? folder.projectGroupId
    : state.repos.find((repo) => repo.id === worktree.repoId)?.projectGroupId
  if (!groupId || !getProjectGroupSubtreeIds(state.projectGroups, activeGroupId).has(groupId)) {
    setActiveProjectGroup(groupId ?? null)
  }
}

/** Opening or revealing something outside the active group moves the rail to it. */
export function useFollowProjectGroupScope(
  shown: boolean,
  args: {
    currentSidebarWorktreeId: string | null
    currentSidebarExecutionHostId: ExecutionHostId | null
    worktreeMap: ReadonlyMap<string, Worktree>
    worktrees: readonly Worktree[]
    sectionRows: readonly HostSectionRow[]
  }
): void {
  const {
    currentSidebarWorktreeId: currentWorkspaceId,
    currentSidebarExecutionHostId: currentHostId
  } = args
  const pendingWorktree = useAppStore((s) => s.pendingRevealWorktree)
  const pendingRow = useAppStore((s) => s.pendingRevealSidebarRow)
  const latest = useRef(args)
  useLayoutEffect(() => {
    latest.current = args
  })

  // The group restored at startup wins over the restored workspace; only a later switch moves it.
  const seenWorkspace = useRef(currentWorkspaceId)
  useEffect(() => {
    const previous = seenWorkspace.current
    seenWorkspace.current = currentWorkspaceId
    if (shown && previous && currentWorkspaceId && previous !== currentWorkspaceId) {
      const { worktreeMap, worktrees } = latest.current
      followWorkspace(currentWorkspaceId, currentHostId, worktreeMap, worktrees)
    }
  }, [currentWorkspaceId, currentHostId, shown])

  useEffect(() => {
    if (shown && pendingWorktree) {
      const { worktreeMap, worktrees } = latest.current
      const { worktreeId, executionHostId } = pendingWorktree
      followWorkspace(worktreeId, executionHostId, worktreeMap, worktrees)
    }
  }, [pendingWorktree, shown])

  useEffect(() => {
    if (!shown || !pendingRow) {
      return
    }
    if (pendingRow.rowKey.startsWith(GROUP_ROW_PREFIX)) {
      // A group has no row to scroll to; selecting it is the reveal.
      setActiveProjectGroup(pendingRow.rowKey.slice(GROUP_ROW_PREFIX.length))
      useAppStore.getState().clearPendingRevealSidebarRow(pendingRow)
    } else if (!hasRenderedSidebarRowKey(latest.current.sectionRows, pendingRow.rowKey)) {
      setActiveProjectGroup(null)
    }
  }, [pendingRow, shown])
}

/** Picking a group starts its list at the top. */
export function useSelectProjectGroup(
  scrollOffsetRef: RefObject<number>,
  scrollAnchorRef: RefObject<VirtualizedScrollAnchor>
): (groupId: string | null) => void {
  return useCallback(
    (groupId) => {
      scrollOffsetRef.current = 0
      scrollAnchorRef.current = null
      setActiveProjectGroup(groupId)
    },
    [scrollAnchorRef, scrollOffsetRef]
  )
}
