import type React from 'react'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import { PINNED_GROUP_KEY } from '../../../../../../shared/sidebar-list/sections/group-keys'
import type { WorktreeGroupBy } from '../../../../../../shared/sidebar-list/row-types'
import type { RenderRow } from '../listing/render-row'
import {
  getProjectGroupHeaderPaddingLeft,
  PINNED_SECTION_HEADER_PADDING_LEFT,
  WORKTREE_SECTION_HEADER_PADDING_LEFT
} from './indentation'

export function getCustomProjectBoxHeaderConfig(
  customCardStyle: boolean | undefined,
  groupBy: WorktreeGroupBy,
  row: Extract<RenderRow, { type: 'header' }>,
  repoHeaderColor: string | undefined
): {
  group: ProjectGroup | null
  enabled: boolean
  style: React.CSSProperties
} {
  const isPinned = row.key === PINNED_GROUP_KEY
  const isProject = groupBy === 'repo' && (row.repo !== undefined || row.projectGroup !== undefined)
  const custom = Boolean(customCardStyle && !isPinned && isProject)
  const enabled = custom && !!row.repo
  const group =
    custom && !row.repo && row.projectGroup && 'createdFrom' in row.projectGroup
      ? row.projectGroup
      : null
  const defaultPaddingLeft = isProject
    ? getProjectGroupHeaderPaddingLeft(row.projectGroupDepth ?? 0)
    : isPinned
      ? PINNED_SECTION_HEADER_PADDING_LEFT
      : WORKTREE_SECTION_HEADER_PADDING_LEFT
  const style: React.CSSProperties = {
    paddingLeft: enabled || group ? 8 : defaultPaddingLeft,
    ...(enabled && repoHeaderColor ? { '--proj-tint': repoHeaderColor } : {})
  }
  return { group, enabled, style }
}

export function resolveCustomCollapsedDot(
  customHasThreads: boolean,
  customThreadsCollapsed: boolean,
  liveWork: string | null | undefined,
  agents: readonly { state: string }[]
): 'working' | 'ready' | null {
  if (!customHasThreads || !customThreadsCollapsed) {
    return null
  }
  if (
    liveWork === 'working' ||
    liveWork === 'monitoring' ||
    agents.some((a) => a.state === 'working')
  ) {
    return 'working'
  }
  return agents.length > 0 ? 'ready' : null
}
