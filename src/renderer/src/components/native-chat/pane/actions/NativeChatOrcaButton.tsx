import { lazy, Suspense, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

// Lazy-load the per-chat diagnostics dialog so open chat tabs pay zero scan or render cost until clicked.
const LazyNativeChatOrcaModal = lazy(() =>
  import('./NativeChatOrcaModal').then((mod) => ({ default: mod.NativeChatOrcaModal }))
)

export function NativeChatOrcaButton({ sessionId }: { sessionId: string }): React.JSX.Element {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="pane-title"
            size="icon-xs"
            aria-label="Chat X-Ray and Diagnostics"
            onClick={(event) => {
              event.stopPropagation()
              setOpen(true)
            }}
          >
            <svg width="15" height="12" viewBox="0 0 36 28" fill="none" aria-hidden="true">
              <ellipse
                cx="17"
                cy="15"
                rx="11"
                ry="8"
                fill="currentColor"
                fillOpacity="0.22"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path
                d="M16 7 C17 2 21 3 20 8 Z"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="1.4"
              />
              <path
                d="M27 15 L34 10 L32 15 L34 20 Z"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="1.4"
              />
              <ellipse cx="14" cy="19" rx="5.5" ry="2.8" fill="currentColor" fillOpacity="0.85" />
              <circle cx="10.5" cy="14" r="1.4" fill="currentColor" />
            </svg>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={4}>
          Chat X-Ray &amp; Diagnostics
        </TooltipContent>
      </Tooltip>

      {open ? (
        <Suspense fallback={null}>
          <LazyNativeChatOrcaModal open={open} onOpenChange={setOpen} sessionId={sessionId} />
        </Suspense>
      ) : null}
    </>
  )
}
