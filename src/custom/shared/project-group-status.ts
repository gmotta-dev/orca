import type { WorktreeStatus } from '../../shared/worktree/row-display/worktree-status-rollup'

/** Orca's workspace states, plus `unread`: finished since you last looked. Finished and seen shows nothing. */
export type ProjectGroupStatus = Exclude<WorktreeStatus, 'active' | 'inactive' | 'done'> | 'unread'

export type ProjectGroupStatusCount = { status: ProjectGroupStatus; count: number }

// Most urgent first, matching rankWorktreeStatus.
const STATUS_ORDER: readonly ProjectGroupStatus[] = [
  'permission',
  'failed',
  'working',
  'monitoring',
  'unread',
  'unconfirmed',
  'interrupted'
]

/** A finished workspace counts as unread until seen; busier states win over the unread mark. */
export function toProjectGroupStatus(
  status: WorktreeStatus,
  unread: boolean
): ProjectGroupStatus | null {
  if (status === 'done' || status === 'active' || status === 'inactive') {
    return unread ? 'unread' : null
  }
  return status
}

/** One string per result, so a store selector returning it re-renders only on a real change. */
export function encodeProjectGroupStatuses(
  statuses: readonly (ProjectGroupStatus | null)[]
): string {
  return STATUS_ORDER.map((status) => statuses.filter((item) => item === status).length).join(':')
}

export function decodeProjectGroupStatuses(encoded: string): ProjectGroupStatusCount[] {
  const counts = encoded.split(':').map(Number)
  return STATUS_ORDER.map((status, index) => ({ status, count: counts[index] ?? 0 })).filter(
    ({ count }) => count > 0
  )
}
