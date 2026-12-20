import React from 'react'
import type { VirtualItem } from '@tanstack/react-virtual'
import { cn } from '@/lib/class-names'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { PINNED_GROUP_KEY } from '../../../../../../shared/sidebar-list/sections/group-keys'
import { isActiveSidebarWorkspace } from '../../../../../../shared/sidebar-list/selection/active-workspace'
import type { WorktreeGroupBy } from '../../../../../../shared/sidebar-list/row-types'
import { getWorktreeVirtualRowTransform, shouldUseHeaderTopSpacing } from '../viewport/virtual-rows'
import { getRenderRowKey, type RenderRow } from '../listing/render-row'
import { resolveProjectGroupHeaderColor } from './project-header-color'
import {
  SIDEBAR_TREE_INDENT,
  PROJECT_GROUP_HEADER_INDENT,
  MAX_PROJECT_GROUP_HEADER_DEPTH,
  getProjectGroupHeaderPaddingLeft,
  PINNED_SECTION_HEADER_PADDING_LEFT,
  WORKTREE_SECTION_HEADER_PADDING_LEFT
} from './indentation'

export type CustomProjectBoxRowPosition = {
  style?: React.CSSProperties
  inBox: boolean
  isFirst: boolean
  isLast: boolean
  isSibling: boolean
}

const NOT_IN_CUSTOM_BOX: CustomProjectBoxRowPosition = {
  inBox: false,
  isFirst: false,
  isLast: false,
  isSibling: false
}

export function getCustomProjectBoxRowPadding(
  pos: CustomProjectBoxRowPosition,
  frame: { parent: number | null; end: number; before: number; closing: number; after: number },
  rowIndex: number
): { top: number; bottom: number } {
  if (!pos.inBox) {
    return { top: frame.before, bottom: frame.closing + frame.after }
  }
  const isChild = frame.parent !== null
  // Balance 1px transparent card border and 1px inset project-box border so top, bottom, and sides all show 5px visual gap.
  return {
    top: pos.isFirst ? 4 : isChild ? 2 : 4,
    bottom: pos.isLast ? 5 : isChild || frame.end > rowIndex ? 2 : 4
  }
}

export function getCustomProjectBoxRowPosition(
  {
    renderRows: rows,
    customCardStyle,
    groupBy
  }: { renderRows: readonly RenderRow[]; customCardStyle: boolean; groupBy: WorktreeGroupBy },
  index: number
): CustomProjectBoxRowPosition {
  if (!customCardStyle || groupBy !== 'repo') {
    return NOT_IN_CUSTOM_BOX
  }
  let inBox = false
  let folderGroup = false
  for (let i = index - 1; i >= 0; i -= 1) {
    const candidate = rows[i]
    if (candidate?.type === 'host-header') {
      return NOT_IN_CUSTOM_BOX
    }
    if (candidate?.type === 'header') {
      folderGroup = !!candidate.projectGroup && !candidate.repo
      inBox = candidate.key !== PINNED_GROUP_KEY && candidate.repo !== undefined
      break
    }
  }
  const row = rows[index]
  if (!inBox) {
    if (folderGroup && (row?.type === 'folder-workspace' || row?.type === 'item')) {
      const parentDepth =
        row.type === 'folder-workspace' && row.projectGroup.createdFrom === 'folder-scan'
          ? row.groupDepth - 1
          : row.groupDepth
      return {
        ...NOT_IN_CUSTOM_BOX,
        style: {
          marginLeft:
            groupInset(row.groupDepth) -
            Math.min(parentDepth, MAX_PROJECT_GROUP_HEADER_DEPTH) * PROJECT_GROUP_HEADER_INDENT
        }
      }
    }
    return NOT_IN_CUSTOM_BOX
  }
  const prevRow = index > 0 ? rows[index - 1] : undefined
  const nextRow = index + 1 < rows.length ? rows[index + 1] : undefined
  const isChild = (row?.type === 'item' || row?.type === 'folder-workspace') && row.depth > 0
  const isFirst = prevRow?.type === 'header'
  const isSibling = !isChild && (prevRow?.type === 'item' || prevRow?.type === 'folder-workspace')
  const isLast = !nextRow || nextRow.type === 'host-header' || nextRow.type === 'header'
  const depth = row?.type === 'item' || row?.type === 'folder-workspace' ? row.groupDepth : 0
  const contentInset = Math.min(depth, MAX_PROJECT_GROUP_HEADER_DEPTH) * PROJECT_GROUP_HEADER_INDENT
  const style = {
    marginLeft: groupInset(depth) - contentInset,
    '--project-content-inset': `${contentInset}px`
  }
  return { inBox, isFirst, isLast, isSibling, style }
}

function groupInset(depth = 0): number {
  return Math.min(depth, MAX_PROJECT_GROUP_HEADER_DEPTH) * SIDEBAR_TREE_INDENT
}

