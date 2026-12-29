import React from 'react'
import { formatAgentTypeLabel } from '../../../../../../shared/agent-status/presentation/agent-type-label'
import { ChatIconStatus, chatLines } from '../../../../../../custom/renderer/ChatIconStatus'
import type { SlotAgentSignals } from '../slots/worktree-card-slot-agent-signals'
import { cn } from '@/lib/class-names'

const MAX_CHAT_ICONS = 3

/** Up to 3 native AI brand icons on the right of a custom worktree row, one per chat. */
export function CustomWorktreeChatIcons({
  signals
}: {
  signals: SlotAgentSignals
}): React.JSX.Element | null {
  const visible = chatLines(signals.lines).slice(0, MAX_CHAT_ICONS)
  if (visible.length === 0) {
    return null
  }

  return (
    <span
      className="inline-flex shrink-0 items-center gap-[5px] pl-0.5"
      data-custom-worktree-chat-icons=""
    >
      {visible.map(({ agent, status }) => (
        <span
          key={agent.paneKey}
          aria-label={formatAgentTypeLabel(agent.agentType)}
          className={cn(
            'relative inline-flex size-[15px] shrink-0 items-center justify-center transition-opacity duration-150',
            status === null && 'opacity-60 group-hover/worktree-card:opacity-90'
          )}
        >
          <ChatIconStatus agentType={agent.agentType} status={status} size={14} />
        </span>
      ))}
    </span>
  )
}
