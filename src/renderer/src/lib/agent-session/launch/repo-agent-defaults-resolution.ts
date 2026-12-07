import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { getRepoExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import {
  applyRepoAgentDefaults,
  resolveRepoDefaultAgent
} from '../../../../../shared/agent-launch/choices/repo-agent-defaults'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { useAppStateValue } from '@/store/retained-views/app-state-view'
import { useAppStore } from '@/store/index'
import type { AppState } from '@/store/types'

export function findRepoForAgentLaunchContext(
  state: Pick<AppState, 'repos' | 'folderWorkspaces' | 'getKnownWorktreeById'>,
  context: {
    worktreeId?: string | null
    repoId?: string | null
    executionHostId?: string | null
  }
): Repo | undefined {
  const repoId =
    context.repoId ??
    (context.worktreeId ? state.getKnownWorktreeById?.(context.worktreeId)?.repoId : undefined)
  if (repoId) {
    if (context.executionHostId) {
      const byHost = state.repos.find(
        (repo) => repo.id === repoId && getRepoExecutionHostId(repo) === context.executionHostId
      )
      if (byHost) {
        return byHost
      }
    }
    return state.repos.find((repo) => repo.id === repoId)
  }
  if (!context.worktreeId) {
    return undefined
  }
  const folder = state.folderWorkspaces?.find((entry) => entry.id === context.worktreeId)
  if (!folder) {
    return undefined
  }
  const folderHostId = context.executionHostId ?? folder.executionHostId ?? null
  if (folderHostId) {
    const byHost = state.repos.find(
      (repo) => repo.path === folder.folderPath && getRepoExecutionHostId(repo) === folderHostId
    )
    if (byHost) {
      return byHost
    }
  }
  return state.repos.find((repo) => repo.path === folder.folderPath)
}

export function useRepoAgentMenuSettings<
  T extends Partial<Pick<GlobalSettings, 'defaultTuiAgent' | 'agentLaunchChoices'>>
>(
  hostSettings: T | null | undefined,
  desktopSettings: GlobalSettings | null | undefined,
  context: { worktreeId?: string | null; repoId?: string | null; executionHostId?: string | null }
): T | null {
  const repoAgentDefaults = useAppStateValue(
    (s) => findRepoForAgentLaunchContext(s, context)?.agentDefaults
  )
  useAppStateValue(
    useShallow((state) => [
      state.settings?.defaultTuiAgent,
      state.settings?.disabledTuiAgents,
      state.settings?.agentDefaultSurface,
      state.settings?.nativeChatProviders,
      state.settings?.agentDefaultArgs,
      state.settings?.agentPermissionDefault,
      state.settings?.agentPermissionOverrides,
      state.settings?.nativeChatSessionOptions,
      hostSettings?.agentLaunchChoices === desktopSettings?.agentLaunchChoices
        ? state.settings?.agentLaunchChoices
        : undefined,
      state.settings?.nativeChatPermissionMode
    ])
  )
  return useMemo(
    () =>
      applyRepoAgentDefaults(
        hostSettings,
        repoAgentDefaults ? { agentDefaults: repoAgentDefaults } : undefined
      ),
    [hostSettings, repoAgentDefaults]
  )
}

export function useEffectiveDefaultTuiAgent(
  repoId?: string | null,
  executionHostId?: string | null
): GlobalSettings['defaultTuiAgent'] {
  const globalDefault = useAppStore((state) => state.settings?.defaultTuiAgent ?? null)
  const repoAgentDefaults = useAppStore(
    (state) => findRepoForAgentLaunchContext(state, { repoId, executionHostId })?.agentDefaults
  )
  return (
    resolveRepoDefaultAgent(
      globalDefault,
      repoAgentDefaults ? { agentDefaults: repoAgentDefaults } : undefined
    ) ?? null
  )
}
