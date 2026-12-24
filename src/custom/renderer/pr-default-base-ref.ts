import { useMemo } from 'react'
import { useWorktreesForRepo } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import type { Worktree } from '../../shared/worktree/types'

/**
 * Resolve the preferred PR base ref for a workspace:
 * 1. Explicit worktree base ref
 * 2. Project default branch (`repo.worktreeBaseRef`, same as Create Worktree popup)
 * 3. Primary ("home") worktree's checked-out branch (validated on remote by backend)
 * 4. Git-detected default base ref (`origin/HEAD`, `origin/main`, `origin/master`, etc.)
 */
export function resolveProjectDefaultPrBaseRef({
  worktreeBaseRef,
  repoWorktreeBaseRef,
  mainWorktreeBranch,
  gitDefaultBaseRef
}: {
  worktreeBaseRef?: string | null
  repoWorktreeBaseRef?: string | null
  mainWorktreeBranch?: string | null
  gitDefaultBaseRef?: string | null
}): string | null {
  const normalizedWorktree = worktreeBaseRef?.trim() || null
  if (normalizedWorktree) {
    return normalizedWorktree
  }
  const normalizedRepo = repoWorktreeBaseRef?.trim() || null
  if (normalizedRepo) {
    return normalizedRepo
  }
  const normalizedMainBranch = normalizeMainWorktreeBranch(mainWorktreeBranch)
  if (normalizedMainBranch) {
    return normalizedMainBranch
  }
  return gitDefaultBaseRef?.trim() || null
}

function normalizeMainWorktreeBranch(branch: string | null | undefined): string | null {
  const trimmed = branch?.trim()
  if (!trimmed || trimmed === 'HEAD') {
    return null
  }
  const stripped = trimmed.replace(/^refs\/heads\//, '')
  if (!stripped || stripped === 'HEAD') {
    return null
  }
  return stripped
}

/** Return the checked-out branch of the repo's primary (home) worktree, if any. */
export function findMainWorktreeBranchForRepo(
  worktrees: readonly Pick<Worktree, 'repoId' | 'isMainWorktree' | 'branch'>[] | undefined,
  repoId: string | null | undefined
): string | null {
  if (!repoId || !worktrees || worktrees.length === 0) {
    return null
  }
  const mainWorktree = worktrees.find((wt) => wt.repoId === repoId && wt.isMainWorktree)
  return normalizeMainWorktreeBranch(mainWorktree?.branch)
}

export function useProjectDefaultPrBaseRef(
  repo: { id?: string | null; worktreeBaseRef?: string | null } | null | undefined,
  worktree: { baseRef?: string | null } | null | undefined
): string | null {
  const repoWorktrees = useWorktreesForRepo(repo?.id ?? '')
  return resolveProjectDefaultPrBaseRef({
    worktreeBaseRef: worktree?.baseRef,
    repoWorktreeBaseRef: repo?.worktreeBaseRef,
    mainWorktreeBranch: findMainWorktreeBranchForRepo(repoWorktrees, repo?.id)
  })
}

/** The repo as the PR flow should see it: its base falls back to the primary worktree's branch. */
export function useRepoWithDefaultPrBase<T extends { id: string; worktreeBaseRef?: string }>(
  repo: T | null,
  worktreeId: string | null
): T | null {
  const worktrees = useWorktreesForRepo(repo?.id ?? '')
  const baseRef = useProjectDefaultPrBaseRef(
    repo,
    worktrees.find((worktree) => worktree.id === worktreeId)
  )
  return useMemo(() => repo && { ...repo, worktreeBaseRef: baseRef ?? undefined }, [repo, baseRef])
}
