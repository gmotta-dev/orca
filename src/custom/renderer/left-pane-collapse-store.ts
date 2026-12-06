import { create } from 'zustand'
import { SYNC_FIT_PANES_EVENT } from '@/constants/terminal'
import { useAppStore } from '@/store/index'
import {
  toVisibleTabType,
  type TabGroupLayoutNode
} from '../../shared/workspace-layout/tab-groups/tab-types'
import { focusActiveMonacoEditor } from './sidebar-focus-navigation'

export type LeftPaneCollapseTarget = {
  /** Split node path in `TabGroupSplitNodeTree` (`""` for root, `"first"`, `"first.first"`, ...). */
  splitNodePath: string
  hiddenGroupIds: readonly string[]
  firstRemainingGroupId: string
}

function collectLeafGroupIds(node: TabGroupLayoutNode, out: string[] = []): string[] {
  if (node.type === 'leaf') {
    out.push(node.groupId)
    return out
  }
  collectLeafGroupIds(node.first, out)
  collectLeafGroupIds(node.second, out)
  return out
}

function getFirstLeafGroupId(node: TabGroupLayoutNode): string {
  let current = node
  while (current.type === 'split') {
    current = current.first
  }
  return current.groupId
}

/**
 * Finds the leftmost horizontal split in the layout tree so collapsing its `.first` branch
 * hides only the leftmost column (e.g. AI chat + terminal) while preserving all right-side panes
 * (single editor, stacked splits, or additional columns).
 */
export function resolveLeftPaneCollapseTarget(
  layout: TabGroupLayoutNode | undefined
): LeftPaneCollapseTarget | null {
  if (!layout || layout.type !== 'split' || layout.direction !== 'horizontal') {
    return null
  }

  let current = layout
  let path = ''
  while (current.first.type === 'split' && current.first.direction === 'horizontal') {
    current = current.first
    path = path.length > 0 ? `${path}.first` : 'first'
  }

  return {
    splitNodePath: path,
    hiddenGroupIds: collectLeafGroupIds(current.first),
    firstRemainingGroupId: getFirstLeafGroupId(current.second)
  }
}

type LeftPaneCollapseStoreState = {
  collapsedByWorktree: Record<string, true>
  setCollapsed: (worktreeId: string, collapsed: boolean) => void
  clearCollapsed: (worktreeId: string) => void
}

export const useLeftPaneCollapseStore = create<LeftPaneCollapseStoreState>((set) => ({
  collapsedByWorktree: {},
  setCollapsed: (worktreeId, collapsed) =>
    set((state) => {
      const already = Boolean(state.collapsedByWorktree[worktreeId])
      if (already === collapsed) {
        return state
      }
      if (collapsed) {
        return {
          collapsedByWorktree: {
            ...state.collapsedByWorktree,
            [worktreeId]: true
          }
        }
      }
      const next = { ...state.collapsedByWorktree }
      delete next[worktreeId]
      return { collapsedByWorktree: next }
    }),
  clearCollapsed: (worktreeId) =>
    set((state) => {
      if (!state.collapsedByWorktree[worktreeId]) {
        return state
      }
      const next = { ...state.collapsedByWorktree }
      delete next[worktreeId]
      return { collapsedByWorktree: next }
    })
}))

function scheduleTerminalPaneRefit(): void {
  const dispatch = (): void => {
    window.dispatchEvent(new Event(SYNC_FIT_PANES_EVENT))
  }
  window.requestAnimationFrame(dispatch)
  window.setTimeout(dispatch, 60)
}

export function setLeftPaneCollapsed(worktreeId: string, collapsed: boolean): boolean {
  const appState = useAppStore.getState()
  const layout = appState.layoutByWorktree[worktreeId]
  const target = resolveLeftPaneCollapseTarget(layout)

  if (!target) {
    useLeftPaneCollapseStore.getState().clearCollapsed(worktreeId)
    return false
  }

  useLeftPaneCollapseStore.getState().setCollapsed(worktreeId, collapsed)

  if (collapsed) {
    const activeGroupId = appState.activeGroupIdByWorktree?.[worktreeId]
    if (activeGroupId && target.hiddenGroupIds.includes(activeGroupId)) {
      appState.focusGroup(worktreeId, target.firstRemainingGroupId)
      const nextGroup = (appState.groupsByWorktree[worktreeId] ?? []).find(
        (group) => group.id === target.firstRemainingGroupId
      )
      const nextActiveTab = nextGroup?.activeTabId
        ? (appState.unifiedTabsByWorktree[worktreeId] ?? []).find(
            (tab) => tab.id === nextGroup.activeTabId
          )
        : undefined
      if (nextActiveTab && toVisibleTabType(nextActiveTab.contentType) === 'editor') {
        window.requestAnimationFrame(() => {
          focusActiveMonacoEditor()
        })
      }
    }
  }

  scheduleTerminalPaneRefit()
  return true
}

export function toggleLeftPaneCollapse(worktreeId?: string | null): boolean {
  const appState = useAppStore.getState()
  const candidates = [worktreeId, appState.activeWorktreeId, appState.activeWorkspaceKey]
  const resolvedWorktreeId = candidates.find((id): id is string =>
    Boolean(id && appState.layoutByWorktree[id])
  )
  if (!resolvedWorktreeId) {
    return false
  }

  const isCollapsed = Boolean(
    useLeftPaneCollapseStore.getState().collapsedByWorktree[resolvedWorktreeId]
  )
  return setLeftPaneCollapsed(resolvedWorktreeId, !isCollapsed)
}

/**
 * Returns true if `groupId` currently belongs to a collapsed left pane.
 * Fast-paths to `false` with zero layout traversal when no workspace has a collapsed pane.
 */
export function useIsTabGroupHidden(groupId: string | undefined): boolean {
  const collapsedByWorktree = useLeftPaneCollapseStore((state) => state.collapsedByWorktree)
  return useAppStore((state) => {
    if (!groupId) {
      return false
    }
    const worktreeIds = Object.keys(collapsedByWorktree)
    if (worktreeIds.length === 0) {
      return false
    }
    for (const worktreeId of worktreeIds) {
      const target = resolveLeftPaneCollapseTarget(state.layoutByWorktree[worktreeId])
      if (target && target.hiddenGroupIds.includes(groupId)) {
        return true
      }
    }
    return false
  })
}
