import React, { useDeferredValue, useMemo, useState } from 'react'
import { useSidebarDesign } from '@/components/sidebar/layout/use-sidebar-design'
import WorktreeCard from '@/components/sidebar/workspace-card/surface/WorktreeCard'
import { buildLineageRowProjection } from '@/components/sidebar/worktree-list/listing/lineage-row-projection'
import {
  isPinnedWorktreeRow,
  isWorkspaceItemRow,
  workspaceRowIdentity,
  workspaceRowKey,
  type WorkspaceItemRow
} from '@/components/sidebar/worktree-list/listing/renderable-rows'
import {
  getRenderRowKey,
  type RenderRow
} from '@/components/sidebar/worktree-list/listing/render-row'
import { computeProjectGroupSidebarRows } from '@/components/sidebar/worktree-list/listing/visible-worktrees'
import { getCustomRowLayout } from '@/components/sidebar/worktree-list/rows/custom-row-layout'
import { HostSectionHeader } from '@/components/sidebar/worktree-list/rows/HostSectionHeader'
import { useTranslate } from '@/i18n/use-translate'
import { formatWindowLabel } from '@/lib/workspace/ownership/window-label'
import {
  getSidebarWorkspaceMarkerWindowKey,
  useWindowOwnershipIndex
} from '@/lib/workspace/ownership/window-ownership-index'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { getFolderWorkspaceWorktree } from '../../shared/folder-workspaces/folder-workspace-worktree'
import { isActiveSidebarWorkspace } from '../../shared/sidebar-list/selection/active-workspace'
import { isProjectOrPinnedSectionGroupKey } from '../../shared/sidebar-list/sections/group-keys'
import type { ProjectGroupEntry } from './project-group-entries'
import { ProjectGroupTreeHeader } from './ProjectGroupTreeHeader'

// Enough to fill the popover; the rest render at low priority so opening never blocks input.
const FIRST_ROWS = 24

type TreeRow = Extract<RenderRow, { type: 'host-header' | 'header' | 'item' | 'folder-workspace' }>

const isTreeRow = (row: RenderRow): row is TreeRow =>
  row.type === 'host-header' || row.type === 'header' || isWorkspaceItemRow(row)

const rowWorktree = (row: WorkspaceItemRow) =>
  row.type === 'item' ? row.worktree : getFolderWorkspaceWorktree(row.folderWorkspace)

/** Every project starts open, whatever the sidebar has folded; folding here stays here. */
function useTreeFolds() {
  const sidebarFolds = useAppStoreKey('collapsedGroups')
  const [folds, setFolds] = useState<Set<string>>(
    () => new Set([...sidebarFolds].filter((key) => !isProjectOrPinnedSectionGroupKey(key)))
  )
  const toggle = (key: string): void =>
    setFolds((current) => {
      const next = new Set(current)
      if (!next.delete(key)) {
        next.add(key)
      }
      return next
    })
  return { folds, toggle }
}

function useTreeRows(entry: ProjectGroupEntry, folds: Set<string>): TreeRow[] {
  const order = useAppStoreFields(['sortBy', 'sortEpoch', 'worktreeLineageById'], (s) => s)
  // The entry changes with the catalog it was built from, so it stands in for repos and workspaces.
  return useMemo(
    () => computeProjectGroupSidebarRows(entry.group.id, folds, order).filter(isTreeRow),
    [entry, folds, order]
  )
}

