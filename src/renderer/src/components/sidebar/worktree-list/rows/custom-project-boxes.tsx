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
  groupRail: boolean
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
  const depth = row.projectGroupDepth ?? 0
  const nestedIndent = (enabled || group) && depth > 0 ? Math.min(depth, 3) * 14 : 0
  const style: React.CSSProperties = {
    paddingLeft: enabled || group ? 8 : defaultPaddingLeft,
    ...(nestedIndent > 0
      ? { marginLeft: 6 + nestedIndent, width: `calc(100% - ${12 + nestedIndent}px)` }
      : {}),
    ...(enabled && repoHeaderColor ? { '--proj-tint': repoHeaderColor } : {})
  }
  return { group, enabled, groupRail: Boolean((enabled || group) && depth > 0), style }
}

export function getSectionHeaderTitleClass(
  flat: boolean,
  isGroup: boolean,
  isPinnedHeader: boolean
): string {
  if (flat) {
    return isGroup ? 'text-[12.5px] font-medium' : 'text-xs font-medium'
  }
  return isPinnedHeader
    ? 'text-[13px] font-medium text-muted-foreground'
    : 'text-[13px] font-semibold'
}

export type CustomProjectTreeRowInfo = {
  isFirst: boolean
  isLast: boolean
  depth: number
}

export function getCustomProjectTreeRowInfo(
  rows: readonly RenderRow[],
  index: number
): CustomProjectTreeRowInfo | null {
  let header: Extract<RenderRow, { type: 'header' }> | null = null
  for (let i = index - 1; i >= 0; i -= 1) {
    const candidate = rows[i]
    if (candidate.type === 'host-header') {
      return null
    }
    if (candidate.type === 'header') {
      header = candidate
      break
    }
  }
  if (!header?.repo || header.key === PINNED_GROUP_KEY) {
    return null
  }
  const prev = rows[index - 1]
  const next = rows[index + 1]
  return {
    isFirst: prev?.type === 'header',
    isLast: !next || next.type === 'header' || next.type === 'host-header',
    depth: header.projectGroupDepth ?? 0
  }
}

export type CustomWorktreeStatusDot = 'working' | 'needs' | 'done' | 'idle' | 'none'

export function resolveCustomWorktreeDot(
  custom: boolean,
  liveWork: string | null | undefined,
  ownAttention: 'needs' | 'failed' | null | undefined,
  unread: boolean,
  agents: readonly { state: string }[]
): CustomWorktreeStatusDot | null {
  if (!custom) {
    return null
  }
  if (
    liveWork === 'working' ||
    liveWork === 'monitoring' ||
    agents.some((a) => a.state === 'working')
  ) {
    return 'working'
  }
  if (
    ownAttention === 'needs' ||
    ownAttention === 'failed' ||
    agents.some((a) => a.state === 'blocked' || a.state === 'waiting')
  ) {
    return 'needs'
  }
  if (unread) {
    return 'done'
  }
  return agents.length > 0 ? 'idle' : 'none'
}
