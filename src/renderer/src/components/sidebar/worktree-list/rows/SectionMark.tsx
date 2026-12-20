import React from 'react'
import { cn } from '@/lib/class-names'
import { RepoIconGlyph } from '@/components/repo/repo-icon'
import { RepoMark } from '@/components/repo/RepoMark'
import type { GroupHeaderRow } from '../../../../../../shared/sidebar-list/row-types'
import type { getSidebarHeaderVisual } from './header-visuals'

export function SectionMark({
  row,
  color,
  visual
}: {
  row: GroupHeaderRow
  color: string | undefined
  visual: ReturnType<typeof getSidebarHeaderVisual>
}): React.JSX.Element {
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
        <RepoIconGlyph repoIcon={row.repo.repoIcon} className="size-4" iconClassName="size-3.5" />
      ) : (
        <visual.icon className="size-3" />
      )}
    </div>
  )
}
