import type { LayoutSizes } from '../../layout/sidebar-layout'
import { PINNED_GROUP_KEY } from '../../../../../../shared/sidebar-list/sections/group-keys'
import type { RenderRow } from '../listing/render-row'

export const GROUP_HEADER_ROW_HEIGHT = 28

/** The gap under a header belongs to its first row, so a folded project must not add it. */
export function firstRowGap(next: RenderRow | undefined, sizes: LayoutSizes): number {
  return !next || next.type === 'header' || next.type === 'host-header' ? 0 : sizes.first
}

export function headerHeight(
  row: RenderRow | undefined,
  custom?: boolean,
  sizes?: LayoutSizes
): number {
  return custom &&
    row?.type === 'header' &&
    row.key !== PINNED_GROUP_KEY &&
    (row.repo || row.projectGroup)
    ? (sizes?.header ?? 36)
    : GROUP_HEADER_ROW_HEIGHT
}
