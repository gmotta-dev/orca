import React, { useEffect, useId, useState } from 'react'
import { Check, ChevronsUpDown } from 'lucide-react'
import { GitHubLabelChip, GitHubLabelColorDot } from '@/components/github/github-label-chip'
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/class-names'
import { useRepoLabels } from '@/lib/work-items/github/useGitHubRepoMetadata'
import { resolveRepoSlug } from '@/lib/workspace/catalog/repo-slug-index'
import { hostedReviewRepoOwnerTarget } from '@/store/slices/hosted-review/hosted-review-cache-state'
import type { GitHubRepositoryIdentity } from '../../shared/github/repositories/repository-identity'
import { getGitHubLabelColor } from '../../shared/github/work-items/label-colors'
import type { HostedReviewProvider } from '../../shared/source-control/hosted-review/hosted-review-contracts'
import type { Repo } from '../../shared/repository/repo-types'
import { prCreateScope, togglePrLabel, usePrLabels } from './pr-create-options-store'

type OriginLookup = { repo: Repo; origin: GitHubRepositoryIdentity | null }

function originFromSlug(slug: string | null): GitHubRepositoryIdentity | null {
  const parts = slug?.split('/') ?? []
  const [owner, repo] = parts.slice(-2)
  return owner && repo ? { owner, repo, ...(parts.length === 3 ? { host: parts[0] } : {}) } : null
}

/** PRs open on origin, so labels come from there rather than the project's issue source. */
function usePrOrigin(repo: Repo, active: boolean): OriginLookup | null {
  const [lookup, setLookup] = useState<OriginLookup | null>(null)
  useEffect(() => {
    if (!active) {
      return
    }
    let stale = false
    void resolveRepoSlug(repo).then((slug) => {
      if (!stale) {
        setLookup({ repo, origin: originFromSlug(slug) })
      }
    })
    return () => {
      stale = true
    }
  }, [active, repo])
  return lookup?.repo === repo ? lookup : null
}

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
  const origin = active ? (lookup?.origin ?? null) : null
  const labels = useRepoLabels(origin ? repo.path : null, origin ? repo.id : null, {
    target: hostedReviewRepoOwnerTarget(repo),
    ownerRepo: origin,
    wakeWslDistro: true
  })
  const emptyMessage =
    !lookup || labels.loading
      ? 'Loading labels…'
      : !origin || labels.error
        ? (labels.error ?? 'Could not load labels from GitHub.')
        : labels.data.length === 0
          ? 'No labels available in this repository.'
          : 'No matching labels.'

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
                    color={getGitHubLabelColor(labels.labelColors, name)}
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
          <Command>
            <CommandInput placeholder="Search labels…" />
            <CommandList id={listId} className="max-h-60">
              <CommandEmpty>{emptyMessage}</CommandEmpty>
              {labels.data.map((name) => (
                <CommandItem
                  key={name}
                  value={name}
                  onSelect={() => togglePrLabel(scope, name)}
                  className="text-xs"
                >
                  <Check
                    className={cn(
                      'size-3 shrink-0',
                      selected.includes(name) ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  <GitHubLabelColorDot color={getGitHubLabelColor(labels.labelColors, name)} />
                  <span className="min-w-0 truncate">{name}</span>
                </CommandItem>
              ))}
            </CommandList>
          </Command>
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
