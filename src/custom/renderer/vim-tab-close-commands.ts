import { displayedTabOrder } from '@/components/bots/bot-home-tab-order'
import { directionalCloseIds } from '@/components/tab-group/workspace-model/directional-close-ids'
import { createWorkspaceTabCloseCommands } from '@/lib/workspace/tabs/close/workspace-tab-close-commands'
import { dispatchWorkspaceTabCommand } from '@/lib/workspace/tabs/workspace-tab-commands'
import { useAppStore } from '@/store/index'
import { isEditorTabContentType } from '@/store/slices/editor/tabs/editor-tab-content-type'
import type { Tab } from '../../shared/workspace-layout/tab-groups/tab-types'

export type VimTabCloseScope = 'current' | 'others' | 'left' | 'right'

function resolveActiveEditorTab(
  state: ReturnType<typeof useAppStore.getState>,
  worktreeId: string
): Tab | null {
  const activeTab = state.getActiveTab(worktreeId)
  if (activeTab && isEditorTabContentType(activeTab.contentType)) {
    return activeTab
  }
  if (!state.activeFileId) {
    return null
  }
  return (
    (state.unifiedTabsByWorktree[worktreeId] ?? []).find(
      (tab) => isEditorTabContentType(tab.contentType) && tab.entityId === state.activeFileId
    ) ?? null
  )
}

export function closeWorkspaceEditorTabs(scope: VimTabCloseScope): void {
  const state = useAppStore.getState()
  const worktreeId = state.activeWorktreeId
  if (!worktreeId) {
    return
  }

  const activeTab = resolveActiveEditorTab(state, worktreeId)
  if (!activeTab) {
    return
  }

  if (scope === 'current') {
    dispatchWorkspaceTabCommand({
      type: 'close',
      target: { kind: 'tab', worktreeId, tabId: activeTab.id }
    })
    return
  }

  const group = (state.groupsByWorktree[worktreeId] ?? []).find(
    (candidate) => candidate.id === activeTab.groupId
  )
  if (!group) {
    return
  }

  const groupTabs = (state.unifiedTabsByWorktree[worktreeId] ?? []).filter(
    (tab) => tab.groupId === group.id
  )
  // Only close unpinned file/editor tabs so terminals and agent chats in the same group stay untouched.
  const closableEditorTabs = groupTabs.filter(
    (tab) => isEditorTabContentType(tab.contentType) && !tab.isPinned
  )

  const targetIds =
    scope === 'others'
      ? closableEditorTabs.filter((tab) => tab.id !== activeTab.id).map((tab) => tab.id)
      : directionalCloseIds(
          displayedTabOrder(group.tabOrder, groupTabs, worktreeId),
          closableEditorTabs,
          activeTab.id,
          scope
        )

  if (targetIds.length === 0) {
    return
  }

  const closeCommands = createWorkspaceTabCloseCommands({ worktreeId, groupTabs })
  for (const tabId of targetIds) {
    closeCommands.closeItem(tabId, { skipRunningProcessConfirm: true })
  }
}
