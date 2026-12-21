import React from 'react'
import { Layers } from 'lucide-react'
import { RepoIconGlyph } from '@/components/repo/repo-icon'
import { appearancesFor } from '@/components/repo/RepoMark'
import { useAppStore } from '@/store'
import { repoMarkKey } from '../../../../../../shared/repository/appearance/repo-mark-appearance'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { RenderRow } from '../listing/render-row'
import type { SectionHeaderRowContext } from './section-header-row-context'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import { normalizeRepoBadgeColor } from '../../../../../../shared/repository/appearance/repo-badge-color'

type Colors = readonly [string, string]

type GroupProps = { group: ProjectGroup; projects?: readonly Repo[] }
function useGroupColors({ group, projects }: GroupProps): Colors {
  const marks = useAppStore((state) => appearancesFor(state.repos))
  const colors = projects?.map((repo) => marks.get(repoMarkKey(repo))?.color ?? repo.badgeColor)
  const override = normalizeRepoBadgeColor(group.color)
  const first = override ?? normalizeRepoBadgeColor(colors?.[0]) ?? 'var(--muted-foreground)'
  const second = override ? null : normalizeRepoBadgeColor(colors?.[1])
  return [
    first,
    second && second !== first
      ? second
      : `color-mix(in srgb, ${first} 55%, var(--worktree-sidebar))`
  ]
}

export function GroupMark(props: GroupProps): React.JSX.Element {
  const { group } = props
  const colors = useGroupColors(props)
  if (!group.icon) {
    return <Layers className="size-[18px] shrink-0" style={{ color: colors[0] }} />
  }
  return (
    <RepoIconGlyph
      repoIcon={
        group.icon.startsWith('data:image/png;base64,')
          ? { type: 'image', src: group.icon, source: 'upload' }
          : { type: 'lucide', name: group.icon }
      }
      color={colors[0]}
      className="size-[18px] shrink-0"
      iconClassName="size-[18px]"
    />
  )
}

export function FocusableProjectMark({
  row,
  group,
  isPinnedHeader,
  customBoxEnabled,
  label,
  collapseKey,
  isHeaderCollapsed,
  ctx,
  children
}: {
  row: Extract<RenderRow, { type: 'header' }>
  group: ProjectGroup | null
  isPinnedHeader: boolean
  customBoxEnabled: boolean
  label: string
  collapseKey: string
  isHeaderCollapsed: boolean
  ctx: SectionHeaderRowContext
  children: React.ReactNode
}): React.JSX.Element | null {
  if (group) {
    return <GroupMark group={group} projects={row.projectGroupRepos} />
  }
  if (isPinnedHeader) {
    return null
  }
  if (!customBoxEnabled || !ctx.focusProject || (row.projectGroupDepth ?? 0) <= 0) {
    return <>{children}</>
  }
  return (
    <button
      type="button"
      data-repo-header-actions=""
      className="shrink-0 rounded focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={label}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        ctx.focusProject?.(collapseKey)
        if (isHeaderCollapsed) {
          ctx.toggleGroupWithScrollAnchor(collapseKey)
        }
      }}
    >
      {children}
    </button>
  )
}
