export type BaseBranchUpdateOutcome =
  | {
      status: 'updated'
      branch: string
      mode: 'worktree-pull' | 'fetch-ref'
    }
  | {
      status: 'skipped'
      branch: string
      reason: 'dirty-worktree' | 'non-fast-forward' | 'remote-host' | 'unknown-base' | 'error'
      detail?: string
    }
