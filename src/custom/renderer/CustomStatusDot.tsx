import { cn } from '@/lib/class-names'
import { AgentWorkingDot } from './AgentWorkingDot'
import type { CustomWorktreeStatusDot } from '@/components/sidebar/worktree-list/rows/custom-project-boxes'

export function CustomStatusDot({
  status
}: {
  status: CustomWorktreeStatusDot
}): React.JSX.Element {
  if (status === 'working') {
    return <AgentWorkingDot data-custom-status-dot={status} />
  }
  return (
    <span
      className={cn(
        'inline-block size-1.5 shrink-0 rounded-full',
        status === 'needs' && 'bg-agent-question',
        status === 'failed' && 'bg-destructive',
        status === 'done' && 'bg-unread',
        status === 'idle' && 'bg-muted-foreground/45',
        status === 'none' && 'border border-muted-foreground/35 bg-transparent'
      )}
      aria-hidden="true"
      data-custom-status-dot={status}
    />
  )
}
