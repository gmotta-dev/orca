import React from 'react'
import { Check, ExternalLink, Terminal } from 'lucide-react'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card'
import { useActivityThreadHoverCardIntent } from '@/components/activity/thread-preview/activity-thread-hover-card-intent'
import { useLatchedOpen } from '@/app-shell/root-surfaces/use-latched-open'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { ReviewIcon } from '@/components/github/review-status-icon'
import { getReviewStateTone } from '@/components/github/review-state-presentation'
import { getReviewLabel, getReviewStatusLabel } from '../review/worktree-review-presentation'
import { useWorktreeAgentRows } from '../activity/useWorktreeAgentRows'
import { useWorktreeAgentActivation } from '../activity/use-worktree-agent-activation'
import { useFocusedAgentPaneKey } from '../activity/focused-agent-row-highlight'
import { formatAgentTypeLabel } from '../../../../../../shared/agent-status/presentation/agent-type-label'
import { useNow } from '@/lib/window-activity/use-now'
import { useAppStore } from '@/store'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { WORKTREE_NATIVE_CONTEXT_MENU_ATTR } from '../../workspace-actions/context-menu/worktree-context-menu-policy'
import { cn } from '@/lib/class-names'
import type { DashboardAgentRow } from '@/components/dashboard/rows/dashboard-agent-row'
import type { WorktreeCardController } from '../controller/use-worktree-card-controller'

function formatShortTime(timestamp: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000))
  if (diffSec < 60) {
    return 'now'
  }
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) {
    return `${diffMin}m`
  }
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) {
    return `${diffHr}h`
  }
  return `${Math.floor(diffHr / 24)}d`
}

function chatRank(state: DashboardAgentRow['state']): number {
  if (state === 'working') {
    return 0
  }
  if (state === 'blocked' || state === 'waiting') {
    return 1
  }
  return 2
}

function statusMeta(state: DashboardAgentRow['state']): {
  label: string
  dotClass: string | null
  subClass: string
} {
  if (state === 'working') {
    return { label: 'Working', dotClass: 'bg-agent-working', subClass: 'text-agent-working-text' }
  }
  if (state === 'blocked' || state === 'waiting') {
    return {
      label: 'Needs you',
      dotClass: 'bg-agent-question',
      subClass: 'text-agent-question-text'
    }
  }
  return { label: 'Idle', dotClass: null, subClass: 'text-muted-foreground' }
}

function chatPreview(row: DashboardAgentRow): string {
  if (row.entry.toolName) {
    return row.entry.toolInput
      ? `${row.entry.toolName}: ${row.entry.toolInput}`
      : row.entry.toolName
  }
  if (row.entry.prompt?.trim()) {
    return row.entry.prompt.trim()
  }
  return formatAgentTypeLabel(row.agentType)
}