function renderGroupGuides(
  rows: readonly RenderRow[],
  items: readonly VirtualItem[]
): React.JSX.Element[] {
  const guides: React.JSX.Element[] = []
  const visible = new Map(items.map((item) => [item.index, item]))
  const first = items[0]!
  const last = items.at(-1)!
  const starts: number[] = []
  for (const [index, row] of rows.entries()) {
    if (row.type === 'host-header') {
      starts.length = 0
      continue
    }
    const folder = row.type === 'folder-workspace' && row.depth === 0
    if (row.type !== 'header' && !folder) {
      continue
    }
    const depth = row.type === 'header' ? (row.projectGroupDepth ?? 0) : row.groupDepth
    if (index > last.index && !depth) {
      break
    }
    starts.length = Math.min(depth, starts.length)
    const item = visible.get(index)
    const start = starts[depth - 1]
    if (
      start !== undefined &&
      depth <= MAX_PROJECT_GROUP_HEADER_DEPTH &&
      (item || index > last.index)
    ) {
      const end = item ? (folder ? item.start + 16 : item.end - 16) : last.end
      if (end > start) {
        guides.push(
          <div
            key={`guide:${index}`}
            aria-hidden="true"
            className={cn(
              'absolute pointer-events-none border-l border-worktree-sidebar-foreground/30',
              item && 'rounded-bl-lg border-b'
            )}
            style={{ left: 6 + groupInset(depth - 1), top: start, height: end - start, width: 13 }}
          />
        )
      }
      starts[depth - 1] = item ? end - 8 : last.end
    }
    if (row.type === 'header' && row.projectGroup && !row.repo && index <= last.index) {
      starts[depth] = item?.end ?? first.start
    }
  }
  return guides
}

export function renderProjectBoxBackdrops(
  args: {
    customCardStyle: boolean
    groupBy: WorktreeGroupBy
    renderRows: readonly RenderRow[]
    firstHeaderIndex: number
    activeWorktreeId: string | null
    activeWorkspaceExecutionHostId: ExecutionHostId | null
  },
  virtualItems: readonly VirtualItem[]
): React.JSX.Element[] | null {
  if (!args.customCardStyle || args.groupBy !== 'repo' || virtualItems.length === 0) {
    return null
  }
  const boxes = renderGroupGuides(args.renderRows, virtualItems)
  const rows = args.renderRows
  let i = 0
  while (i < rows.length) {
    const row = rows[i]
    const isProjectHeader =
      row?.type === 'header' && row.key !== PINNED_GROUP_KEY && row.repo !== undefined
    if (!isProjectHeader) {
      i += 1
      continue
    }
    const start = i
    let end = start
    for (let j = start + 1; j < rows.length; j += 1) {
      const candidate = rows[j]
      if (candidate?.type === 'host-header' || candidate?.type === 'header') {
        break
      }
      end = j
    }
    let first: VirtualItem | null = null
    let last: VirtualItem | null = null
    for (const vItem of virtualItems) {
      if (vItem.index < start) {
        continue
      }
      if (vItem.index > end) {
        break
      }
      if (!first) {
        first = vItem
      }
      last = vItem
    }
    if (first && last) {
      const includesTop = first.index === start
      const includesBottom = last.index === end
      const topSpacing =
        includesTop &&
        shouldUseHeaderTopSpacing({
          rows,
          index: start,
          firstHeaderIndex: args.firstHeaderIndex
        })
          ? 8
          : 0
      const top = first.start + topSpacing
      const height = Math.max(0, last.end - top)
      let hasActive = false
      for (let k = start + 1; k <= end; k += 1) {
        const member = rows[k]
        if (
          member?.type === 'item' &&
          isActiveSidebarWorkspace(member.worktree, {
            worktreeId: args.activeWorktreeId,
            hostId: args.activeWorkspaceExecutionHostId
          })
        ) {
          hasActive = true
          break
        }
      }
      const tint = resolveProjectGroupHeaderColor({
        groupBy: args.groupBy,
        headerKey: row.key,
        badgeColor: row.repo?.badgeColor
      })
      const shapeClass = cn(
        'pointer-events-none absolute left-1.5 right-1.5 top-0',
        includesTop && 'rounded-t-[5px]',
        includesBottom && 'rounded-b-[5px]'
      )
      const boxStyle = {
        marginLeft: groupInset(row.projectGroupDepth),
        height,
        transform: getWorktreeVirtualRowTransform(top, 0),
        ...(tint ? { '--proj-tint': tint } : {})
      }
      boxes.push(
        <React.Fragment key={`project-box:${getRenderRowKey(row)}`}>
          <div
            aria-hidden="true"
            data-worktree-project-box=""
            data-has-active={hasActive ? 'true' : undefined}
            className={shapeClass}
            style={boxStyle}
          />
          <div
            aria-hidden="true"
            data-worktree-project-box-border=""
            data-has-active={hasActive ? 'true' : undefined}
            className={cn(shapeClass, 'z-10')}
            style={boxStyle}
          />
        </React.Fragment>
      )
    }
    i = end + 1
  }
  return boxes.length > 0 ? boxes : null
}

export function getCustomProjectBoxHeaderConfig(
  customCardStyle: boolean | undefined,
  groupBy: WorktreeGroupBy,
  row: Extract<RenderRow, { type: 'header' }>,
  isHeaderCollapsed: boolean,
  repoHeaderColor: string | undefined
): {
  group: ProjectGroup | null
  enabled: boolean
  closed: boolean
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
  const inset = groupInset(row.projectGroupDepth)
  const closed = enabled && (isHeaderCollapsed || row.count === 0)
  const defaultPaddingLeft = isProject
    ? getProjectGroupHeaderPaddingLeft(row.projectGroupDepth ?? 0)
    : isPinned
      ? PINNED_SECTION_HEADER_PADDING_LEFT
      : WORKTREE_SECTION_HEADER_PADDING_LEFT
  const style: React.CSSProperties = {
    paddingLeft: enabled ? 9 : group ? 0 : defaultPaddingLeft,
    ...(enabled && inset ? { marginLeft: 6 + inset, width: `calc(100% - ${12 + inset}px)` } : {}),
    ...(group ? { marginLeft: inset - 3.5, width: `calc(100% - ${inset - 3.5}px)` } : {}),
    ...(enabled && repoHeaderColor ? { '--proj-tint': repoHeaderColor } : {})
  }
  return { group, enabled, closed, style }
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
