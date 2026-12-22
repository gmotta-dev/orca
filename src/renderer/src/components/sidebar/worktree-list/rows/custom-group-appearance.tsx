import React from 'react'
import { Layers } from 'lucide-react'
import { RepoIconGlyph } from '@/components/repo/repo-icon'
import { appearancesFor } from '@/components/repo/RepoMark'
import { useAppStore } from '@/store'
import { repoMarkKey } from '../../../../../../shared/repository/appearance/repo-mark-appearance'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import { normalizeRepoBadgeColor } from '../../../../../../shared/repository/appearance/repo-badge-color'

type GroupProps = { group: ProjectGroup; projects?: readonly Repo[] }

export function GroupMark({ group, projects }: GroupProps): React.JSX.Element {
  const marks = useAppStore((state) => appearancesFor(state.repos))
  const first = projects?.[0]
  const color =
    normalizeRepoBadgeColor(group.color) ??
    (first && normalizeRepoBadgeColor(marks.get(repoMarkKey(first))?.color ?? first.badgeColor)) ??
    'var(--muted-foreground)'
  return (
    <span className="custom-project-mark" style={{ color }}>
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
