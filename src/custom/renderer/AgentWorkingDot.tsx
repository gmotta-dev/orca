import React from 'react'
import { handlePulseAnimationStart } from '@/components/ui/shared-animation-clock'
import { cn } from '@/lib/class-names'
import { observeOffscreenAnimation } from '@/lib/window-activity/offscreen-animation-pause'

/** The one agent "working" mark: a yellow dot that blinks in step with every other one on screen. */
export function AgentWorkingDot({
  className,
  ...rest
}: Omit<React.ComponentProps<'span'>, 'ref' | 'children' | 'onAnimationStart'>): React.JSX.Element {
  return (
    <span
      ref={observeOffscreenAnimation}
      aria-hidden="true"
      data-agent-working-dot=""
      {...rest}
      onAnimationStart={handlePulseAnimationStart}
      className={cn(
        'agent-working-pulse block size-1.5 shrink-0 rounded-full bg-agent-working',
        className
      )}
    />
  )
}
