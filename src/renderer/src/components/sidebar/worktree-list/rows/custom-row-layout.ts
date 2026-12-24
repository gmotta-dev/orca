import { getFolderWorkspaceHostIdentity } from '../../../../../../shared/folder-workspaces/folder-workspace-worktree'
import { getWorktreeHostIdentity } from '../../../../../../shared/worktree/host-qualified-identity'
import type { LineageRowFrame } from '../listing/lineage-row-projection'
import type { RenderRow } from '../listing/render-row'
import { getCustomProjectTreeRowInfo } from './custom-project-boxes'
import type { WorktreeVirtualRowContext } from './virtual-row-dispatch'

/** Spacing, tree lines and inspector hooks the Custom style adds to a workspace row. */
export function getCustomRowLayout(
  ctx: Pick<
    WorktreeVirtualRowContext,
    'customCardStyle' | 'groupBy' | 'renderRows' | 'projection' | 'sizes' | 'selection'
  >,
  row: Extract<RenderRow, { type: 'item' | 'folder-workspace' }>,
  index: number,
  frame: LineageRowFrame
) {
  const { customCardStyle: custom, sizes } = ctx
  const flat = custom && ctx.groupBy === 'repo'
  const treeInfo = flat
    ? getCustomProjectTreeRowInfo(ctx.renderRows, index, ctx.projection.frames, sizes)
    : null
  const first = treeInfo?.isFirst
  const padding = sizes
    ? { top: first ? 0 : treeInfo?.childFirst ? sizes.child : sizes.gap, bottom: 0 }
    : flat
      ? { top: first ? 1 : 2, bottom: 2 }
      : { top: frame.before, bottom: frame.closing + frame.after }
  const identity =
    row.type === 'folder-workspace'
      ? getFolderWorkspaceHostIdentity(row.folderWorkspace)
      : getWorktreeHostIdentity(row.worktree)
  const flag = (on: boolean | undefined): '' | undefined => (on ? '' : undefined)
  return {
    flat,
    treeInfo,
    padding,
    className: flat && (treeInfo ? 'pr-1.5' : 'px-1.5'),
    attributes: {
      'data-layout-child': flag(custom && frame.parent !== null),
      'data-layout-root': flag(custom && frame.parent === null),
      'data-layout-parent': flag(ctx.selection?.parents.has(identity)),
      'data-custom-project-tree-row': flag(treeInfo !== null),
      'data-custom-project-tree-first': flag(first),
      'data-custom-project-tree-child-first': flag(treeInfo?.childFirst),
      'data-custom-project-tree-last': flag(treeInfo?.isLast)
    }
  }
}
