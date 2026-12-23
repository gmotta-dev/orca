import React from 'react'
import StatusIndicator from '@/components/sidebar/workspace-card/surface/StatusIndicator'
import type { Translate } from '@/i18n/use-translate'
import { getWorktreeStatusLabel } from '@/lib/workspace/activity/worktree-status'
import type { ProjectGroupStatus } from '../shared/project-group-status'

// StatusIndicator draws these as 12px icons; every other status is an 8px dot or spinner.
const ICON_STATUSES = new Set<ProjectGroupStatus>(['permission', 'monitoring', 'unconfirmed'])

export function projectGroupStatusLabel(status: ProjectGroupStatus, t: Translate): string {
  return status === 'unread'
    ? t('projectGroupRail.unread', 'Finished, not seen yet')
    : getWorktreeStatusLabel(status)
}

export function ProjectGroupStatusMark({
  status
}: {
  status: ProjectGroupStatus
}): React.JSX.Element {
  return status === 'unread' ? (
    <span className="inline-flex size-3 shrink-0 items-center justify-center">
      <span className="block size-2 rounded-full bg-unread" />
    </span>
  ) : (
    <StatusIndicator status={status} showTooltip={false} />
  )
}

/** Cuts a gap for the corner badge, so any background shows through around it. */
export function projectGroupBadgeCutout(
  status: ProjectGroupStatus | undefined
): React.CSSProperties | undefined {
  if (!status) {
    return undefined
  }
  const radius = ICON_STATUSES.has(status) ? 8 : 6
  return {
    maskImage: `radial-gradient(circle at calc(100% - 4px) calc(100% - 4px), transparent ${radius}px, #000 ${radius + 0.5}px)`
  }
}

/** Centred on the cutout. */
export function ProjectGroupCornerBadge({
  status
}: {
  status: ProjectGroupStatus | undefined
}): React.JSX.Element | null {
  return status ? (
    <span
      aria-hidden
      data-project-group-status={status}
      className="pointer-events-none absolute flex size-0 items-center justify-center"
      style={{ right: 4, bottom: 4 }}
    >
      <ProjectGroupStatusMark status={status} />
    </span>
  ) : null
}
