import React from 'react'
import { Layers } from 'lucide-react'
import { RepoIconGlyph } from '@/components/repo/repo-icon'
import { appearancesFor, RepoMarkView, useRepoMarkAppearance } from '@/components/repo/RepoMark'
import { useAppStore } from '@/store'
import { repoMarkKey } from '../../../../../../shared/repository/appearance/repo-mark-appearance'
import type { GroupHeaderRow } from '../../../../../../shared/sidebar-list/row-types'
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
    <span className="custom-group-mark" style={{ color }}>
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

export function GroupHeaderTrail({
  row,
  collapsed
}: {
  row: GroupHeaderRow
  collapsed: boolean
}): React.JSX.Element {
  const projects = collapsed ? row.projectGroupRepos : undefined
  return (
    <>
      <span aria-hidden className="custom-group-rule" />
      {projects?.length ? <GroupProjectStack projects={projects} /> : null}
    </>
  )
}

function GroupProjectStack({ projects }: { projects: readonly Repo[] }): React.JSX.Element {
  return (
    <span data-custom-group-stack="" aria-hidden className="flex shrink-0 items-center -space-x-1">
      {projects.map((repo) => (
        <GroupStackMark key={repoMarkKey(repo)} repo={repo} />
      ))}
    </span>
  )
}

function GroupStackMark({ repo }: { repo: Repo }): React.JSX.Element {
  const appearance = useRepoMarkAppearance(repo)
  return (
    <span className="custom-group-stack-mark" style={{ color: appearance.color }}>
      <RepoMarkView appearance={appearance} />
    </span>
  )
}