/** Compact custom-style hover popover showing worktree identity, PR status, and all chats. */
export function CustomWorktreeHoverContent({
  card,
  branchName,
  onClose
}: {
  card: WorktreeCardController
  branchName?: string
  onClose: () => void
}): React.JSX.Element {
  const { worktree, repo, hoverReview, affiliateListMode } = card
  const agents = useWorktreeAgentRows(worktree.id, true, worktree.hostId)
  const focusedPaneKey = useFocusedAgentPaneKey(worktree.id)
  const activateAgent = useWorktreeAgentActivation(worktree.id, worktree.hostId)
  const now = useNow(30_000, agents.length > 0)

  const ordered = React.useMemo(
    () =>
      [...agents]
        .filter((row) => row.rowSource !== 'subagent')
        .sort((a, b) => chatRank(a.state) - chatRank(b.state)),
    [agents]
  )

  const reviewLabel = hoverReview ? getReviewLabel(hoverReview) : null
  const reviewStatusText = hoverReview ? getReviewStatusLabel(hoverReview) : null
  const prStateLabel =
    hoverReview?.state === 'merged'
      ? 'Merged'
      : hoverReview?.state === 'draft'
        ? 'Draft'
        : hoverReview?.state === 'closed'
          ? 'Closed'
          : hoverReview?.status === 'pending'
            ? 'Pending'
            : hoverReview?.status === 'success'
              ? 'Passing'
              : 'Open'

  const handleOpenPr = (event: React.MouseEvent): void => {
    event.stopPropagation()
    onClose()
    if (repo) {
      card.handleOpenReviewInOrca(event)
    } else if (hoverReview?.url) {
      card.handleOpenReviewInBrowser(hoverReview.url)
    }
  }

  const handleOpenTerminal = (event: React.MouseEvent): void => {
    event.stopPropagation()
    onClose()
    activateAndRevealWorkspace(worktree.id, {
      revealInSidebar: false,
      executionHostId: worktree.hostId
    })
    useAppStore.getState().createTab(worktree.id)
  }

  const handleOpenWorkspace = (event: React.MouseEvent): void => {
    event.stopPropagation()
    onClose()
    activateAndRevealWorkspace(worktree.id, {
      revealInSidebar: false,
      executionHostId: worktree.hostId
    })
  }

  return (
    <HoverCardContent
      side="right"
      align="start"
      sideOffset={8}
      className="w-[300px] overflow-hidden rounded-[10px] border border-floating-border bg-popover p-0 text-popover-foreground shadow-floating"
      {...{ [WORKTREE_NATIVE_CONTEXT_MENU_ATTR]: '' }}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      {/* Header */}
      <div className="flex flex-col gap-1 border-b border-border/70 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[12.5px] font-semibold text-foreground">
            {card.visibleCardTitle}
          </span>
          {repo ? (
            <span
              className="shrink-0 text-[10.5px] font-semibold"
              style={{ color: repo.badgeColor || 'var(--muted-foreground)' }}
            >
              {repo.displayName}
            </span>
          ) : null}
        </div>
        {branchName ? (
          <div className="flex items-center gap-1.5">
            <span className="max-w-[220px] truncate rounded bg-muted px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
              {branchName}
            </span>
          </div>
        ) : null}
      </div>

      {/* PR / Review Row */}
      {hoverReview ? (
        <button
          type="button"
          onClick={handleOpenPr}
          className="flex w-full items-center gap-2 border-b border-border/70 bg-foreground/[0.025] px-3 py-2 text-left transition-colors hover:bg-accent"
        >
          <span className="flex shrink-0 items-center justify-center">
            <ReviewIcon review={hoverReview} className="size-3.5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-[11.5px] font-medium text-foreground">
              {reviewLabel} {reviewLabel === 'MR' ? '!' : '#'}
              {hoverReview.number}
              {hoverReview.title ? ` · ${hoverReview.title}` : ''}
            </span>
            {reviewStatusText ? (
              <span className="truncate text-[10.5px] text-muted-foreground">
                {reviewStatusText}
              </span>
            ) : null}
          </span>
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10.5px] font-semibold leading-none',
              getReviewStateTone(hoverReview.state)
            )}
          >
            {hoverReview.state === 'open' && hoverReview.status === 'success' ? (
              <Check className="size-2.5" strokeWidth={2.6} />
            ) : null}
            {prStateLabel}
          </span>
        </button>
      ) : null}

      {/* Chats Section */}
      <div className="px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
        Chats ({ordered.length})
      </div>
      <div className="scrollbar-sleek flex max-h-[250px] flex-col gap-0.5 overflow-y-auto px-1.5 pb-1.5">
        {ordered.length > 0 ? (
          ordered.map((row) => {
            const meta = statusMeta(row.state)
            const isActive = row.paneKey === focusedPaneKey
            const title =
              row.tab.title?.trim() ||
              row.entry.prompt?.trim() ||
              formatAgentTypeLabel(row.agentType)
            const timeStamp = row.entry.updatedAt || row.startedAt
            const relativeTime = timeStamp ? formatShortTime(timeStamp, now) : ''
            return (
              <button
                key={row.paneKey}
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  onClose()
                  activateAgent(row.tab.id, row.activationPaneKey ?? row.paneKey)
                }}
                className={cn(
                  'flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-accent',
                  isActive && 'bg-unread/12 ring-1 ring-inset ring-unread/25'
                )}
              >
                <span className="relative mt-0.5 flex size-[22px] shrink-0 items-center justify-center rounded-md bg-muted">
                  <span className={cn(row.state === 'working' && 'custom-chat-icon-working')}>
                    <AgentTypeIcon agentType={row.agentType} size={13} />
                  </span>
                  {meta.dotClass ? (
                    <span
                      className={cn(
                        'absolute -bottom-0.5 -right-0.5 size-[6.5px] rounded-full ring-2 ring-popover',
                        meta.dotClass
                      )}
                    />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-[12px] font-medium text-foreground">
                      {title}
                    </span>
                    {relativeTime ? (
                      <span className="shrink-0 text-[10.5px] tabular-nums text-muted-foreground">
                        {relativeTime}
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={cn(
                      'mt-0.5 flex items-center gap-1 truncate text-[11px]',
                      meta.subClass
                    )}
                  >
                    <span className="shrink-0">{meta.label}</span>
                    <span className="shrink-0 opacity-60">·</span>
                    <span className="truncate text-muted-foreground">{chatPreview(row)}</span>
                  </span>
                </span>
              </button>
            )
          })
        ) : (
          <div className="px-3 py-3 text-center text-[11.5px] text-muted-foreground">
            No active chats in this workspace
          </div>
        )}
      </div>

      {/* Footer */}
      {!affiliateListMode ? (
        <div className="flex items-center gap-1.5 border-t border-border/70 bg-foreground/[0.02] p-2">
          <button
            type="button"
            onClick={handleOpenWorkspace}
            className="inline-flex h-[27px] flex-1 items-center justify-center gap-1.5 rounded-md border border-unread/30 bg-unread/12 text-[11.5px] font-medium text-unread transition-colors hover:bg-unread/20"
          >
            <ExternalLink className="size-3" />
            Open workspace
          </button>
          <button
            type="button"
            onClick={handleOpenTerminal}
            className="inline-flex h-[27px] flex-1 items-center justify-center gap-1.5 rounded-md border border-border bg-muted text-[11.5px] font-medium text-foreground transition-colors hover:bg-accent"
          >
            <Terminal className="size-3" />
            Terminal
          </button>
        </div>
      ) : null}
    </HoverCardContent>
  )
}

