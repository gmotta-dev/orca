import { useGitCommitActionsSupport } from '@/runtime/source-control/git/git-commit-actions-capability'
import { shouldRenderCommitArea } from '@/components/right-sidebar/source-control/commit/component-gates'
import type { SourceControlPanelReadyProps } from '@/components/right-sidebar/source-control/panel/panel-props'

/** Whether the commit box or PR form is on screen; the header reads it to avoid a second Create PR. */
export function useCommitSurfaceShown({
  activeRepoTarget,
  changeScope,
  conflictOperation,
  unresolvedConflicts
}: Pick<
  SourceControlPanelReadyProps['model'],
  'activeRepoTarget' | 'changeScope' | 'conflictOperation' | 'unresolvedConflicts'
>): boolean {
  const recovery = useGitCommitActionsSupport(
    conflictOperation === 'revert' ? activeRepoTarget : null
  )
  return (
    changeScope.kind !== 'commit' &&
    shouldRenderCommitArea(unresolvedConflicts.length, conflictOperation, recovery.supported)
  )
}
