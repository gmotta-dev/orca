import React, { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { GitHubLabelColorDot } from '@/components/github/github-label-chip'
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { cn } from '@/lib/class-names'
import { useRepoLabels } from '@/lib/work-items/github/useGitHubRepoMetadata'
import { resolveRepoSlug } from '@/lib/workspace/catalog/repo-slug-index'
import { hostedReviewRepoOwnerTarget } from '@/store/slices/hosted-review/hosted-review-cache-state'
import type { GitHubRepositoryIdentity } from '../../shared/github/repositories/repository-identity'
import { getGitHubLabelColor } from '../../shared/github/work-items/label-colors'
import type { Repo } from '../../shared/repository/repo-types'

type OriginLookup = { repo: Repo; origin: GitHubRepositoryIdentity | null }

function originFromSlug(slug: string | null): GitHubRepositoryIdentity | null {
  const parts = slug?.split('/') ?? []
  const [owner, repo] = parts.slice(-2)
  return owner && repo ? { owner, repo, ...(parts.length === 3 ? { host: parts[0] } : {}) } : null
}

/** PRs open on origin, so labels come from there rather than the project's issue source. */
export function usePrOrigin(repo: Repo, active: boolean): OriginLookup | null {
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

export type PrLabelOptions = {
  names: readonly string[]
  colorOf: (name: string) => string | undefined
  emptyMessage: string
}

/** `origin` is undefined while it is still being looked up, and null when there is none. */
export function usePrLabelOptions(
  repo: Repo,
  origin: GitHubRepositoryIdentity | null | undefined
): PrLabelOptions {
  const labels = useRepoLabels(origin ? repo.path : null, origin ? repo.id : null, {
    target: hostedReviewRepoOwnerTarget(repo),
    ownerRepo: origin ?? null,
    wakeWslDistro: true
  })
  const emptyMessage =
    origin === undefined || labels.loading
      ? 'Loading labels…'
      : !origin || labels.error
        ? (labels.error ?? 'Could not load labels from GitHub.')
        : labels.data.length === 0
          ? 'No labels available in this repository.'
          : 'No matching labels.'
  return {
    names: labels.data,
    colorOf: (name) => getGitHubLabelColor(labels.labelColors, name),
    emptyMessage
  }
}

export function PrLabelCommand({
  listId,
  options,
  selected,
  disabled,
  onToggle
}: {
  listId?: string
  options: PrLabelOptions
  selected: readonly string[]
  disabled?: boolean
  onToggle: (name: string) => void
}): React.JSX.Element {
  return (
    <Command>
      <CommandInput placeholder="Search labels…" />
      <CommandList id={listId} className="max-h-60">
        <CommandEmpty>{options.emptyMessage}</CommandEmpty>
        {options.names.map((name) => (
          <CommandItem
            key={name}
            value={name}
            disabled={disabled}
            onSelect={() => onToggle(name)}
            className="text-xs"
          >
            <Check
              className={cn(
                'size-3 shrink-0',
                selected.includes(name) ? 'opacity-100' : 'opacity-0'
              )}
            />
            <GitHubLabelColorDot color={options.colorOf(name)} />
            <span className="min-w-0 truncate">{name}</span>
          </CommandItem>
        ))}
      </CommandList>
    </Command>
  )
}
