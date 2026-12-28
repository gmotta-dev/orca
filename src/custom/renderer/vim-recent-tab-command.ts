import { displayedTabNavOrder } from '@/components/bots/bot-home-tab-order'
import {
  activateFloatingWorkspaceCyclableTab,
  isFloatingWorkspacePanelFocused
} from '@/components/floating-terminal/workspace/floating-workspace-terminal-actions'
import { activateCyclableTab } from '@/lib/workspace/tabs/ipc-tab-switch'
import { getPreviousRecentTab } from '@/lib/workspace/tabs/tab-type-cycle'
import { useAppStore } from '@/store/index'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../shared/workspace/identity/floating-workspace-id'

/** Skips terminals and chats: Vim mappings don't run there, so the toggle could not return. */
export function switchToRecentEditorTab(): boolean {
  const state = useAppStore.getState()
  const floating = isFloatingWorkspacePanelFocused()
  const worktreeId = floating ? FLOATING_TERMINAL_WORKTREE_ID : state.activeWorktreeId
  if (!worktreeId) {
    return false
  }
  const groupId = state.activeGroupIdByWorktree[worktreeId]
  const group = (state.groupsByWorktree[worktreeId] ?? []).find(({ id }) => id === groupId)
  if (!group) {
    return false
  }
  const editorTabs = displayedTabNavOrder(state, worktreeId).refs.filter(
    (tab) => tab.type === 'editor'
  )
  const next = getPreviousRecentTab(editorTabs, group.recentTabIds, group.activeTabId)
  if (!next) {
    return false
  }
  if (floating) {
    activateFloatingWorkspaceCyclableTab(state, next)
  } else {
    activateCyclableTab(state, next)
  }
  return true
}
