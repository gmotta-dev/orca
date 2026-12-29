import React, { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { useRepoMarkAppearance } from '@/components/repo/RepoMark'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { useTranslate } from '@/i18n/use-translate'
import type { Repo } from '../../shared/repository/repo-types'
import {
  MAX_REPO_ICON_SCALE,
  MIN_REPO_ICON_SCALE,
  withRepoIconScale,
  type RepoIcon
} from '../../shared/repository/appearance/repo-icon'
import { RepoCircleMark } from './RepoCircleMark'
import { useCustomCardStyle } from './use-custom-card-style'

/** Resizes the chosen icon inside its sidebar circle; only the Custom style draws circles. */
export function RepoIconSizeControl({
  repo,
  onSetIcon
}: {
  repo: Repo
  onSetIcon: (icon: RepoIcon) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const custom = useCustomCardStyle()
  const appearance = useRepoMarkAppearance(repo)
  // Holds until the saved icon changes, so the preview does not jump back while it saves.
  const [draft, setDraft] = useState<{ from: RepoIcon; scale: number } | null>(null)
  const icon = repo.repoIcon
  if (!custom || !icon || icon.type === 'letters') {
    return null
  }
  const scale = draft?.from === icon ? draft.scale : (icon.scale ?? 1)
  const percent = `${Math.round(scale * 100)}%`
  const label = t('railIcons.scale', 'Size in the sidebar')
  const save = (next: number): void => {
    setDraft({ from: icon, scale: next })
    onSetIcon(withRepoIconScale(icon, next))
  }
  return (
    <div className="flex items-center gap-3">
      {/* The sidebar's own circle at twice its size, so the proportions are the real ones. */}
      <span className="shrink-0 [zoom:2]">
        <RepoCircleMark appearance={{ ...appearance, icon: withRepoIconScale(icon, scale) }} />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex h-6 items-center gap-1 text-xs">
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{label}</span>
          <span className="tabular-nums">{percent}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={scale === 1}
            aria-label={t('railIcons.resetScale', 'Reset size')}
            onClick={() => save(1)}
          >
            <RotateCcw className="size-3" />
          </Button>
        </div>
        <Slider
          min={MIN_REPO_ICON_SCALE}
          max={MAX_REPO_ICON_SCALE}
          step={0.05}
          value={[scale]}
          thumbLabels={[label]}
          thumbValueLabels={[percent]}
          onValueChange={([next]) => next !== undefined && setDraft({ from: icon, scale: next })}
          onValueCommit={([next]) => next !== undefined && save(next)}
        />
      </div>
    </div>
  )
}
