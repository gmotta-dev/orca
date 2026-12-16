import { toast } from 'sonner'
import type { BaseBranchUpdateOutcome } from '../shared/pr-base-branch-update-types'

export function notifyBaseBranchUpdateOutcome(outcome: BaseBranchUpdateOutcome | undefined): void {
  if (!outcome) {
    return
  }
  if (outcome.status === 'updated') {
    toast.success(`PR merged & local "${outcome.branch}" updated`)
    return
  }
  if (outcome.reason === 'dirty-worktree') {
    toast.warning(
      `PR merged, but "${outcome.branch}" has uncommitted changes — skipped local pull.`
    )
    return
  }
  if (outcome.reason === 'non-fast-forward') {
    toast.warning(
      `PR merged, but "${outcome.branch}" could not fast-forward locally${outcome.detail ? `: ${outcome.detail}` : '.'}`
    )
    return
  }
  if (outcome.reason === 'remote-host') {
    toast.info(`PR merged (local auto-pull skipped for remote host "${outcome.branch}").`)
    return
  }
  if (outcome.branch) {
    toast.warning(
      `PR merged, but updating local "${outcome.branch}" failed${outcome.detail ? `: ${outcome.detail}` : '.'}`
    )
  }
}

export function notifyBaseBranchUpdateFromResult(result: { ok: boolean }): void {
  if (result.ok && 'baseBranchUpdate' in result) {
    notifyBaseBranchUpdateOutcome(
      (result as { baseBranchUpdate?: BaseBranchUpdateOutcome }).baseBranchUpdate
    )
  }
}
