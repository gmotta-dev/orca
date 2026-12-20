import React from 'react'
import { getRepoLucideIcon } from '@/components/repo/repo-icon'
import { appearancesFor } from '@/components/repo/RepoMark'
import { useAppStore } from '@/store'
import { repoMarkKey } from '../../../../../../shared/repository/appearance/repo-mark-appearance'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import { useTranslate } from '@/i18n/use-translate'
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
  if (group.icon) {
    const Icon = getRepoLucideIcon(group.icon)
    return React.createElement(Icon, { className: 'size-4 shrink-0', style: { color: colors[0] } })
  }
  return (
    <span aria-hidden className="relative mr-0.5 size-4 shrink-0">
      <span
        className="absolute right-0 top-0 size-3.5 rounded-[3px]"
        style={{ backgroundColor: colors[1] }}
      />
      <span
        className="absolute bottom-0 left-0 size-3.5 rounded-[3px]"
        style={{ backgroundColor: colors[0] }}
      />
    </span>
  )
}

export function GroupRule(props: GroupProps & { count: number }): React.JSX.Element {
  const { count } = props
  const colors = useGroupColors(props)
  const t = useTranslate()
  return (
    <>
      <span
        aria-hidden
        className="mx-1 h-px flex-1 opacity-70"
        style={{
          backgroundImage: `linear-gradient(90deg, ${colors.join(', ')}, var(--border))`
        }}
      />
      <span className="shrink-0 text-xs text-muted-foreground can-hover:group-hover:invisible can-hover:group-has-[button[aria-expanded=true]]:invisible can-hover:group-has-[:focus-visible]:invisible">
        {t('customGroup.projects', '{{count}} projects', {
          count,
          defaultValue_one: '{{count}} project'
        })}
      </span>
    </>
  )
}
