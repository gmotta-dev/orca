import { useEffect, useRef } from 'react'
import { useLatestHandler } from '@/lib/use-latest-handler'
import {
  getRuntimeRepoBaseRefDefault,
  searchRuntimeRepoBaseRefDetails
} from '@/runtime/source-control/references/runtime-repo-client'
import {
  getRepoExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { extractLocalBranchNameFromRef } from '../../../../../shared/new-workspace/branch-name-slug'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import type { LinkedWorkItemSummary } from '@/lib/workspace/creation/new-workspace'

type UseDefaultOriginBranchPreselectInput = {
  repoId: string
  selectedRepo: Repo | undefined
  selectedRepoIsGit: boolean
  selectedRepoRequiresConnection: boolean
  isProjectGroupTarget: boolean
  baseBranch: string | undefined
  linkedWorkItem: LinkedWorkItemSummary | null
  repoWorktrees: readonly Worktree[] | undefined
  onSmartBranchSelect: (refName: string, localBranchName: string) => void
}

function isRemoteRef(refName: string): boolean {
  return refName.startsWith('refs/remotes/') || refName.startsWith('origin/')
}

function getPrimaryWorktreeBranchRef(
  worktrees: readonly Worktree[] | undefined,
  repoHostId: ExecutionHostId | null
): string | null {
  if (!worktrees?.length) {
    return null
  }
  const primary =
    (repoHostId
      ? worktrees.find(
          (worktree) =>
            worktree.isMainWorktree &&
            !worktree.isBare &&
            (!worktree.hostId || worktree.hostId === repoHostId)
        )
      : undefined) ?? worktrees.find((worktree) => worktree.isMainWorktree && !worktree.isBare)
  const branch = primary?.branch?.trim()
  if (!branch || branch === 'HEAD') {
    return null
  }
  return branch
}

/** Pre-selects the repository's default origin/<branch> in New Branch mode when opening or switching repos. */
export function useDefaultOriginBranchPreselect(input: UseDefaultOriginBranchPreselectInput): void {
  const {
    repoId,
    selectedRepo,
    selectedRepoIsGit,
    selectedRepoRequiresConnection,
    isProjectGroupTarget,
    baseBranch,
    linkedWorkItem,
    repoWorktrees,
    onSmartBranchSelect
  } = input

  const applyBranchSelect = useLatestHandler(onSmartBranchSelect)
  const lastPreselectedRepoIdRef = useRef<string | null>(null)
  const latestBaseBranchRef = useRef(baseBranch)
  latestBaseBranchRef.current = baseBranch
  const latestLinkedWorkItemRef = useRef(linkedWorkItem)
  latestLinkedWorkItemRef.current = linkedWorkItem

  const repoHostId = selectedRepo ? getRepoExecutionHostId(selectedRepo) : null
  const worktreeBaseRef = selectedRepo?.worktreeBaseRef
  const primaryWorktreeBranchRef = getPrimaryWorktreeBranchRef(repoWorktrees, repoHostId)

  useEffect(() => {
    if (
      !repoId ||
      !repoHostId ||
      !selectedRepoIsGit ||
      selectedRepoRequiresConnection ||
      isProjectGroupTarget
    ) {
      return
    }
    if (lastPreselectedRepoIdRef.current === repoId) {
      return
    }
    if (latestBaseBranchRef.current || latestLinkedWorkItemRef.current) {
      lastPreselectedRepoIdRef.current = repoId
      return
    }

    lastPreselectedRepoIdRef.current = repoId
    let cancelled = false

    const resolveDefaultOriginBranch = async (): Promise<void> => {
      // Explicit project setting wins, then primary worktree's checked-out branch, then git's remote/HEAD probe.
      let candidateRef = worktreeBaseRef?.trim() || primaryWorktreeBranchRef || null
      if (!candidateRef) {
        try {
          const result = await getRuntimeRepoBaseRefDefault(repoHostId, repoId)
          candidateRef = result.defaultBaseRef?.trim() || null
        } catch {
          candidateRef = null
        }
      }
      if (cancelled || !candidateRef) {
        return
      }

      const localBranchName = extractLocalBranchNameFromRef(candidateRef)
      let resolvedRef = candidateRef

      if (!isRemoteRef(candidateRef) && localBranchName) {
        try {
          const matches = await searchRuntimeRepoBaseRefDetails(
            repoHostId,
            repoId,
            localBranchName,
            20
          )
          const originMatch = matches.find(
            (item) =>
              item.localBranchName === localBranchName &&
              (item.refName === `origin/${localBranchName}` ||
                item.refName === `refs/remotes/origin/${localBranchName}`)
          )
          if (originMatch) {
            resolvedRef = originMatch.refName
          }
        } catch {
          // Fall back to the local ref when remote lookup fails.
        }
      }

      if (cancelled || latestBaseBranchRef.current || latestLinkedWorkItemRef.current) {
        return
      }
      applyBranchSelect(resolvedRef, localBranchName)
    }

    void resolveDefaultOriginBranch()
    return () => {
      cancelled = true
    }
  }, [
    applyBranchSelect,
    isProjectGroupTarget,
    primaryWorktreeBranchRef,
    repoHostId,
    repoId,
    selectedRepoIsGit,
    selectedRepoRequiresConnection,
    worktreeBaseRef
  ])
}
