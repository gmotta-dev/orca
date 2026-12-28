import { useEffect, useMemo, useState } from 'react'
import { getRuntimeGitBranchCompare } from '@/runtime/source-control/git/runtime-git-diff-client'
import { getRuntimeGitHistory } from '@/runtime/source-control/git/runtime-git-status-client'
import type { GitBranchCompareResult } from '../../shared/git/diff/git-diff-compare-types'
import type { GitHistoryItem } from '../../shared/git/history/git-history-types'
import type { GitUpstreamStatus } from '../../shared/git/status/git-status-types'
import type { RuntimeClientTarget } from '../../shared/remote-runtime/host-catalog/runtime-client-target'
import { resolvePrLocalSync, type PrLocalSync } from './pr-local-sync'

const COMMIT_LIMIT = 100

type GitContext = Parameters<typeof getRuntimeGitBranchCompare>[0]

type PrCommits = {
  items: GitHistoryItem[]
  hasMore: boolean
  total: number
  behind: number
  unpushed: number
}

type PrChangesRead = { compare: GitBranchCompareResult; commits: PrCommits | null }

export type PrChanges = {
  status: 'loading' | 'ready' | 'missing-base' | 'error'
  baseRef: string
  read: PrChangesRead | null
  sync: PrLocalSync
}

/** The PR opens on the project's base remote, which is not `origin` in a fork clone. */
function prBaseRefCandidates(
  baseBranch: string,
  projectBaseRef: string | null | undefined
): string[] {
  const remote = projectBaseRef?.trim().match(/^(?:refs\/remotes\/)?([^/]+)\/./)?.[1]
  const refs = remote && remote !== 'refs' ? [`${remote}/${baseBranch}`] : []
  return [...new Set([...refs, `origin/${baseBranch}`])]
}

async function readCommits(context: GitContext, baseRef: string): Promise<PrCommits | null> {
  const page = await getRuntimeGitHistory(context, {
    baseRef,
    branchOnly: true,
    limit: COMMIT_LIMIT
  })
  // Without a branch range the page is HEAD's whole history, not this PR's commits.
  return page.branch && 'ahead' in page.branch
    ? {
        items: page.items,
        hasMore: page.hasMore,
        total: page.branch.ahead,
        behind: page.branch.behind,
        unpushed: page.branch.unpushed
      }
    : null
}

async function readPrChanges(
  context: GitContext,
  baseRefs: readonly string[]
): Promise<PrChangesRead | null> {
  for (const baseRef of baseRefs) {
    const compare = await getRuntimeGitBranchCompare(context, baseRef, 'background')
    if (compare.summary.status === 'invalid-base') {
      continue
    }
    if (compare.summary.status !== 'ready') {
      throw new Error(compare.summary.errorMessage ?? 'Could not compare the branch.')
    }
    return { compare, commits: await readCommits(context, baseRef).catch(() => null) }
  }
  return null
}

/** The PR's files and commits from local Git: no API calls, and the same on remote hosts. */
export function usePrChanges(input: {
  enabled: boolean
  /** Holds the read back until a manual refresh has fetched. */
  paused: boolean
  target: RuntimeClientTarget | null | undefined
  worktree: { id: string; path: string; head?: string | null } | null | undefined
  connectionId: string | null | undefined
  baseBranch: string | null | undefined
  projectBaseRef: string | null | undefined
  prHead: string | undefined
  prUpdatedAt: string | undefined
  upstream: GitUpstreamStatus | undefined
}): PrChanges | null {
  const { paused, target, connectionId, prHead, upstream } = input
  const worktreeId = input.worktree?.id
  const worktreePath = input.worktree?.path
  const baseBranch = input.baseBranch?.replace(/^refs\/heads\//, '').trim()
  const enabled = Boolean(input.enabled && target && worktreeId && worktreePath && baseBranch)
  const environmentId = target?.kind === 'environment' ? target.environmentId : null
  const identity = JSON.stringify([
    environmentId,
    connectionId ?? null,
    worktreeId,
    worktreePath,
    baseBranch,
    input.projectBaseRef ?? null
  ])
  const revision = JSON.stringify([
    input.worktree?.head ?? null,
    prHead ?? null,
    input.prUpdatedAt ?? null,
    upstream?.hasUpstream ?? null,
    upstream?.ahead ?? null,
    upstream?.behind ?? null,
    upstream?.upstreamOid ?? null
  ])
  const [state, setState] = useState<{
    identity: string
    status: 'ready' | 'missing-base' | 'error'
    read: PrChangesRead | null
  } | null>(null)

  useEffect(() => {
    if (!enabled || paused || !target || !worktreeId || !worktreePath || !baseBranch) {
      return
    }
    let stale = false
    const context = {
      target,
      worktreeId,
      worktreePath,
      connectionId: connectionId ?? undefined
    }
    void readPrChanges(context, prBaseRefCandidates(baseBranch, input.projectBaseRef)).then(
      (read) => {
        if (!stale) {
          setState({ identity, status: read ? 'ready' : 'missing-base', read })
        }
      },
      (error: unknown) => {
        console.warn('[Checks] Reading the PR changes from Git failed', error)
        if (!stale) {
          setState((current) => ({
            identity,
            status: 'error',
            read: current?.identity === identity ? current.read : null
          }))
        }
      }
    )
    return () => {
      stale = true
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- identity covers the target, paths and base; revision covers what moves them.
  }, [enabled, paused, identity, revision])

  const current = state?.identity === identity ? state : null
  const read = current?.read ?? null
  const sync = useMemo(
    () =>
      resolvePrLocalSync({
        localHead: read?.commits ? read.compare.summary.headOid : null,
        prHead,
        commits: read?.commits?.items ?? [],
        hasMoreCommits: read?.commits?.hasMore ?? false,
        unpushedCount: read?.commits?.unpushed ?? 0,
        upstream
      }),
    [prHead, read, upstream]
  )
  if (!enabled || !baseBranch) {
    return null
  }
  return { status: current?.status ?? 'loading', baseRef: baseBranch, read, sync }
}
