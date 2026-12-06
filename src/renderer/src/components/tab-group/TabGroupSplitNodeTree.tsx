import { useEffect } from 'react'
import type { TabGroupLayoutNode } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import { useAppStore } from '../../store/index'
import TabGroupPanel, { type TabGroupPanelTabStrip } from './TabGroupPanel'
import type { HoveredTabInsertion } from './drag/tab-insertion'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../../../shared/workspace-layout/layout-owner-switch'
import { setGroupRatioThroughLayoutOwner } from '../../runtime/workspace-layout/commands/tab-group-layout-owner-commands'
import '../browser-pane/host-guest/drag/webview-drag-passthrough'
import { CollapsedLeftPaneStrip } from '../../../../custom/renderer/CollapsedLeftPaneStrip'
import { ensureLeftPaneCollapseShortcutInstalled } from '../../../../custom/renderer/left-pane-collapse-shortcut'
import {
  resolveLeftPaneCollapseTarget,
  useLeftPaneCollapseStore
} from '../../../../custom/renderer/left-pane-collapse-store'

import { ResizeHandle } from '../pane-resize/PaneSplitResizeHandle'

function SplitNode({
  node,
  nodePath,
  worktreeId,
  focusedGroupId,
  isWorktreeActive,
  hasSplitGroups,
  tabStrip,
  markdownAnnotationsEnabled,
  touchesTopEdge,
  touchesRightEdge,
  touchesLeftEdge,
  suppressLeftBorder,
  suppressRightBorder,
  isTabDragActive,
  hoveredTabInsertion,
  collapsedSplitNodePath
}: {
  node: TabGroupLayoutNode
  nodePath: string
  worktreeId: string
  focusedGroupId?: string
  isWorktreeActive: boolean
  hasSplitGroups: boolean
  tabStrip: TabGroupPanelTabStrip
  markdownAnnotationsEnabled: boolean
  touchesTopEdge: boolean
  touchesRightEdge: boolean
  touchesLeftEdge: boolean
  suppressLeftBorder: boolean
  suppressRightBorder: boolean
  isTabDragActive: boolean
  hoveredTabInsertion: HoveredTabInsertion | null
  collapsedSplitNodePath: string | null
}): React.JSX.Element {
  const setTabGroupSplitRatio = useAppStore((state) => state.setTabGroupSplitRatio)
  const recordFeatureInteraction = useAppStore((state) => state.recordFeatureInteraction)

  if (node.type === 'leaf') {
    return (
      <TabGroupPanel
        groupId={node.groupId}
        worktreeId={worktreeId}
        isVisible={isWorktreeActive}
        // Retain hidden PTYs/layouts, but grant global terminal shortcuts only to the visible focused group.
        isFocused={isWorktreeActive && node.groupId === focusedGroupId}
        hasSplitGroups={hasSplitGroups}
        tabStrip={tabStrip}
        markdownAnnotationsEnabled={markdownAnnotationsEnabled}
        touchesRightEdge={touchesRightEdge}
        touchesLeftEdge={touchesLeftEdge}
        suppressLeftBorder={suppressLeftBorder}
        suppressRightBorder={suppressRightBorder}
        reserveClosedExplorerToggleSpace={touchesTopEdge && touchesRightEdge}
        reserveCollapsedSidebarHeaderSpace={touchesTopEdge && touchesLeftEdge}
        isTabDragActive={isTabDragActive}
        hoveredTabInsertion={
          hoveredTabInsertion?.groupId === node.groupId ? hoveredTabInsertion : null
        }
      />
    )
  }

  const isHorizontal = node.direction === 'horizontal'
  const ratio = node.ratio ?? 0.5
  const isFirstBranchCollapsed =
    collapsedSplitNodePath !== null && nodePath === collapsedSplitNodePath

  return (
    <div
      className="flex flex-1 min-w-0 min-h-0 overflow-hidden"
      style={{ flexDirection: isHorizontal ? 'row' : 'column' }}
    >
      <div
        className="flex min-w-0 min-h-0 overflow-hidden"
        style={isFirstBranchCollapsed ? { display: 'none' } : { flex: `${ratio} 1 0%` }}
      >
        <SplitNode
          node={node.first}
          nodePath={nodePath.length > 0 ? `${nodePath}.first` : 'first'}
          worktreeId={worktreeId}
          focusedGroupId={focusedGroupId}
          isWorktreeActive={isFirstBranchCollapsed ? false : isWorktreeActive}
          hasSplitGroups={hasSplitGroups}
          tabStrip={tabStrip}
          markdownAnnotationsEnabled={markdownAnnotationsEnabled}
          touchesTopEdge={touchesTopEdge}
          touchesRightEdge={isHorizontal ? false : touchesRightEdge}
          touchesLeftEdge={touchesLeftEdge}
          suppressLeftBorder={suppressLeftBorder}
          // The resize handle owns the inner seam; pane borders would stack into extra lines.
          suppressRightBorder={isHorizontal ? true : suppressRightBorder}
          isTabDragActive={isTabDragActive}
          hoveredTabInsertion={hoveredTabInsertion}
          collapsedSplitNodePath={collapsedSplitNodePath}
        />
      </div>
      {isFirstBranchCollapsed ? null : (
        <ResizeHandle
          direction={node.direction}
          thin
          // Hidden attached strips unmount; re-arm tab-row measurement when the workspace reveals.
          avoidTabRows={isHorizontal && tabStrip === 'attached' && isWorktreeActive}
          layoutKey={node.second}
          onResizeStart={() => recordFeatureInteraction('terminal-panes')}
          onRatioChange={(nextRatio) =>
            ORCA_LAYOUT_OWNER_IS_MAIN
              ? setGroupRatioThroughLayoutOwner(worktreeId, nodePath, nextRatio)
              : setTabGroupSplitRatio(worktreeId, nodePath, nextRatio)
          }
        />
      )}
      <div
        className="flex min-w-0 min-h-0 overflow-hidden"
        style={{ flex: isFirstBranchCollapsed ? '1 1 0%' : `${1 - ratio} 1 0%` }}
      >
        <SplitNode
          node={node.second}
          nodePath={nodePath.length > 0 ? `${nodePath}.second` : 'second'}
          worktreeId={worktreeId}
          focusedGroupId={focusedGroupId}
          isWorktreeActive={isWorktreeActive}
          hasSplitGroups={hasSplitGroups}
          tabStrip={tabStrip}
          markdownAnnotationsEnabled={markdownAnnotationsEnabled}
          touchesTopEdge={isHorizontal ? touchesTopEdge : false}
          touchesRightEdge={touchesRightEdge}
          touchesLeftEdge={isHorizontal ? false : touchesLeftEdge}
          suppressLeftBorder={isHorizontal ? true : suppressLeftBorder}
          suppressRightBorder={suppressRightBorder}
          isTabDragActive={isTabDragActive}
          hoveredTabInsertion={hoveredTabInsertion}
          collapsedSplitNodePath={collapsedSplitNodePath}
        />
      </div>
    </div>
  )
}

