import { useCallback, useState } from 'react'
import type { ChecksPanelActiveContentModel } from '@/components/right-sidebar/checks-panel/presentation/active-content-props'
import { useGitHistoryCommitActions } from '@/components/right-sidebar/source-control/sync/use-git-history-commit-actions'
import { appStoreActions } from '@/store/actions'
import { getRepoExecutionHostId } from '../../shared/execution-host/execution-host'
import type { GitBranchChangeEntry } from '../../shared/git/diff/git-diff-compare-types'
import { detectLanguage } from '../../shared/editor-language/editor-language-detect'
import { usePrChanges, type PrChanges } from './use-pr-changes'
import { usePrMergeability, type PrMergeability } from './use-pr-mergeability'

export type PrOverview = {
  changes: PrChanges | null
  mergeability: PrMergeability
  syncBusy: 'push' | 'pull' | null
  push: () => void
  pull: () => void
  openSourceControl: () => void
  openFile: (entry: GitBranchChangeEntry) => void
  openAllFiles: () => void
  openCommit: ReturnType<typeof useGitHistoryCommitActions>['openHistoryCommitDiff']
}

const noSplitTarget = (): undefined => undefined

/** Everything the open PR's panel shows beyond upstream's checks and comments. */
export function usePrOverview(model: ChecksPanelActiveContentModel): PrOverview {
  const { activeReview, activeWorktree, branch, pr, repo } = model
  const isOpen = activeReview?.state === 'open' || activeReview?.state === 'draft'
  const visible = Boolean(isOpen && model.isPanelVisible)
  const prHead = activeReview?.headSha ?? pr?.headSha

  const changes = usePrChanges({
    enabled: visible,
    paused: model.isRefreshing,
    target: model.ownerTarget,
    worktree: activeWorktree,
    connectionId: model.activeConnectionId,
    baseBranch: activeReview?.baseRefName ?? pr?.baseRefName,
    projectBaseRef: repo?.worktreeBaseRef,
    prHead,
    prUpdatedAt: activeReview?.updatedAt,
    upstream: model.remoteStatusInvalidation
  })

  const recheck = async (): Promise<void> => {
    if (!repo || !pr) {
      return
    }
    await model.fetchPRForBranch(repo.path, branch, {
      force: true,
      repoId: repo.id,
      repoOwnerExecutionHostId: getRepoExecutionHostId(repo),
      worktreeId: activeWorktree?.id,
      linkedPRNumber: model.linkedPR,
      fallbackPRNumber: model.fallbackGitHubPRNumber ?? pr.number,
      reason: 'active'
    })
  }
  const mergeability = usePrMergeability({
    mergeable: activeReview?.mergeable,
    subjectKey: `${activeReview?.url ?? ''}@${prHead ?? ''}`,
    canRecheck: Boolean(visible && activeReview?.provider === 'github' && repo && pr && branch),
    recheck
  })

  const [pushing, setPushing] = useState(false)
  const push = async (): Promise<void> => {
    setPushing(true)
    if (await model.pushBeforeCreatePullRequest()) {
      await model.refreshHostedReviewAfterMutation().catch(() => undefined)
    }
    setPushing(false)
  }

  const { openHistoryCommitDiff } = useGitHistoryCommitActions({
    activeWorktreeId: activeWorktree?.id,
    worktreePath: activeWorktree?.path ?? null,
    activeRepoTarget: model.ownerTarget ?? null,
    ownerConnectionId: model.activeConnectionId,
    resolveSplitTargetGroupId: noSplitTarget
  })

  const compare = changes?.read?.compare
  const openFile = useCallback(
    (entry: GitBranchChangeEntry): void => {
      if (activeWorktree && compare) {
        appStoreActions.openBranchDiff(
          activeWorktree.id,
          activeWorktree.path,
          entry,
          compare.summary,
          detectLanguage(entry.path),
          { preview: true }
        )
      }
    },
    [activeWorktree, compare]
  )
  const openAllFiles = useCallback((): void => {
    if (activeWorktree && compare) {
      appStoreActions.openBranchAllDiffs(
        activeWorktree.id,
        activeWorktree.path,
        compare.summary,
        undefined,
        { branchEntries: compare.entries }
      )
    }
  }, [activeWorktree, compare])

  return {
    changes,
    mergeability,
    syncBusy: pushing ? 'push' : model.isPullingBranch ? 'pull' : null,
    push: () => void push(),
    pull: () => void model.handlePullBranch(),
    openSourceControl: () => {
      appStoreActions.setRightSidebarOpen(true)
      appStoreActions.setRightSidebarTab('source-control')
    },
    openFile,
    openAllFiles,
    openCommit: openHistoryCommitDiff
  }
}
