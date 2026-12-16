import { gitExecFileAsync } from '../../main/git/command-runner/git-exec-file'
import type { LocalGitExecOptions } from '../../main/github/repositories/github-repository-identity'
import type { BaseBranchUpdateOutcome } from '../shared/pr-base-branch-update-types'

function normalizeBranchName(refName: string | null | undefined): string {
  return (refName ?? '').trim().replace(/^refs\/heads\//, '')
}

function parseWorktreeForBranch(porcelainOutput: string, branchName: string): string | null {
  const targetRef = `refs/heads/${branchName}`
  const blocks = porcelainOutput.split(/\r?\n\r?\n/)
  for (const block of blocks) {
    let worktreePath: string | null = null
    let checkedOutBranch: string | null = null
    for (const rawLine of block.split(/\r?\n/)) {
      const line = rawLine.trim()
      if (line.startsWith('worktree ')) {
        worktreePath = line.slice('worktree '.length).trim()
      } else if (line.startsWith('branch ')) {
        checkedOutBranch = line.slice('branch '.length).trim()
      }
    }
    if (worktreePath && checkedOutBranch === targetRef) {
      return worktreePath
    }
  }
  return null
}

function shortErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  const firstLine = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean)
  return firstLine ?? 'git update failed'
}

/**
 * Safely fast-forwards the PR's local base branch after merge without running `git checkout`:
 * - If a worktree currently has the base branch checked out and has no tracked modifications, runs `git pull --ff-only`.
 * - Otherwise runs `git fetch origin <branch>:<branch>` (native Git fast-forward without checkout).
 */
export async function updateLocalBaseBranchAfterPRMerge(args: {
  repoPath: string
  baseRefName: string | null | undefined
  connectionId?: string | null
  localGitOptions?: LocalGitExecOptions
}): Promise<BaseBranchUpdateOutcome> {
  const branch = normalizeBranchName(args.baseRefName)
  if (!branch) {
    return { status: 'skipped', branch: '', reason: 'unknown-base' }
  }
  if (args.connectionId) {
    return { status: 'skipped', branch, reason: 'remote-host' }
  }

  const baseExecOptions = {
    ...args.localGitOptions,
    cwd: args.repoPath
  }

  try {
    const { stdout: worktreeListOut } = await gitExecFileAsync(
      ['worktree', 'list', '--porcelain'],
      baseExecOptions
    )
    const targetWorktreePath = parseWorktreeForBranch(worktreeListOut, branch)

    if (targetWorktreePath) {
      const worktreeExecOptions = {
        ...args.localGitOptions,
        cwd: targetWorktreePath
      }
      const { stdout: statusOut } = await gitExecFileAsync(
        ['status', '--porcelain', '--untracked-files=no'],
        worktreeExecOptions
      )
      if (statusOut.trim().length > 0) {
        // Still refresh remote tracking ref so status indicators stay accurate.
        await gitExecFileAsync(['fetch', 'origin', branch], worktreeExecOptions).catch(() => {})
        return { status: 'skipped', branch, reason: 'dirty-worktree' }
      }

      try {
        await gitExecFileAsync(['pull', '--ff-only', 'origin', branch], worktreeExecOptions)
        return { status: 'updated', branch, mode: 'worktree-pull' }
      } catch (err) {
        return {
          status: 'skipped',
          branch,
          reason: 'non-fast-forward',
          detail: shortErrorMessage(err)
        }
      }
    }

    try {
      await gitExecFileAsync(['fetch', 'origin', `${branch}:${branch}`], baseExecOptions)
      return { status: 'updated', branch, mode: 'fetch-ref' }
    } catch (err) {
      // Refresh origin/<branch> even if the local branch diverged.
      await gitExecFileAsync(['fetch', 'origin', branch], baseExecOptions).catch(() => {})
      return {
        status: 'skipped',
        branch,
        reason: 'non-fast-forward',
        detail: shortErrorMessage(err)
      }
    }
  } catch (err) {
    return {
      status: 'skipped',
      branch,
      reason: 'error',
      detail: shortErrorMessage(err)
    }
  }
}
