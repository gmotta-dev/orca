import type React from 'react'
import { useCallback, useState } from 'react'
import type { DropdownActionKind } from '../../../../../../shared/source-control/dropdown/source-control-dropdown-item-types'
import type { SourceControlCommitAction } from '../commit/use-commit-action'
import { handleSourceControlCommitShortcut } from '../commit/commit-shortcut'
import type { SourceControlFileListing } from '../listing/use-file-listing'
import type { SourceControlConflictAbort } from '../sync/use-conflict-abort'
import type { SourceControlRebaseContinue } from '../sync/use-rebase-continue'
import type { SourceControlCommitFlows } from '../commit/use-commit-flows'
import type { SourceControlActionModel } from './use-action-model'
import type { SourceControlHostedReviewCreation } from './use-hosted-review-creation'
import type { CreatePrIntentRunOptions } from './use-create-pr-intent-run'
import type { HostedReviewCreationEligibility } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'

export type CreatePrHeaderChoice = { baseRef: string; stacked: boolean }

/** Share the in-flight guard across primary/dropdown/header actions and the commit shortcut. */
export function useSourceControlActionDispatch({
  createPrHeaderAction,
  handleAbortMerge,
  handleAbortRebase,
  handleCommit,
  handleContinueRebase,
  handleCreatePullRequest,
  handleStageAllPrimary,
  hostedReviewCreation,
  isCreatePrIntentInFlight,
  isCreatingPr,
  primaryAction,
  prGenerating,
  runCompoundCommitAction,
  runCreatePrIntent,
  runRemoteAction
}: {
  createPrHeaderAction: SourceControlActionModel['createPrHeaderAction']
  handleAbortMerge: SourceControlConflictAbort['handleAbortMerge']
  handleAbortRebase: SourceControlConflictAbort['handleAbortRebase']
  handleContinueRebase: SourceControlRebaseContinue['handleContinueRebase']
  handleCommit: SourceControlCommitAction['handleCommit']
  handleCreatePullRequest: SourceControlHostedReviewCreation['handleCreatePullRequest']
  handleStageAllPrimary: SourceControlFileListing['handleStageAllPrimary']
  hostedReviewCreation: HostedReviewCreationEligibility | null | undefined
  isCreatePrIntentInFlight: boolean
  isCreatingPr: boolean
  primaryAction: SourceControlActionModel['primaryAction']
  prGenerating: boolean
  runCompoundCommitAction: SourceControlCommitFlows['runCompoundCommitAction']
  runCreatePrIntent: (options?: CreatePrIntentRunOptions) => Promise<void>
  runRemoteAction: SourceControlCommitFlows['runRemoteAction']
}) {
  const [createPrPopover, setCreatePrPopover] = useState<{
    runOptions?: CreatePrIntentRunOptions
  } | null>(null)
  const setCreatePrPopoverOpen = useCallback(
    (open: boolean): void => setCreatePrPopover(open ? {} : null),
    []
  )
  const headerOffersIntent =
    createPrHeaderAction?.kind === 'create_pr_intent' && !createPrHeaderAction.disabled
  // Menu and commit-button creates confirm base and labels in the same header popover.
  const chooseThenCreatePr = useCallback(
    (runOptions?: CreatePrIntentRunOptions): void => {
      if (headerOffersIntent) {
        setCreatePrPopover({ runOptions })
        return
      }
      void runCreatePrIntent(runOptions)
    },
    [headerOffersIntent, runCreatePrIntent]
  )

  const handleActionInvoke = useCallback(
    (kind: DropdownActionKind): void => {
      if (prGenerating || isCreatingPr || isCreatePrIntentInFlight) {
        return
      }
      switch (kind) {
        case 'commit':
          void handleCommit()
          return
        case 'commit_push':
          void runCompoundCommitAction('push')
          return
        case 'commit_sync':
          void runCompoundCommitAction('sync')
          return
        case 'abort_merge':
          void handleAbortMerge()
          return
        case 'abort_rebase':
          void handleAbortRebase()
          return
        case 'continue_rebase':
          void handleContinueRebase()
          return
        case 'create_pr':
          // Unpushed commits only need a plain push, so push and then create instead of refusing.
          // Never escalate to Force Push if the branch was rewritten after the menu rendered.
          if (hostedReviewCreation?.blockedReason === 'needs_push') {
            chooseThenCreatePr({ allowForcePush: false })
            return
          }
          void handleCreatePullRequest()
          return
        case 'push_create_pr':
          chooseThenCreatePr()
          return
        case 'push':
        case 'force_push':
        case 'pull':
        case 'fast_forward':
        case 'sync':
        case 'fetch':
        case 'publish':
        case 'rebase_base':
          void runRemoteAction(kind === 'rebase_base' ? 'rebase' : kind)
      }
    },
    [
      handleCommit,
      handleCreatePullRequest,
      handleAbortMerge,
      handleAbortRebase,
      handleContinueRebase,
      hostedReviewCreation,
      isCreatingPr,
      isCreatePrIntentInFlight,
      prGenerating,
      chooseThenCreatePr,
      runCompoundCommitAction,
      runRemoteAction
    ]
  )

  // Stage is primary-only; the dropdown dispatcher accepts compound commit kinds instead.
  const handlePrimaryClick = useCallback((): void => {
    switch (primaryAction.kind) {
      case 'stage':
        void handleStageAllPrimary()
        return
      case 'push':
        // Force Push retains kind push in the primary model; dispatch the explicit force path.
        handleActionInvoke(primaryAction.requiresForceWithLease ? 'force_push' : 'push')
        return
      case 'commit':
      case 'pull':
      case 'sync':
      case 'publish':
      case 'create_pr':
        handleActionInvoke(primaryAction.kind)
        return
      case 'create_pr_intent':
        chooseThenCreatePr()
    }
  }, [
    handleActionInvoke,
    handleStageAllPrimary,
    primaryAction.kind,
    primaryAction.requiresForceWithLease,
    chooseThenCreatePr
  ])

  const handleSourceControlKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>): void => {
      handleSourceControlCommitShortcut(event, primaryAction, handlePrimaryClick)
    },
    [handlePrimaryClick, primaryAction]
  )

  const handleCreatePrHeaderClick = useCallback(
    (choice?: CreatePrHeaderChoice): void => {
      const runOptions = createPrPopover?.runOptions
      setCreatePrPopover(null)
      if (!createPrHeaderAction || createPrHeaderAction.disabled) {
        return
      }
      if (createPrHeaderAction.kind === 'create_pr') {
        void handleCreatePullRequest(choice?.stacked === true)
        return
      }
      if (createPrHeaderAction.kind === 'create_pr_intent') {
        void runCreatePrIntent({
          ...runOptions,
          ...(choice?.baseRef ? { baseRef: choice.baseRef } : {})
        })
      }
    },
    [createPrHeaderAction, createPrPopover, handleCreatePullRequest, runCreatePrIntent]
  )

  return {
    createPrPopoverOpen: createPrPopover !== null,
    setCreatePrPopoverOpen,
    handleActionInvoke,
    handleCreatePrHeaderClick,
    handlePrimaryClick,
    handleSourceControlKeyDown
  }
}
