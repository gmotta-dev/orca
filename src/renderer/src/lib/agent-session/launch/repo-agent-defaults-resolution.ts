import { useMemo } from 'react'
import { useShallow } from '@/store/shallow'
import { getRepoExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { applyRepoAgentDefaults } from '../../../../../shared/agent-launch/choices/repo-agent-defaults'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { useWorktreeById } from '@/store/workspaces/selection/use-selected-worktree'
import type { AppState } from '@/store/types'

export function findRepoForAgentLaunchContext(
  state: Pick<AppState, 'repos'> &
    Partial<Pick<AppState, 'folderWorkspaces' | 'getKnownWorktreeById'>>,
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

/** The project's own agent defaults for a workspace or repo, following only the maps it reads. */
export function useRepoAgentDefaults(context: {
  worktreeId?: string | null
  repoId?: string | null
  executionHostId?: string | null
}): Repo['agentDefaults'] {
  const worktree = useWorktreeById(context.repoId ? null : (context.worktreeId ?? null))
  const repoId = context.repoId ?? worktree?.repoId
  return useAppStoreFields(
    ['repos', 'folderWorkspaces'],
    (state) => findRepoForAgentLaunchContext(state, { ...context, repoId })?.agentDefaults
  )
}

export function useRepoAgentMenuSettings<
  T extends Partial<Pick<GlobalSettings, 'defaultTuiAgent' | 'agentLaunchChoices'>>
>(
  hostSettings: T | null | undefined,
  desktopSettings: GlobalSettings | null | undefined,
  context: { worktreeId?: string | null; repoId?: string | null; executionHostId?: string | null }
): T | null {
  const repoAgentDefaults = useRepoAgentDefaults(context)
  useAppStoreKey(
    'settings',
    useShallow((settings) => [
      settings?.defaultTuiAgent,
      settings?.disabledTuiAgents,
      settings?.agentDefaultSurface,
      settings?.nativeChatProviders,
      settings?.agentDefaultArgs,
      settings?.agentPermissionDefault,
      settings?.agentPermissionOverrides,
      settings?.nativeChatSessionOptions,
      hostSettings?.agentLaunchChoices === desktopSettings?.agentLaunchChoices
        ? settings?.agentLaunchChoices
        : undefined,
      settings?.nativeChatPermissionMode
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

/** The project's own default agent, or undefined when it follows the host's. */
export function useRepoDefaultTuiAgent(
  repoId?: string | null,
  executionHostId?: string | null
): GlobalSettings['defaultTuiAgent'] | undefined {
  return useAppStoreKey(
    'repos',
    (repos) =>
      findRepoForAgentLaunchContext({ repos }, { repoId, executionHostId })?.agentDefaults
        ?.defaultAgent
  )
}