/** A group's projects and workspaces, drawn with the sidebar's own rows. */
export function ProjectGroupTree({
  entry,
  onOpenWorkspace
}: {
  entry: ProjectGroupEntry
  onOpenWorkspace: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  const sizes = useSidebarDesign(true, root)
  const { folds, toggle } = useTreeFolds()
  const rows = useTreeRows(entry, folds)
  const limit = useDeferredValue(rows.length, Math.min(rows.length, FIRST_ROWS))
  const worktreeId = useAppStoreKey('activeWorktreeId')
  const hostId = useAppStoreKey('activeWorkspaceExecutionHostId')
  const projection = useMemo(
    () => buildLineageRowProjection(rows, 'repo', true, false, { v2: true }),
    [rows]
  )
  const activeIndex = rows.findIndex(
    (row) =>
      isWorkspaceItemRow(row) && isActiveSidebarWorkspace(rowWorktree(row), { worktreeId, hostId })
  )
  const parents = new Set<string>()
  let ancestor = projection.frames[activeIndex]?.parent ?? null
  while (ancestor !== null) {
    const row = rows[ancestor]
    if (isWorkspaceItemRow(row)) {
      parents.add(workspaceRowIdentity(row))
    }
    ancestor = projection.frames[ancestor].parent
  }
  const activeHeader = rows.findLastIndex(
    (row, index) => index < activeIndex && row.type === 'header'
  )
  const layout = {
    customCardStyle: true,
    groupBy: 'repo' as const,
    renderRows: rows,
    projection,
    sizes,
    selection: { parents, host: hostId }
  }
  return (
    <div
      ref={setRoot}
      data-worktree-custom-style=""
      data-project-group-tree={entry.group.id}
      className="scrollbar-sleek min-h-0 overflow-y-auto px-1 py-2.5 text-worktree-sidebar-foreground"
    >
      {rows.length === 0 && (
        <p className="px-3 py-2 text-xs text-muted-foreground">
          {t('projectGroupRail.empty', 'No workspaces in this group')}
        </p>
      )}
      {rows.slice(0, limit).map((row, index) => {
        const key = getRenderRowKey(row)
        if (row.type === 'host-header') {
          return <HostSectionHeader key={key} row={row} onToggle={() => toggle(row.key)} />
        }
        if (row.type === 'header') {
          return (
            <ProjectGroupTreeHeader
              key={key}
              row={row}
              first={index === 0}
              active={index === activeHeader}
              collapsed={folds.has(row.collapseKey ?? row.key)}
              onToggle={() => toggle(row.collapseKey ?? row.key)}
            />
          )
        }
        const custom = getCustomRowLayout(layout, row, index, projection.frames[index])
        // The sidebar's virtualizer adds this gap under a header; here the first row carries it.
        const underHeader = rows[index - 1]?.type === 'header'
        const paddingTop = underHeader ? 'var(--sl-first-gap, 7px)' : custom.padding.top
        return (
          <div
            key={key}
            className="relative"
            style={{ paddingTop, paddingBottom: custom.padding.bottom }}
          >
            <div
              {...custom.attributes}
              className={`relative ${custom.className || ''}`}
              style={custom.treeInfo?.style}
            >
              {custom.treeInfo?.rails.map((left) => (
                <span key={left} aria-hidden="true" data-custom-tree-rail="" style={{ left }} />
              ))}
              <TreeCard
                row={row}
                active={index === activeIndex}
                onOpen={onOpenWorkspace}
                onToggle={toggle}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function TreeCard({
  row,
  active,
  onOpen,
  onToggle
}: {
  row: WorkspaceItemRow
  active: boolean
  onOpen: () => void
  onToggle: (key: string) => void
}): React.JSX.Element {
  const worktree = rowWorktree(row)
  const { lineageGroupKey } = row
  const ownership = useWindowOwnershipIndex()
  const owner = getSidebarWorkspaceMarkerWindowKey(worktree.id, worktree.hostId, ownership)
  return (
    <WorktreeCard
      worktree={worktree}
      repo={row.type === 'item' ? row.repo : undefined}
      isActive={active && owner === null}
      windowMarkerOwnerKey={owner}
      windowMarkerLabel={owner && formatWindowLabel(owner, ownership.snapshot)}
      nativeDragEnabled={false}
      flushSurface
      hideRepoBadge={row.type === 'item' && !row.showProjectName}
      showProjectName={row.type === 'item' && row.showProjectName}
      hostContextLabel={row.hostContextLabel}
      inPinnedSection={isPinnedWorktreeRow(row)}
      // Its own key, so a rename asked of the sidebar's row does not also open here.
      renameRowKey={`project-group-tree:${workspaceRowKey(row)}`}
      onWorktreeCardClick={onOpen}
      lineageChildCount={row.lineageChildCount}
      lineageChildRefs={row.lineageChildRefs}
      lineageCollapsed={row.lineageCollapsed}
      lineageDescendantIdentities={row.lineageDescendantIdentities}
      onLineageToggle={
        lineageGroupKey
          ? (event) => {
              event.preventDefault()
              event.stopPropagation()
              onToggle(lineageGroupKey)
            }
          : undefined
      }
    />
  )
}
