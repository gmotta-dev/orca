import { cn } from '@/lib/class-names'
import type { CustomWorktreeStatusDot } from '@/components/sidebar/worktree-list/rows/custom-project-boxes'

export function CustomStatusDot({
  status
}: {
  status: CustomWorktreeStatusDot
}): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-block size-1.5 shrink-0 rounded-full',
        status === 'working' && 'bg-agent-working custom-chat-icon-working',
        status === 'needs' && 'bg-agent-question',
        status === 'done' && 'bg-status-success',
        status === 'idle' && 'bg-muted-foreground/45',
        status === 'none' && 'border border-muted-foreground/35 bg-transparent'
      )}
      aria-hidden="true"
      data-custom-status-dot={status}
    />
  )
}
