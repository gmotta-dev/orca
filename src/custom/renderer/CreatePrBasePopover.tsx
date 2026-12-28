import React, { useEffect, useMemo, useState } from 'react'
import { ArrowRight, GitPullRequestArrow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { CreateFromPicker } from '@/components/repo/CreateFromPicker'
import { useWorktreesForRepo } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import { appStoreActions } from '@/store/actions'
import { getRepoExecutionHostId } from '../../shared/execution-host/execution-host'
import {
  hostedReviewBaseLabel,
  hostedReviewBaseMatchesHead,
  normalizeHostedReviewHeadRef
} from '../../shared/source-control/hosted-review/hosted-review-refs'
import type { PrimaryAction } from '@/components/right-sidebar/source-control/review/source-control-primary-action-types'
import { PrimaryActionTooltip } from '@/components/right-sidebar/source-control/review/source-control-primary-action-tooltip'
import type { HostedReviewProvider } from '../../shared/source-control/hosted-review/hosted-review-contracts'
import type { Repo } from '../../shared/repository/repo-types'
import { PrLabelsField } from './PrLabelsField'
import { usePrStacked } from './pr-create-options-store'
import { toast } from 'sonner'

export type CreatePrPopoverProps = {
  scope: string
  repo: Repo
  provider: HostedReviewProvider
  headBranch: string
  defaultBaseRef: string | null
  /** The PR form, when ready but off screen: the popover edits its base and submits its fields. */
  composer: {
    base: string
    setBase: (base: string) => void
    repoDefaultBase: string | null
    blocked: boolean
  } | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (choice: { baseRef: string; stacked: boolean }) => void
}

/** The header Create PR button: always confirms the target branch and labels before creating. */
export function CreatePrBasePopover({
  action,
  scope,
  repo,
  provider,
  headBranch,
  defaultBaseRef,
  composer,
  open,
  onOpenChange,
  onConfirm
}: CreatePrPopoverProps & { action: PrimaryAction }): React.JSX.Element {
  const [pickedBase, setPickedBase] = useState<string | null>(null)
  const repoId = repo.id
  const repoMap = useMemo(() => new Map([[repo.id, repo]]), [repo])
  const repoWorktrees = useWorktreesForRepo(repoId)
  const updateRepo = appStoreActions.updateRepo
  const composerStacked = usePrStacked(scope)
  const stacked = composer !== null && composerStacked

  // The open flag outlives this button, so a hidden popover must not reopen by itself later.
  useEffect(() => () => onOpenChange(false), [onOpenChange])

  const handleOpenChange = (next: boolean): void => {
    if (!next) {
      setPickedBase(null)
    }
    onOpenChange(next)
  }
  const selectedBase = composer ? composer.base : (pickedBase ?? defaultBaseRef ?? '')
  const effectiveSelected = selectedBase.trim()
  const strippedHead = normalizeHostedReviewHeadRef(headBranch)
  const baseLabel = effectiveSelected ? hostedReviewBaseLabel(effectiveSelected) : ''
  const baseSameAsHead = Boolean(
    effectiveSelected && hostedReviewBaseMatchesHead(effectiveSelected, headBranch)
  )
  const confirmDisabled =
    action.disabled || !effectiveSelected || baseSameAsHead || composer?.blocked === true

  const handleBaseChange = (next: string): void => {
    // The picker reports its "project default" row as an empty value.
    const base = next || repo.worktreeBaseRef || composer?.repoDefaultBase || defaultBaseRef || ''
    if (composer) {
      composer.setBase(base)
    } else {
      setPickedBase(base)
    }
  }

  const handleConfirm = (): void => {
    if (confirmDisabled) {
      return
    }
    setPickedBase(null)
    onConfirm({ baseRef: effectiveSelected, stacked })
  }

  return (
    <Popover open={open && !action.disabled} onOpenChange={handleOpenChange}>
      <PrimaryActionTooltip action={action} side="bottom">
        <span className="inline-flex shrink-0">
          <PopoverTrigger asChild>
            <Button
              type="button"
              size="xs"
              disabled={action.disabled}
              className="h-6 shrink-0 px-2 text-[11px]"
            >
              {action.label}
            </Button>
          </PopoverTrigger>
        </span>
      </PrimaryActionTooltip>
      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-72 p-3 space-y-3"
        // A closing menu returns focus to its trigger and would dismiss the popover it just opened.
        onFocusOutside={(event) => event.preventDefault()}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <GitPullRequestArrow className="size-3.5 text-muted-foreground shrink-0" />
            <span>{action.label}</span>
          </div>
          {strippedHead ? (
            <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="min-w-0 truncate font-mono text-[10.5px]" title={strippedHead}>
                {strippedHead}
              </span>
              <ArrowRight className="size-3 shrink-0 opacity-70" aria-hidden="true" />
              <span
                className="shrink-0 max-w-[45%] truncate font-mono text-[10.5px] font-medium text-foreground"
                title={baseLabel}
              >
                {baseLabel || '…'}
              </span>
            </div>
          ) : null}
        </div>

        <div className="space-y-1">
          <div className="text-[11px] font-medium text-muted-foreground">Base branch</div>
          <CreateFromPicker
            key={repoId}
            repoId={repoId}
            repoMap={repoMap}
            worktrees={repoWorktrees}
            value={selectedBase}
            compact
            triggerClassName="w-full max-w-none justify-between"
            onValueChange={handleBaseChange}
            onSetDefault={async (nextBase) => {
              const updated = await updateRepo(
                repoId,
                { worktreeBaseRef: nextBase },
                { hostId: getRepoExecutionHostId(repo) }
              )
              if (!updated) {
                toast.error('Could not update the project default branch. Try again.')
              }
            }}
          />
          {baseSameAsHead ? (
            <p className="text-[11px] text-destructive">
              Base branch must differ from the current branch.
            </p>
          ) : null}
        </div>

        {provider === 'github' ? <PrLabelsField repo={repo} branch={headBranch} /> : null}

        {composer ? (
          <p className="text-[11px] text-muted-foreground">
            {composer.blocked
              ? 'Finish the title and image uploads in the PR form under All changes first.'
              : stacked
                ? 'Uses the title, description and stack from the PR form under All changes.'
                : 'Uses the title and description from the PR form under All changes.'}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-1.5 pt-0.5">
          <Button type="button" variant="ghost" size="xs" onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            size="xs"
            disabled={confirmDisabled}
            onClick={handleConfirm}
            className="px-2.5"
          >
            <GitPullRequestArrow className="size-3" />
            <span className="truncate">
              {baseLabel ? `${action.label} → ${baseLabel}` : action.label}
            </span>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
