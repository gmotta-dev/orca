import React from 'react'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import type { DashboardAgentRow } from '@/components/dashboard/rows/dashboard-agent-row'
import type { SlotLineSignal } from '@/components/sidebar/workspace-card/slots/worktree-card-slot-signal'
import { cn } from '@/lib/class-names'
import { AgentWorkingDot } from './AgentWorkingDot'

export type ChatStatus = 'working' | 'needs' | 'failed' | 'unread'

export type ChatLine = { agent: DashboardAgentRow; status: ChatStatus | null }

const DOT_CLASS: Record<Exclude<ChatStatus, 'working'>, string> = {
  needs: 'bg-agent-question',
  failed: 'bg-destructive',
  unread: 'bg-unread'
}

const STATUS_RANK: Record<ChatStatus, number> = { working: 0, needs: 1, failed: 1, unread: 2 }

const DOT_CORNER_CLASS = 'pointer-events-none absolute -right-[1.5px] -bottom-[1.5px]'

const DOT_CUTOUT_CLASS =
  'mask-[radial-gradient(circle_at_calc(100%-1.5px)_calc(100%-1.5px),transparent_4px,#000_4.5px)]'

/** One line per chat, busiest first. Subagents run inside their parent's chat, so they get none. */
export function chatLines(
  lines: readonly { agent: DashboardAgentRow; signal: SlotLineSignal }[]
): ChatLine[] {
  return lines
    .filter(({ agent }) => agent.rowSource !== 'subagent')
    .map(({ agent, signal: { kind } }) => ({
      agent,
      status: kind === 'seen' || kind === 'idle' ? null : kind
    }))
    .sort((a, b) => rank(a.status) - rank(b.status))
}

function rank(status: ChatStatus | null): number {
  return status ? STATUS_RANK[status] : 3
}

/** Agent brand icon with its chat's status dot on the bottom-right corner. */
export function ChatIconStatus({
  agentType,
  status,
  size
}: {
  agentType: DashboardAgentRow['agentType']
  status: ChatStatus | null
  size: number
}): React.JSX.Element {
  return (
    <>
      <span
        data-chat-icon=""
        className={cn('inline-flex items-center justify-center', status && DOT_CUTOUT_CLASS)}
      >
        <AgentTypeIcon agentType={agentType} size={size} />
      </span>
      {status === 'working' ? (
        <AgentWorkingDot data-chat-status={status} className={DOT_CORNER_CLASS} />
      ) : status ? (
        <span
          aria-hidden="true"
          data-chat-status={status}
          className={cn('size-1.5 rounded-full', DOT_CORNER_CLASS, DOT_CLASS[status])}
        />
      ) : null}
    </>
  )
}
