import { lazy, Suspense, useState } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

// Lazy-load the per-round diagnostics modal so message rows pay zero scan or render cost until clicked.
const LazyNativeChatTurnOrcaModal = lazy(() =>
  import('./NativeChatTurnOrcaModal').then((mod) => ({ default: mod.NativeChatTurnOrcaModal }))
)

export function NativeChatTurnOrcaAction({
  sessionId,
  timestamp
}: {
  sessionId: string
  timestamp?: number
}): React.JSX.Element {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label="Inspect round X-Ray and token usage"
            onClick={(event) => {
              event.stopPropagation()
              setOpen(true)
            }}
            className="group flex size-6 shrink-0 items-center justify-center rounded-md text-chat-foreground-faint transition-colors hover:bg-sky-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <svg
              width="16"
              height="13"
              viewBox="0 0 40 32"
              fill="none"
              aria-hidden="true"
              className="transition-transform duration-150 group-hover:scale-110"
            >
              <path
                d="M17.5 8.5 C18.5 3.2 22.8 3.6 22 9.4 Z"
                fill="#111827"
                stroke="#38bdf8"
                strokeWidth="1.4"
              />
              <path
                d="M28.5 16.5 L36.5 11.2 C35.5 14.5 34.4 16 33.4 16.6 C34.4 17.3 35.5 18.8 36.5 22 L28.5 17.6 Z"
                fill="#111827"
                stroke="#38bdf8"
                strokeWidth="1.4"
              />
              <ellipse
                cx="18.2"
                cy="16.8"
                rx="12"
                ry="8.8"
                fill="#111827"
                stroke="#38bdf8"
                strokeWidth="1.5"
              />
              <path
                d="M7.5 18.2 C9.5 23.4 16.8 25.2 23.8 23 C20.8 20.6 15.8 19.6 11.4 19.6 C9.6 19.6 8.3 19.1 7.5 18.2 Z"
                fill="#f8fafc"
              />
              <ellipse
                cx="15.2"
                cy="13.4"
                rx="3.1"
                ry="1.8"
                transform="rotate(-14 15.2 13.4)"
                fill="#f8fafc"
              />
              <circle cx="11.4" cy="15.6" r="1.5" fill="#020617" />
              <circle cx="10.9" cy="15.1" r="0.55" fill="#ffffff" />
              <ellipse cx="12.6" cy="18.1" rx="1.6" ry="0.9" fill="#fb7185" fillOpacity="0.72" />
            </svg>
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          Round X-Ray &amp; Diagnostics
        </TooltipContent>
      </Tooltip>

      {open ? (
        <Suspense fallback={null}>
          <LazyNativeChatTurnOrcaModal
            open={open}
            onOpenChange={setOpen}
            sessionId={sessionId}
            messageTimestampMs={timestamp}
          />
        </Suspense>
      ) : null}
    </>
  )
}