/** Host this chrome-free tree in a sized flex container or panes collapse; the host owns drag scope and outer seams. */
export function TabGroupSplitNodeTree({
  layout,
  worktreeId,
  focusedGroupId,
  isWorktreeActive,
  isTabDragActive,
  hoveredTabInsertion,
  tabStrip = 'attached',
  markdownAnnotationsEnabled = true
}: {
  layout: TabGroupLayoutNode
  worktreeId: string
  focusedGroupId?: string
  isWorktreeActive: boolean
  isTabDragActive: boolean
  hoveredTabInsertion: HoveredTabInsertion | null
  tabStrip?: TabGroupPanelTabStrip
  /** Off for scratch workspaces (the floating panel) whose markdown is not a review surface. */
  markdownAnnotationsEnabled?: boolean
}): React.JSX.Element {
  useEffect(() => {
    ensureLeftPaneCollapseShortcutInstalled()
  }, [])
  const isLeftPaneCollapsed = useLeftPaneCollapseStore((state) =>
    Boolean(state.collapsedByWorktree[worktreeId])
  )
  const collapseTarget = isLeftPaneCollapsed ? resolveLeftPaneCollapseTarget(layout) : null

  return (
    <div className="flex flex-1 min-w-0 min-h-0 overflow-hidden">
      {collapseTarget && tabStrip === 'attached' ? (
        <CollapsedLeftPaneStrip
          worktreeId={worktreeId}
          hiddenGroupIds={collapseTarget.hiddenGroupIds}
        />
      ) : null}
      <SplitNode
        node={layout}
        nodePath=""
        worktreeId={worktreeId}
        focusedGroupId={focusedGroupId}
        isWorktreeActive={isWorktreeActive}
        hasSplitGroups={layout.type === 'split'}
        tabStrip={tabStrip}
        markdownAnnotationsEnabled={markdownAnnotationsEnabled}
        touchesTopEdge={true}
        touchesRightEdge={true}
        touchesLeftEdge={true}
        suppressLeftBorder={false}
        suppressRightBorder={false}
        isTabDragActive={isTabDragActive}
        hoveredTabInsertion={hoveredTabInsertion}
        collapsedSplitNodePath={collapseTarget?.splitNodePath ?? null}
      />
    </div>
  )
}
