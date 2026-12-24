import React from 'react'
import { RepoMarkView, useRepoMarkAppearance } from '@/components/repo/RepoMark'
import type { GroupHeaderRow } from '../../../../../../shared/sidebar-list/row-types'
import type { getSidebarHeaderVisual } from './header-visuals'
import { SectionHeaderIcon } from './SectionHeaderIcon'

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
  return <SectionHeaderIcon repo={row.repo} showsRepoColor={Boolean(color)} visual={visual} />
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