export function CustomWorktreeIdentityHover({
  card,
  branchName,
  closed = false,
  triggerRef,
  children
}: {
  card: WorktreeCardController
  branchName?: string
  closed?: boolean
  triggerRef: React.Ref<HTMLElement>
  children: React.ReactElement<React.RefAttributes<HTMLElement>>
}): React.JSX.Element {
  const hoverControl = card.detailsHoverControl
  const open = !closed && !hoverControl.contextMenuOpen && hoverControl.hoverOpen
  const hoverIntent = useActivityThreadHoverCardIntent({
    open,
    onOpenChange: (next) => {
      if (next && closed) {
        return
      }
      hoverControl.handleHoverOpenChange(next)
    },
    openDelay: 90
  })
  const latched = useLatchedOpen(open)

  return (
    <HoverCard open={open} onOpenChange={hoverIntent.onOpenChange} openDelay={0} closeDelay={170}>
      <HoverCardTrigger asChild {...hoverIntent.triggerHandlers}>
        {React.cloneElement(children, { ref: triggerRef })}
      </HoverCardTrigger>
      {latched ? (
        <CustomWorktreeHoverContent
          card={card}
          branchName={branchName}
          onClose={hoverControl.closeHover}
        />
      ) : null}
    </HoverCard>
  )
}
