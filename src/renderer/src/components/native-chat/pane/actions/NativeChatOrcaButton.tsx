import { lazy, Suspense, useState } from 'react'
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
          <button
            type="button"
            aria-label="Chat X-Ray and Diagnostics"
            onClick={(event) => {
              event.stopPropagation()
              setOpen(true)
            }}
            className="group mr-0.5 inline-flex h-6 items-center gap-1 rounded-md border border-sky-400/35 bg-gradient-to-b from-sky-500/15 to-slate-900/40 px-1.5 text-2xs font-medium text-sky-200 transition hover:border-sky-400/65 hover:from-sky-400/25 hover:to-sky-950/50 hover:text-sky-100"
          >
            <svg
              width="20"
              height="16"
              viewBox="0 0 40 32"
              fill="none"
              aria-hidden="true"
              className="shrink-0 transition-transform duration-200 group-hover:-translate-y-px group-hover:scale-105"
            >
              {/* Dorsal fin */}
              <path
                d="M17.5 8.5 C18.5 3.2 22.8 3.6 22 9.4 Z"
                fill="#111827"
                stroke="#38bdf8"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              {/* Tail fluke */}
              <path
                d="M28.5 16.5 L36.5 11.2 C35.5 14.5 34.4 16 33.4 16.6 C34.4 17.3 35.5 18.8 36.5 22 L28.5 17.6 Z"
                fill="#111827"
                stroke="#38bdf8"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              {/* Main chubby body */}
              <ellipse
                cx="18.2"
                cy="16.8"
                rx="12"
                ry="8.8"
                fill="#111827"
                stroke="#38bdf8"
                strokeWidth="1.35"
              />
              {/* Soft sky highlight on back */}
              <path
                d="M11.5 10.6 C14.8 8.8 20.5 8.8 24.5 10.7"
                stroke="#7dd3fc"
                strokeOpacity="0.55"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              {/* White belly */}
              <path
                d="M7.5 18.2 C9.5 23.4 16.8 25.2 23.8 23 C20.8 20.6 15.8 19.6 11.4 19.6 C9.6 19.6 8.3 19.1 7.5 18.2 Z"
                fill="#f8fafc"
              />
              {/* White eye patch */}
              <ellipse
                cx="15.2"
                cy="13.4"
                rx="3.1"
                ry="1.8"
                transform="rotate(-14 15.2 13.4)"
                fill="#f8fafc"
              />
              {/* Cute eye with sparkle */}
              <circle cx="11.4" cy="15.6" r="1.5" fill="#020617" />
              <circle cx="10.9" cy="15.1" r="0.55" fill="#ffffff" />
              {/* Rosy cheek */}
              <ellipse cx="12.6" cy="18.1" rx="1.6" ry="0.9" fill="#fb7185" fillOpacity="0.72" />
              {/* Pectoral fin */}
              <ellipse
                cx="19.6"
                cy="22.8"
                rx="3.2"
                ry="1.5"
                transform="rotate(24 19.6 22.8)"
                fill="#111827"
                stroke="#38bdf8"
                strokeWidth="1"
              />
            </svg>
            <span className="leading-none">X-Ray</span>
          </button>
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
