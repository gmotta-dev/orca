import React, { useEffect, useMemo, useState } from 'react'
import { ArrowRight, GitPullRequestArrow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { CreateFromPicker } from '@/components/repo/CreateFromPicker'
import { useRepoMap } from '@/store/repos/use-repository-catalog'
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
import { toast } from 'sonner'

type CreatePrBasePopoverProps = {
  action: PrimaryAction
  repoId: string
  headBranch: string
  defaultBaseRef: string | null
  onConfirm: (baseRef: string) => void
}

/**
 * Confirmation popover for the Source Control header Create PR button so unattended
 * PR creation always shows and lets the user pick the target base branch first.
 */
export function CreatePrBasePopover({
  action,
  repoId,
  headBranch,
  defaultBaseRef,
  onConfirm
}: CreatePrBasePopoverProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [selectedBase, setSelectedBase] = useState<string>(defaultBaseRef ?? '')
  const repoMap = useRepoMap()
  const repo = repoMap.get(repoId)
  const repoWorktrees = useWorktreesForRepo(repoId)
  const updateRepo = appStoreActions.updateRepo

  useEffect(() => {
    if (open) {
      setSelectedBase(defaultBaseRef ?? '')
    }
  }, [open, defaultBaseRef])

  const effectiveSelected = selectedBase.trim() || defaultBaseRef?.trim() || ''
  const strippedHead = useMemo(() => normalizeHostedReviewHeadRef(headBranch), [headBranch])
  const baseLabel = useMemo(
    () => (effectiveSelected ? hostedReviewBaseLabel(effectiveSelected) : ''),
    [effectiveSelected]
  )
  const baseSameAsHead = useMemo(
    () => Boolean(effectiveSelected && hostedReviewBaseMatchesHead(effectiveSelected, headBranch)),
    [effectiveSelected, headBranch]
  )
  const confirmDisabled = action.disabled || !effectiveSelected || baseSameAsHead

  const handleConfirm = (): void => {
    if (confirmDisabled) {
      return
    }
    setOpen(false)
    onConfirm(effectiveSelected)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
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
      <PopoverContent align="end" sideOffset={6} className="w-72 p-3 space-y-3">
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
            triggerClassName="w-full justify-between"
            onValueChange={(nextBase) => setSelectedBase(nextBase)}
            onSetDefault={async (nextBase) => {
              const updated = await updateRepo(
                repoId,
                { worktreeBaseRef: nextBase },
                repo ? { hostId: getRepoExecutionHostId(repo) } : undefined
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

        <div className="flex items-center justify-end gap-1.5 pt-0.5">
          <Button type="button" variant="ghost" size="xs" onClick={() => setOpen(false)}>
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
