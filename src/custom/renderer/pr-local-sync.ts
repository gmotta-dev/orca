import type { GitHistoryItem } from '../../shared/git/history/git-history-types'
import type { GitUpstreamStatus } from '../../shared/git/status/git-status-types'

export type PrLocalSync = {
  unpushedIds: ReadonlySet<string>
  unpushed: number
  unpulled: number
  /** The PR's head is not on this branch and no fetched count explains why. */
  mismatched: boolean
}

export function resolvePrLocalSync(input: {
  localHead: string | null
  prHead: string | undefined
  commits: readonly GitHistoryItem[]
  hasMoreCommits: boolean
  unpushedCount: number
  upstream: Pick<GitUpstreamStatus, 'hasUpstream' | 'behind'> | undefined
}): PrLocalSync {
  const { localHead, prHead, commits, upstream } = input
  const none = { unpushedIds: new Set<string>(), unpushed: 0, unpulled: 0, mismatched: false }
  if (!localHead || localHead === prHead) {
    return none
  }
  const prHeadIndex = prHead ? commits.findIndex((commit) => commit.id === prHead) : -1
  if (!upstream?.hasUpstream) {
    // Without an upstream Git calls every commit unpushed, so only the PR's own head can tell.
    const ids = new Set(commits.slice(0, Math.max(0, prHeadIndex)).map((commit) => commit.id))
    return { ...none, unpushedIds: ids, unpushed: ids.size }
  }
  const unpushed = input.unpushedCount
  return {
    unpushedIds: new Set(
      commits.filter((commit) => commit.pushed === false).map((commit) => commit.id)
    ),
    unpushed,
    unpulled: upstream.behind,
    mismatched:
      Boolean(prHead) &&
      prHeadIndex === -1 &&
      !input.hasMoreCommits &&
      unpushed === 0 &&
      upstream.behind === 0
  }
}
