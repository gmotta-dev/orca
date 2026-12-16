import React from 'react'
import type { VirtualItem } from '@tanstack/react-virtual'
import { cn } from '@/lib/class-names'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { PINNED_GROUP_KEY } from '../../../../../../shared/sidebar-list/sections/group-keys'
import { isActiveSidebarWorkspace } from '../../../../../../shared/sidebar-list/selection/active-workspace'
import type { WorktreeGroupBy } from '../../../../../../shared/sidebar-list/row-types'
import { getWorktreeVirtualRowTransform, shouldUseHeaderTopSpacing } from '../viewport/virtual-rows'
import { getRenderRowKey, type RenderRow } from '../listing/render-row'
import { resolveProjectGroupHeaderColor } from './project-header-color'
import {
  getProjectGroupHeaderPaddingLeft,
  PINNED_SECTION_HEADER_PADDING_LEFT,
  WORKTREE_SECTION_HEADER_PADDING_LEFT
} from './indentation'

export type CustomProjectBoxRowPosition = {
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
  rows: readonly RenderRow[],
  index: number,
  customCardStyle: boolean,
  groupBy: WorktreeGroupBy
): CustomProjectBoxRowPosition {
  if (!customCardStyle || groupBy !== 'repo') {
    return NOT_IN_CUSTOM_BOX
  }
  let inBox = false
  for (let i = index - 1; i >= 0; i -= 1) {
    const candidate = rows[i]
    if (candidate?.type === 'host-header') {
      return NOT_IN_CUSTOM_BOX
    }
    if (candidate?.type === 'header' && (candidate.projectGroupDepth ?? 0) === 0) {
      inBox =
        candidate.key !== PINNED_GROUP_KEY &&
        (candidate.repo !== undefined || candidate.projectGroup !== undefined)
      break
    }
  }
  if (!inBox) {
    return NOT_IN_CUSTOM_BOX
  }
  const row = rows[index]
  const prevRow = index > 0 ? rows[index - 1] : undefined
  const nextRow = index + 1 < rows.length ? rows[index + 1] : undefined
  const isChild = (row?.type === 'item' || row?.type === 'folder-workspace') && row.depth > 0
  const isFirst = prevRow?.type === 'header'
  const isSibling = !isChild && (prevRow?.type === 'item' || prevRow?.type === 'folder-workspace')
  const isLast =
    !nextRow ||
    nextRow.type === 'host-header' ||
    (nextRow.type === 'header' && (nextRow.projectGroupDepth ?? 0) === 0)
  return { inBox, isFirst, isLast, isSibling }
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
  const boxes: React.JSX.Element[] = []
  const rows = args.renderRows
  let i = 0
  while (i < rows.length) {
    const row = rows[i]
    const isProjectHeader =
      row?.type === 'header' &&
      row.key !== PINNED_GROUP_KEY &&
      (row.projectGroupDepth ?? 0) === 0 &&
      (row.repo !== undefined || row.projectGroup !== undefined)
    if (!isProjectHeader) {
      i += 1
      continue
    }
    const start = i
    let end = start
    for (let j = start + 1; j < rows.length; j += 1) {
      const candidate = rows[j]
      if (
        candidate?.type === 'host-header' ||
        (candidate?.type === 'header' && (candidate.projectGroupDepth ?? 0) === 0)
      ) {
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
        height,
        transform: getWorktreeVirtualRowTransform(top, 0),
        ...(tint ? { '--proj-tint': tint } : {})
      } as React.CSSProperties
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
  enabled: boolean
  closed: boolean
  style: React.CSSProperties
} {
  const isPinned = row.key === PINNED_GROUP_KEY
  const isProject = groupBy === 'repo' && (row.repo !== undefined || row.projectGroup !== undefined)
  const enabled = Boolean(
    customCardStyle && !isPinned && isProject && (row.projectGroupDepth ?? 0) === 0
  )
  const closed = enabled && (isHeaderCollapsed || row.count === 0)
  const defaultPaddingLeft = isProject
    ? getProjectGroupHeaderPaddingLeft(row.projectGroupDepth ?? 0)
    : isPinned
      ? PINNED_SECTION_HEADER_PADDING_LEFT
      : WORKTREE_SECTION_HEADER_PADDING_LEFT
  const style: React.CSSProperties = {
    paddingLeft: enabled ? 9 : defaultPaddingLeft,
    ...(enabled && repoHeaderColor ? { '--proj-tint': repoHeaderColor } : {})
  } as React.CSSProperties
  return { enabled, closed, style }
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
