import React from 'react'
import { cn } from '@/lib/class-names'
import { RepoIconGlyph } from '@/components/repo/repo-icon'
import { RepoMark, RepoMarkView, useRepoMarkAppearance } from '@/components/repo/RepoMark'
import type { GroupHeaderRow } from '../../../../../../shared/sidebar-list/row-types'
import type { getSidebarHeaderVisual } from './header-visuals'

export function SectionMark({
  row,
  color,
  visual,
  custom = false
}: {
  row: GroupHeaderRow
  color: string | undefined
  custom?: boolean
  visual: ReturnType<typeof getSidebarHeaderVisual>
}): React.JSX.Element {
  if (custom && row.repo) {
    return <CustomProjectMark repo={row.repo} />
  }
  return (
    <div
      className={cn(
        'flex size-4 shrink-0 items-center justify-center rounded-[4px]',
        color ? 'text-muted-foreground' : visual.tone
      )}
    >
      {row.repo && color ? (
        // Same resolved mark as the workspace cards, so auto colors and clash boxes match.
        <RepoMark repo={row.repo} size="md" />
      ) : row.repo ? (
        <RepoIconGlyph repoIcon={row.repo.repoIcon} className="size-4" iconClassName="size-4" />
      ) : (
        <visual.icon className="size-3" />
      )}
    </div>
  )
}

function CustomProjectMark({
  repo
}: {
  repo: NonNullable<GroupHeaderRow['repo']>
}): React.JSX.Element {
  const appearance = useRepoMarkAppearance(repo)
  return (
    <span className="custom-project-mark" style={{ color: appearance.color }}>
      <RepoMarkView appearance={appearance} size="md" />
    </span>
  )
}
