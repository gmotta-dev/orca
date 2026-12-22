import React from 'react'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { formatAgentTypeLabel } from '../../../../../../shared/agent-status/presentation/agent-type-label'
import type { DashboardAgentRow } from '@/components/dashboard/rows/dashboard-agent-row'
import { cn } from '@/lib/class-names'

const MAX_CHAT_ICONS = 3

function chatPriorityRank(state: DashboardAgentRow['state']): number {
  if (state === 'working') {
    return 0
  }
  if (state === 'blocked' || state === 'waiting') {
    return 1
  }
  return 2
}

/** Up to 3 native AI brand icons on the right of a custom worktree row; working chats pulse softly. */
export function CustomWorktreeChatIcons({
  agents
}: {
  agents: readonly DashboardAgentRow[]
}): React.JSX.Element | null {
  if (agents.length === 0) {
    return null
  }
  const visible = [...agents]
    .sort((a, b) => chatPriorityRank(a.state) - chatPriorityRank(b.state))
    .slice(0, MAX_CHAT_ICONS)

  return (
    <span
      className="inline-flex shrink-0 items-center gap-[5px] pl-0.5"
      data-custom-worktree-chat-icons=""
    >
      {visible.map((agent) => {
        const working = agent.state === 'working'
        const idle = agent.state === 'done'
        return (
          <span
            key={agent.paneKey}
            aria-label={formatAgentTypeLabel(agent.agentType)}
            className={cn(
              'inline-flex size-[15px] shrink-0 items-center justify-center transition-opacity duration-150',
              working && 'custom-chat-icon-working',
              idle && 'opacity-60 group-hover/worktree-card:opacity-90'
            )}
          >
            <AgentTypeIcon agentType={agent.agentType} size={14} />
          </span>
        )
      })}
    </span>
  )
}
