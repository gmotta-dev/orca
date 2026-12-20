import React from 'react'
import { ArrowRight, GitBranch } from 'lucide-react'
import { normalizeHostedReviewHeadRef } from '../../shared/source-control/hosted-review/hosted-review-refs'

type ChecksPanelReviewBranchFlowProps = {
  headBranch: string | null | undefined
  baseBranch: string | null | undefined
}

/** Compact `head -> base` row shown in the Checks tab header for open PRs/MRs. */
export function ChecksPanelReviewBranchFlow({
  headBranch,
  baseBranch
}: ChecksPanelReviewBranchFlowProps): React.JSX.Element | null {
  const head = headBranch ? normalizeHostedReviewHeadRef(headBranch).trim() : ''
  const base = baseBranch ? normalizeHostedReviewHeadRef(baseBranch).trim() : ''
  if (!base) {
    return null
  }
  const fullLabel = head ? `${head} → ${base}` : `→ ${base}`

  return (
    <div
      className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground"
      title={fullLabel}
      data-testid="checks-panel-review-branch-flow"
    >
      <GitBranch className="size-3 shrink-0 opacity-75" aria-hidden="true" />
      {head ? (
        <span className="min-w-0 truncate font-mono text-[10.5px] text-foreground/80">{head}</span>
      ) : null}
      <ArrowRight className="size-3 shrink-0 opacity-70" aria-hidden="true" />
      <span className="shrink-0 max-w-[50%] truncate rounded bg-muted/70 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-foreground">
        {base}
      </span>
    </div>
  )
}
