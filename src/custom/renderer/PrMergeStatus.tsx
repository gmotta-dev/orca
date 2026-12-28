import React from 'react'
import { ArrowDown, ArrowUp, CircleCheck, CircleHelp, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import type { PRConflictSummary } from '../../shared/github/pull-requests/pull-request-types'
import type { PrLocalSync } from './pr-local-sync'
import type { PrMergeability } from './use-pr-mergeability'

const VISIBLE_CONFLICTS = 8

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

function StatusRow({
  icon,
  action,
  children
}: {
  icon: React.ReactNode
  action?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex min-h-6 min-w-0 items-center gap-2 text-xs text-foreground">
      <span className="flex size-3.5 shrink-0 items-center justify-center" aria-hidden="true">
        {icon}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
      {action}
    </div>
  )
}

function StatusAction({
  label,
  busyLabel,
  busy,
  disabled,
  title,
  onClick
}: {
  label: string
  busyLabel?: string
  busy?: boolean
  disabled?: boolean
  title?: string
  onClick: () => void
}): React.JSX.Element {
  return (
    <Button
      type="button"
      variant="outline"
      size="xs"
      disabled={busy || disabled}
      title={title}
      onClick={onClick}
    >
      {busy ? (busyLabel ?? label) : label}
    </Button>
  )
}

export type PrMergeStatusProps = {
  mergeability: PrMergeability
  baseBranch: string
  conflictSummary?: PRConflictSummary
  behind: number
  sync: PrLocalSync | null
  /** Absent while AI actions are hidden. */
  resolve?: { disabled: boolean; disabledReason?: string; onResolve: () => void }
  syncBusy: 'push' | 'pull' | null
  syncDisabled: boolean
  onPush: () => void
  onPull: () => void
  onOpenSourceControl: () => void
}

/** Whether the PR can merge cleanly, and whether it holds everything the local branch does. */
export function PrMergeStatus({
  mergeability,
  baseBranch,
  conflictSummary,
  behind,
  sync,
  resolve,
  syncBusy,
  syncDisabled,
  onPush,
  onPull,
  onOpenSourceControl
}: PrMergeStatusProps): React.JSX.Element {
  const conflicts = conflictSummary?.files ?? []
  const behindCount = Math.max(
    behind,
    mergeability === 'conflicting' ? (conflictSummary?.commitsBehind ?? 0) : 0
  )
  const warning = 'size-3.5 text-status-warning-text'
  return (
    <div className="space-y-0.5" role="status">
      {mergeability === 'conflicting' ? (
        <>
          <StatusRow
            icon={<TriangleAlert className="size-3.5 text-destructive" />}
            action={
              resolve ? (
                <StatusAction
                  label="Resolve"
                  disabled={resolve.disabled}
                  title={resolve.disabled ? resolve.disabledReason : undefined}
                  onClick={resolve.onResolve}
                />
              ) : undefined
            }
          >
            <span className="font-medium">
              {conflicts.length > 0
                ? `${plural(conflicts.length, 'file')} ${conflicts.length === 1 ? 'conflicts' : 'conflict'} with ${baseBranch}`
                : `Conflicts with ${baseBranch}`}
            </span>
          </StatusRow>
          {conflicts.length > 0 ? (
            <ul className="space-y-0.5 pb-1 pl-5.5 font-mono text-2xs text-muted-foreground">
              {conflicts.slice(0, VISIBLE_CONFLICTS).map((path) => (
                <li key={path} className="break-all">
                  {path}
                </li>
              ))}
              {conflicts.length > VISIBLE_CONFLICTS ? (
                <li className="font-sans">and {conflicts.length - VISIBLE_CONFLICTS} more</li>
              ) : null}
            </ul>
          ) : null}
        </>
      ) : mergeability === 'mergeable' ? (
        <StatusRow icon={<CircleCheck className="size-3.5 text-status-success" />}>
          No conflicts with {baseBranch}
        </StatusRow>
      ) : mergeability === 'checking' ? (
        <StatusRow icon={<LoadingSpinner className="size-3.5 text-muted-foreground" />}>
          <span className="text-muted-foreground">Checking for conflicts…</span>
        </StatusRow>
      ) : (
        <StatusRow icon={<CircleHelp className="size-3.5 text-muted-foreground" />}>
          <span className="text-muted-foreground">Conflict status unavailable</span>
        </StatusRow>
      )}

      {behindCount > 0 ? (
        <StatusRow icon={<ArrowDown className={warning} />}>
          {plural(behindCount, 'commit')} behind {baseBranch}
        </StatusRow>
      ) : null}

      {sync && sync.unpushed > 0 && sync.unpulled > 0 ? (
        <StatusRow
          icon={<TriangleAlert className={warning} />}
          action={<StatusAction label="Review" onClick={onOpenSourceControl} />}
        >
          Local branch and PR diverged: {sync.unpushed} to push, {sync.unpulled} to pull
        </StatusRow>
      ) : sync && sync.unpushed > 0 ? (
        <StatusRow
          icon={<ArrowUp className={warning} />}
          action={
            <StatusAction
              label="Push"
              busyLabel="Pushing…"
              busy={syncBusy === 'push'}
              disabled={syncDisabled}
              onClick={onPush}
            />
          }
        >
          {plural(sync.unpushed, 'local commit')} not in this PR
        </StatusRow>
      ) : sync && sync.unpulled > 0 ? (
        <StatusRow
          icon={<ArrowDown className={warning} />}
          action={
            <StatusAction
              label="Pull"
              busyLabel="Pulling…"
              busy={syncBusy === 'pull'}
              disabled={syncDisabled}
              onClick={onPull}
            />
          }
        >
          {plural(sync.unpulled, 'PR commit')} not pulled
        </StatusRow>
      ) : sync?.mismatched ? (
        <StatusRow icon={<TriangleAlert className={warning} />}>
          Local branch does not match the PR
        </StatusRow>
      ) : null}
    </div>
  )
}
