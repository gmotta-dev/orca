import { useEffect, useState } from 'react'
import type { PRMergeableState } from '../../shared/github/pull-requests/pull-request-types'

export type PrMergeability = 'mergeable' | 'conflicting' | 'checking' | 'unknown'

// GitHub computes mergeability after the first read asks for it, usually within seconds.
const RECHECK_DELAYS_MS = [2_500, 5_000, 10_000]

/** Rechecks an undecided PR a few times, then reports `unknown` so merging is never blocked for good. */
export function usePrMergeability(input: {
  mergeable: PRMergeableState | undefined
  /** Changes when the answer must be asked for again, such as a new head commit. */
  subjectKey: string
  canRecheck: boolean
  recheck: () => Promise<unknown>
}): PrMergeability {
  const { mergeable, subjectKey, canRecheck, recheck } = input
  const [attempts, setAttempts] = useState({ subjectKey, count: 0 })
  const count = attempts.subjectKey === subjectKey ? attempts.count : 0
  const waiting = mergeable === 'UNKNOWN' && canRecheck && count < RECHECK_DELAYS_MS.length

  useEffect(() => {
    if (!waiting) {
      return
    }
    let stale = false
    const timer = setTimeout(() => {
      void recheck()
        .catch(() => undefined)
        .then(() => {
          if (!stale) {
            setAttempts({ subjectKey, count: count + 1 })
          }
        })
    }, RECHECK_DELAYS_MS[count])
    return () => {
      stale = true
      clearTimeout(timer)
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- a new recheck callback must not restart the wait.
  }, [waiting, subjectKey, count])

  if (mergeable === 'MERGEABLE') {
    return 'mergeable'
  }
  if (mergeable === 'CONFLICTING') {
    return 'conflicting'
  }
  return waiting ? 'checking' : 'unknown'
}
