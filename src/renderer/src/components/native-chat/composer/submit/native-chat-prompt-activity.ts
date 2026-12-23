import { hostWorktreeTarget } from '../../../../../../shared/worktree/host-qualified-identity'
import { selectWorkspaceByHostTarget } from '@/store/workspaces/selection/workspace-host-target'
import { workspaceTabById } from '@/lib/agent-session/tab-identity/structured-chat-tab-index'
import { NATIVE_CHAT_PROMPT_SENT } from '@/lib/native-chat-prompt-event'
import { useAppStore } from '@/store'
import { tryRuntimeTargetForWorktreeOwner } from '@/store/slices/worktrees/listing/worktree-owner-target'
import { findNativeChatTabOwnerWorktreeId } from '../../pane/ownership/native-chat-tab-owner'

export function noteNativeChatPrompt(tabId: string): void {
  window.dispatchEvent(new Event(NATIVE_CHAT_PROMPT_SENT))
  const state = useAppStore.getState()
  const id = findNativeChatTabOwnerWorktreeId(state, tabId)
  if (!id) {
    return
  }
  const tab = workspaceTabById(state.unifiedTabsByWorktree[id], tabId)
  const hostId =
    tab?.executionHostId ??
    (state.activeWorktreeId === id ? state.activeWorkspaceExecutionHostId : undefined) ??
    undefined
  if (!tryRuntimeTargetForWorktreeOwner(state, id, hostId)) {
    return
  }
  const executionHostId = hostId ?? state.getKnownWorktreeById(id)?.hostId ?? 'local'
  if (!selectWorkspaceByHostTarget(state, hostWorktreeTarget({ id, hostId: executionHostId }))) {
    return
  }

  // The optimistic metadata write updates both the project and its workspace before persistence.
  void state.updateWorktreeMeta(id, { lastActivityAt: Date.now() }, { executionHostId })
  const current = useAppStore.getState()
  if (current.sortBy === 'recent' && current.sortEpoch !== state.sortEpoch) {
    useAppStore.setState({ settledSortEpoch: current.sortEpoch })
  }
}
