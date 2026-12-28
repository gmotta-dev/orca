import React, { useId, useState } from 'react'
import { ChevronsUpDown } from 'lucide-react'
import { GitHubLabelChip } from '@/components/github/github-label-chip'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { HostedReviewProvider } from '../../shared/source-control/hosted-review/hosted-review-contracts'
import type { Repo } from '../../shared/repository/repo-types'
import { PrLabelCommand, usePrLabelOptions, usePrOrigin } from './PrLabelPicker'
import { prCreateScope, togglePrLabel, usePrLabels } from './pr-create-options-store'

export function PrLabelsField({
  repo,
  branch,
  disabled
}: {
  repo: Repo
  branch: string
  disabled?: boolean
}): React.JSX.Element {
  const fieldId = useId()
  const listId = useId()
  const [open, setOpen] = useState(false)
  const scope = prCreateScope(repo, branch)
  const selected = usePrLabels(scope)
  const active = open || selected.length > 0
  const lookup = usePrOrigin(repo, active)
  const options = usePrLabelOptions(repo, active ? lookup?.origin : null)

  return (
    <div className="space-y-1.5">
      <Label htmlFor={fieldId} className="text-[11px] font-medium text-muted-foreground">
        Labels
      </Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            id={fieldId}
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            disabled={disabled}
            className="flex min-h-8 w-full min-w-0 items-center gap-1 rounded-md border border-input bg-transparent px-2 py-1 text-left text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
          >
            <span className="flex min-w-0 flex-1 flex-wrap gap-1">
              {selected.length === 0 ? (
                <span className="text-muted-foreground">Add labels</span>
              ) : (
                selected.map((name) => (
                  <GitHubLabelChip
                    key={name}
                    name={name}
                    color={options.colorOf(name)}
                    className="max-w-full break-all"
                  />
                ))
              )}
            </span>
            <ChevronsUpDown className="size-3 shrink-0 opacity-60" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[var(--radix-popover-trigger-width)] min-w-[14rem] p-0"
        >
          <PrLabelCommand
            listId={listId}
            options={options}
            selected={selected}
            onToggle={(name) => togglePrLabel(scope, name)}
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}

export function ChecksPrLabelsField({
  model,
  branch
}: {
  model: {
    repo: Repo | null | undefined
    hostedReviewCreateProvider: HostedReviewProvider
    isCreatingPr: boolean
    prGenerating: boolean
  }
  branch: string
}): React.JSX.Element | null {
  return model.repo && model.hostedReviewCreateProvider === 'github' ? (
    <PrLabelsField
      repo={model.repo}
      branch={branch}
      disabled={model.isCreatingPr || model.prGenerating}
    />
  ) : null
}
