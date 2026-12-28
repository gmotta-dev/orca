import React, { useEffect, useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { GitHubLabelChip } from '@/components/github/github-label-chip'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { parseGitHubItemRepository } from '../../shared/github/work-items/work-item-target'
import type { Repo } from '../../shared/repository/repo-types'
import { PrLabelCommand, usePrLabelOptions } from './PrLabelPicker'
import { readPrLabelsFromGitHub, updatePrLabels, type PrLabel } from './pr-label-apply'

/** Last known labels per PR, so returning to a workspace does not flash an empty row. */
const labelsByReviewUrl = new Map<string, PrLabel[]>()

function PrLabelEditor({
  repo,
  url,
  labels,
  pending,
  onToggle
}: {
  repo: Repo
  url: string
  labels: readonly PrLabel[]
  pending: boolean
  onToggle: (name: string, color: string | undefined) => void
}): React.JSX.Element {
  const origin = useMemo(() => parseGitHubItemRepository(url), [url])
  const options = usePrLabelOptions(repo, origin)
  return (
    <PrLabelCommand
      options={options}
      selected={labels.map((label) => label.name)}
      disabled={pending}
      onToggle={(name) => onToggle(name, options.colorOf(name))}
    />
  )
}

/** The open PR's labels. Mount with the PR's URL as its key. */
export function PrLabelsRow({
  repo,
  review,
  paused
}: {
  repo: Repo
  review: { number: number; url: string; updatedAt?: string }
  /** Holds the read back until a manual refresh ends. */
  paused: boolean
}): React.JSX.Element {
  const { number, url, updatedAt } = review
  const [labels, setLabels] = useState<PrLabel[] | null>(() => labelsByReviewUrl.get(url) ?? null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)

  const commit = (next: PrLabel[]): void => {
    labelsByReviewUrl.set(url, next)
    setLabels(next)
  }

  useEffect(() => {
    // A read that overlaps an edit could bring back the labels from before it.
    if (paused || pending) {
      return
    }
    let stale = false
    void readPrLabelsFromGitHub(repo, { number, url }).then(
      (next) => {
        if (!stale) {
          labelsByReviewUrl.set(url, next)
          setLabels(next)
          setFailed(false)
        }
      },
      (error: unknown) => {
        console.warn('[Checks] Reading PR labels failed', error)
        if (!stale) {
          setFailed(true)
        }
      }
    )
    return () => {
      stale = true
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `repo` is replaced on unrelated catalog updates.
  }, [repo.id, number, url, updatedAt, paused, pending])

  const toggle = async (name: string, color: string | undefined): Promise<void> => {
    if (!labels || pending) {
      return
    }
    const previous = labels
    const removing = previous.some((label) => label.name === name)
    commit(
      removing ? previous.filter((label) => label.name !== name) : [...previous, { name, color }]
    )
    setPending(true)
    try {
      await updatePrLabels(
        repo,
        { number, url },
        removing ? { removeLabels: [name] } : { addLabels: [name] }
      )
    } catch (error) {
      commit(previous)
      toast.error(`Could not ${removing ? 'remove' : 'add'} the label "${name}"`, {
        description: readIpcErrorDetail(error)
      })
    }
    setPending(false)
  }

  return (
    <div className="flex min-h-5 flex-wrap items-center gap-1">
      {labels?.map((label) => (
        <GitHubLabelChip
          key={label.name}
          name={label.name}
          color={label.color}
          className="max-w-full break-all"
        />
      ))}
      {!labels && failed ? (
        <span className="text-2xs text-muted-foreground">Labels unavailable</span>
      ) : (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={!labels}
              aria-label="Edit labels"
              className="h-5 gap-1 rounded-full px-1.5 text-3xs text-muted-foreground hover:text-foreground"
            >
              <Plus className="size-3" />
              Label
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-60 p-0">
            {open && labels ? (
              <PrLabelEditor
                repo={repo}
                url={url}
                labels={labels}
                pending={pending}
                onToggle={(name, color) => void toggle(name, color)}
              />
            ) : null}
          </PopoverContent>
        </Popover>
      )}
    </div>
  )
}
