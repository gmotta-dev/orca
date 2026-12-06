import { Columns2, Maximize2, MoveHorizontal } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import {
  useMarkdownReadingWidthStore,
  type MarkdownReadingWidthMode
} from './markdown-reading-width-store'

const MODE_LABELS: Record<MarkdownReadingWidthMode, string> = {
  compact: 'Reading width: Compact (click for Wide)',
  wide: 'Reading width: Wide (click for Full)',
  full: 'Reading width: Full (click for Compact)'
}

type MarkdownReadingWidthToggleButtonProps = {
  disabled?: boolean
}

export function MarkdownReadingWidthToggleButton({
  disabled = false
}: MarkdownReadingWidthToggleButtonProps): React.JSX.Element {
  const mode = useMarkdownReadingWidthStore((state) => state.mode)
  const cycleMode = useMarkdownReadingWidthStore((state) => state.cycleMode)
  const label = disabled ? 'Reading width is available in rich or preview mode' : MODE_LABELS[mode]

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className={`p-1 rounded hover:bg-accent hover:text-foreground transition-colors flex-shrink-0 disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-muted-foreground ${
              mode !== 'compact' && !disabled
                ? 'bg-accent text-foreground'
                : 'text-muted-foreground'
            }`}
            onClick={cycleMode}
            disabled={disabled}
            aria-label={label}
            data-custom-markdown-width-toggle={mode}
          >
            {mode === 'compact' ? (
              <Columns2 size={14} />
            ) : mode === 'wide' ? (
              <MoveHorizontal size={14} />
            ) : (
              <Maximize2 size={14} />
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={4}>
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
