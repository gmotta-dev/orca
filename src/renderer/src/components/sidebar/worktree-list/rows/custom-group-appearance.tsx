import React from 'react'
import { Layers } from 'lucide-react'
import { RepoIconGlyph } from '@/components/repo/repo-icon'
import { appearancesFor } from '@/components/repo/RepoMark'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { repoMarkKey } from '../../../../../../shared/repository/appearance/repo-mark-appearance'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import {
  inkOnRepoColor,
  normalizeRepoBadgeColor
} from '../../../../../../shared/repository/appearance/repo-badge-color'

type GroupProps = {
  group: ProjectGroup
  projects?: readonly Repo[]
  /** Fills the mark with the group's color and inverts the icon. */
  solid?: boolean
}

export function GroupMark({ group, projects, solid = false }: GroupProps): React.JSX.Element {
  const marks = useAppStoreKey('repos', appearancesFor)
  const first = projects?.[0]
  const badgeColor =
    normalizeRepoBadgeColor(group.color) ??
    (first && normalizeRepoBadgeColor(marks.get(repoMarkKey(first))?.color ?? first.badgeColor))
  const fill = badgeColor ?? 'var(--muted-foreground)'
  const color = !solid ? fill : badgeColor ? inkOnRepoColor(badgeColor) : 'var(--background)'
  return (
    <span className="custom-project-mark" style={solid ? { color, background: fill } : { color }}>
      {group.icon ? (
        <RepoIconGlyph
          repoIcon={
            group.icon.startsWith('data:image/png;base64,')
              ? { type: 'image', src: group.icon, source: 'upload' }
              : { type: 'lucide', name: group.icon }
          }
          color={color}
          className="size-4 shrink-0"
          iconClassName="size-4"
        />
      ) : (
        <Layers className="size-4" />
      )}
    </span>
  )
}
