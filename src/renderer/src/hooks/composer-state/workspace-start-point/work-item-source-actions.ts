import type { ComposerModel } from '../composer-model'

type WorkItemSourceActionsInput = Pick<
  ComposerModel,
  | 'branchAutoNameRef'
  | 'branchNameOverride'
  | 'branchNameOverridePreservesNameEdits'
  | 'lastAutoNameRef'
  | 'name'
  | 'repoId'
  | 'reuseEligibleBranch'
  | 'setBaseBranch'
  | 'setBaseBranchNamesWorkspace'
  | 'setBranchNameOverride'
  | 'setBranchIntent'
  | 'setBranchNameOverridePreservesNameEdits'
  | 'setCompareBaseRef'
  | 'setForkPushWarning'
  | 'setName'
  | 'setPushTarget'
  | 'setReuseEligibleBranch'
  | 'setReuseSelectedBranch'
  | 'setStartFromResetHint'
  | 'smartSourceSelectionRef'
  | 'worktreesByRepo'
>

import { useCallback } from 'react'
import {
  resolveComposerBranchPick,
  getComposerRepoWorktreeBranches
} from '../../../../../shared/new-workspace/composer-branch-selection'
import { slugifyWorkspaceNameToBranch } from '../../../../../shared/new-workspace/branch-name-slug'

export function useWorkItemSourceActions(input: WorkItemSourceActionsInput) {
  const {
    branchAutoNameRef,
    branchNameOverride,
    branchNameOverridePreservesNameEdits,
    lastAutoNameRef,
    name,
    repoId,
    reuseEligibleBranch,
    setBaseBranch,
    setBaseBranchNamesWorkspace,
    setBranchNameOverride,
    setBranchIntent,
    setBranchNameOverridePreservesNameEdits,
    setCompareBaseRef,
    setForkPushWarning,
    setName,
    setPushTarget,
    setReuseEligibleBranch,
    setReuseSelectedBranch,
    setStartFromResetHint,
    smartSourceSelectionRef,
    worktreesByRepo
  } = input

  const handleSmartBranchSelect = useCallback(
    (refName: string, localBranchName: string): void => {
      smartSourceSelectionRef.current = null
      const selection = resolveComposerBranchPick({
        refName,
        localBranchName,
        currentName: name,
        lastAutoName: lastAutoNameRef.current,
        worktreeBranches: getComposerRepoWorktreeBranches(worktreesByRepo[repoId] ?? [], repoId)
      })
      setBaseBranch(selection.baseBranch)
      setBaseBranchNamesWorkspace(true)
      setCompareBaseRef(undefined)
      setPushTarget(undefined)
      setStartFromResetHint(null)
      setForkPushWarning(null)
      const { reuseEligibleBranch: nextReuseEligibleBranch, defaultReuse } = selection
      setReuseEligibleBranch(nextReuseEligibleBranch)
      setReuseSelectedBranch(defaultReuse)
      if (defaultReuse) {
        setBranchNameOverridePreservesNameEdits(true)
        if (selection.name !== undefined && selection.lastAutoName !== undefined) {
          setName(selection.name)
          lastAutoNameRef.current = selection.lastAutoName
        }
        branchAutoNameRef.current = selection.branchNameOverride ? selection.branchAutoName : ''
        setBranchNameOverride(nextReuseEligibleBranch ?? undefined)
      } else if (branchNameOverridePreservesNameEdits && branchNameOverride) {
        // Keep manual branch edits intact when switching the base branch.
        setBranchNameOverridePreservesNameEdits(true)
        setBranchNameOverride(branchNameOverride)
      } else {
        const derivedBranch = slugifyWorkspaceNameToBranch(name)
        setBranchNameOverridePreservesNameEdits(false)
        branchAutoNameRef.current = derivedBranch
        setBranchNameOverride(derivedBranch || undefined)
      }
      setBranchIntent(defaultReuse ? 'open-existing-v2' : 'create-new')
    },
    [
      branchNameOverride,
      branchNameOverridePreservesNameEdits,
      name,
      worktreesByRepo,
      repoId,
      branchAutoNameRef,
      lastAutoNameRef,
      setBaseBranch,
      setBaseBranchNamesWorkspace,
      setBranchNameOverride,
      setBranchIntent,
      setBranchNameOverridePreservesNameEdits,
      setCompareBaseRef,
      setForkPushWarning,
      setName,
      setPushTarget,
      setReuseEligibleBranch,
      setReuseSelectedBranch,
      setStartFromResetHint,
      smartSourceSelectionRef
    ]
  )

  const handleReuseSelectedBranchChange = useCallback(
    (next: boolean): void => {
      if (!reuseEligibleBranch) {
        return
      }
      setReuseSelectedBranch(next)
      // Reuse pins the branch across name edits; opting out restores fresh-branch creation from the ref (#5181).
      setBranchNameOverridePreservesNameEdits(next)
      if (next) {
        setBranchNameOverride(reuseEligibleBranch)
        branchAutoNameRef.current = reuseEligibleBranch
      } else {
        const derivedBranch = slugifyWorkspaceNameToBranch(name)
        setBranchNameOverride(derivedBranch || undefined)
        branchAutoNameRef.current = derivedBranch
      }
      setBranchIntent(next ? 'open-existing-v2' : 'create-new')
    },
    [
      name,
      reuseEligibleBranch,
      branchAutoNameRef,
      setBranchNameOverride,
      setBranchIntent,
      setBranchNameOverridePreservesNameEdits,
      setReuseSelectedBranch
    ]
  )

  return {
    handleSmartBranchSelect,
    handleReuseSelectedBranchChange
  }
}
