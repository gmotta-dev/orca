import { create } from 'zustand'
import { getRepoExecutionHostId } from '../../shared/execution-host/execution-host'
import { normalizeHostedReviewHeadRef } from '../../shared/source-control/hosted-review/hosted-review-refs'
import type { Repo } from '../../shared/repository/repo-types'

type PrCreateOptionsState = {
  labelsByScope: Record<string, readonly string[]>
  stackedByScope: Record<string, true>
}

const NO_LABELS: readonly string[] = []

/** What the user picked for a branch's next PR, shared by every Create PR surface. */
const usePrCreateOptionsStore = create<PrCreateOptionsState>(() => ({
  labelsByScope: {},
  stackedByScope: {}
}))

export function prCreateScope(
  repo: Pick<Repo, 'id' | 'connectionId' | 'executionHostId'>,
  branch: string
): string {
  return JSON.stringify([
    getRepoExecutionHostId(repo),
    repo.id,
    normalizeHostedReviewHeadRef(branch)
  ])
}

export function usePrLabels(scope: string): readonly string[] {
  return usePrCreateOptionsStore((state) => state.labelsByScope[scope] ?? NO_LABELS)
}

export function readPrLabels(scope: string): readonly string[] {
  return usePrCreateOptionsStore.getState().labelsByScope[scope] ?? NO_LABELS
}

export function togglePrLabel(scope: string, label: string): void {
  usePrCreateOptionsStore.setState((state) => {
    const current = state.labelsByScope[scope] ?? NO_LABELS
    const next = current.includes(label)
      ? current.filter((name) => name !== label)
      : [...current, label]
    return { labelsByScope: { ...state.labelsByScope, [scope]: next } }
  })
}

export function usePrStacked(scope: string): boolean {
  return usePrCreateOptionsStore((state) => state.stackedByScope[scope] === true)
}

export function setPrStacked(scope: string, stacked: boolean): void {
  usePrCreateOptionsStore.setState((state) => {
    if ((state.stackedByScope[scope] === true) === stacked) {
      return state
    }
    const { [scope]: _previous, ...rest } = state.stackedByScope
    return { stackedByScope: stacked ? { ...rest, [scope]: true } : rest }
  })
}

export function clearPrCreateOptions(scope: string): void {
  usePrCreateOptionsStore.setState((state) => {
    const { [scope]: _labels, ...labelsByScope } = state.labelsByScope
    const { [scope]: _stacked, ...stackedByScope } = state.stackedByScope
    return { labelsByScope, stackedByScope }
  })
}
