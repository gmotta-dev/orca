import type { LayoutSizes } from '../../layout/sidebar-layout'
import type { LineageRowFrame } from '../listing/lineage-row-projection'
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

type HeaderRow = Extract<RenderRow, { type: 'header' }>

// Keep in sync with the topSpacing class and [data-custom-group-header] in main.css.
const GROUP_HEADER_HEIGHT = 30
const GROUP_EXTRA_TOP_GAP = 10
const GROUP_BOTTOM_GAP = 3

export function customGroupHeaderHeight(row: HeaderRow): number | null {
  return getCustomHeaderGroup(row) ? GROUP_HEADER_HEIGHT : null
}

export function customHeaderSpacing(
  row: HeaderRow,
  next: RenderRow | undefined,
  sizes: LayoutSizes
): { before: number; after: number } {
  return getCustomHeaderGroup(row)
    ? {
        before: sizes.before + GROUP_EXTRA_TOP_GAP,
        after: next?.type === 'header' ? GROUP_BOTTOM_GAP : sizes.first
      }
    : { before: sizes.before, after: sizes.first }
}

function getCustomHeaderGroup(row: HeaderRow): ProjectGroup | null {
  return row.key !== PINNED_GROUP_KEY &&
    !row.repo &&
    row.projectGroup &&
    'createdFrom' in row.projectGroup
    ? row.projectGroup
    : null
}

export function getCustomProjectBoxHeaderConfig(
  customCardStyle: boolean | undefined,
  groupBy: WorktreeGroupBy,
  row: Extract<RenderRow, { type: 'header' }>
): {
  group: ProjectGroup | null
  enabled: boolean
  groupRail: boolean
  topSpacing: string
  shape: string
  style: React.CSSProperties
} {
  const isPinned = row.key === PINNED_GROUP_KEY
  const isProject = groupBy === 'repo' && (row.repo !== undefined || row.projectGroup !== undefined)
  const custom = Boolean(customCardStyle && !isPinned && isProject)
  const enabled = custom && !!row.repo
  const group = custom ? getCustomHeaderGroup(row) : null
  const defaultPaddingLeft = isProject
    ? getProjectGroupHeaderPaddingLeft(row.projectGroupDepth ?? 0)
    : isPinned
      ? PINNED_SECTION_HEADER_PADDING_LEFT
      : WORKTREE_SECTION_HEADER_PADDING_LEFT
  const depth = row.projectGroupDepth ?? 0
  const nestedIndent = (enabled || group) && depth > 0 ? Math.min(depth, 3) * 14 : 0
  const style: React.CSSProperties = {
    paddingLeft: group ? 0 : enabled ? 'var(--sl-project-pad, 4px)' : defaultPaddingLeft,
    ...(nestedIndent > 0
      ? { marginLeft: 6 + nestedIndent, width: `calc(100% - ${12 + nestedIndent}px)` }
      : {})
  }
  return {
    group,
    enabled,
    groupRail: Boolean((enabled || group) && depth > 0),
    topSpacing: group
      ? 'pt-[calc(var(--sl-project-gap,8px)+10px)]'
      : enabled
        ? 'pt-[var(--sl-project-gap,8px)]'
        : 'pt-1',
    shape: group
      ? 'mx-1.5 w-[calc(100%-0.75rem)] h-7.5 rounded-md'
      : enabled
        ? 'mx-1.5 w-[calc(100%-0.75rem)] h-9 rounded-full'
        : 'h-7 w-full',
    style
  }
}

export function getSectionHeaderTitleClass(flat: boolean, isPinnedHeader: boolean): string {
  if (flat) {
    return 'text-[13px] font-semibold'
  }
  return isPinnedHeader
    ? 'text-[13px] font-medium text-muted-foreground'
    : 'text-[13px] font-semibold'
}

export type CustomProjectTreeRowInfo = {
  isFirst: boolean
  isLast: boolean
  depth: number
  childFirst: boolean
  style: React.CSSProperties
  rails: number[]
}

export function getCustomProjectTreeRowInfo(
  rows: readonly RenderRow[],
  index: number,
  frames: readonly LineageRowFrame[],
  sizes?: LayoutSizes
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
  const frame = frames[index]
  const next = rows[frames[frame.root].end + 1]
  const depth = header.projectGroupDepth ?? 0
  const projectLine =
    (sizes ? 6 + sizes.projectPad + Math.round(sizes.mark / 2) : 24) + Math.min(depth, 3) * 14
  const isLastRoot = !next || next.type === 'header' || next.type === 'host-header'
  const ancestors: number[] = []
  for (let parent = frame.parent; parent !== null; parent = frames[parent].parent) {
    ancestors.push(parent)
  }
  const center = sizes ? sizes.pad + 2 + sizes.dot / 2 : 13
  const childCenter = sizes ? sizes.childPad + 2 + sizes.dot / 2 : center
  const indent = Math.max(sizes?.indent ?? 27, center + 6, childCenter + 6)
  const lineAt = (level: number) =>
    level === 0
      ? projectLine
      : projectLine + 14 + (level === 1 ? center : childCenter) + (level - 1) * indent
  const isLast = (item: number) => {
    const parent = frames[item].parent
    return parent === null ? isLastRoot : frames[item].end === frames[parent].end
  }
  const rails = ancestors.flatMap((item, i) =>
    isLast(item) ? [] : [lineAt(ancestors.length - i - 1)]
  )
  const inset = projectLine + 14 + ancestors.length * indent
  const lineLeft = lineAt(ancestors.length)
  const style = {
    paddingLeft: inset,
    '--tree-width': `${inset - lineLeft - 3}px`,
    '--custom-tree-line-left': `${lineLeft}px`
  }
  return {
    isFirst: prev?.type === 'header',
    isLast: isLast(index),
    childFirst: frame.parent === index - 1,
    style,
    rails,
    depth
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
