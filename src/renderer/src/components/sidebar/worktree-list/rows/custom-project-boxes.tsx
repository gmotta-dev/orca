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

export function isRowInCustomProjectBox(
  rows: readonly RenderRow[],
  index: number,
  customCardStyle: boolean,
  groupBy: WorktreeGroupBy
): boolean {
  if (!customCardStyle || groupBy !== 'repo') {
    return false
  }
  for (let i = index - 1; i >= 0; i -= 1) {
    const candidate = rows[i]
    if (candidate?.type === 'host-header') {
      return false
    }
    if (candidate?.type === 'header' && (candidate.projectGroupDepth ?? 0) === 0) {
      return (
        candidate.key !== PINNED_GROUP_KEY &&
        (candidate.repo !== undefined || candidate.projectGroup !== undefined)
      )
    }
  }
  return false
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
      boxes.push(
        <div
          key={`project-box:${getRenderRowKey(row)}`}
          aria-hidden="true"
          data-worktree-project-box=""
          data-has-active={hasActive ? 'true' : undefined}
          data-box-top={includesTop ? '' : undefined}
          data-box-bottom={includesBottom ? '' : undefined}
          className={cn(
            'pointer-events-none absolute left-1.5 right-1.5 top-0',
            includesTop && 'rounded-t-[11px]',
            includesBottom && 'rounded-b-[11px]'
          )}
          style={
            {
              height,
              transform: getWorktreeVirtualRowTransform(top, 0),
              ...(tint ? { '--proj-tint': tint } : {})
            } as React.CSSProperties
          }
        />
      )
    }
    i = end + 1
  }
  return boxes.length > 0 ? boxes : null
}

export function getCustomProjectBoxHeaderConfig(args: {
  customCardStyle?: boolean
  isPinnedHeader: boolean
  isRepoHeader: boolean
  isProjectGroupHeader: boolean
  projectGroupDepth: number
  isHeaderCollapsed: boolean
  count: number
  repoHeaderColor?: string
  defaultPaddingLeft: number
}): {
  enabled: boolean
  closed: boolean
  style: React.CSSProperties
} {
  const enabled = Boolean(
    args.customCardStyle &&
    !args.isPinnedHeader &&
    (args.isRepoHeader || args.isProjectGroupHeader) &&
    args.projectGroupDepth === 0
  )
  const closed = enabled && (args.isHeaderCollapsed || args.count === 0)
  const style: React.CSSProperties = {
    paddingLeft: enabled ? 9 : args.defaultPaddingLeft,
    ...(enabled && args.repoHeaderColor ? { '--proj-tint': args.repoHeaderColor } : {})
  } as React.CSSProperties
  return { enabled, closed, style }
}
