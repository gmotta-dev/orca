import React, { useId } from 'react'
import { ChevronRight } from 'lucide-react'
import { create } from 'zustand'
import { cn } from '@/lib/class-names'

/** What the user folded or unfolded, kept while Orca runs so switching workspaces does not reset it. */
const useSectionOpenStore = create<{ openByKey: Record<string, boolean> }>(() => ({
  openByKey: {}
}))

export function PrPanelSection({
  sectionKey,
  title,
  count,
  defaultOpen,
  summary,
  action,
  children
}: {
  sectionKey: string
  title: string
  count?: string
  defaultOpen: boolean
  summary?: React.ReactNode
  /** Sits beside the fold button, since a button cannot hold another. */
  action?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const contentId = useId()
  const open = useSectionOpenStore((state) => state.openByKey[sectionKey]) ?? defaultOpen
  return (
    <section className="border-b border-border">
      <div className="flex items-center pr-2 transition-colors hover:bg-accent/40">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? contentId : undefined}
          className="flex h-9 min-w-0 flex-1 items-center gap-2 pr-1 pl-3 text-left text-xs outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
          onClick={() =>
            useSectionOpenStore.setState((state) => ({
              openByKey: { ...state.openByKey, [sectionKey]: !open }
            }))
          }
        >
          <ChevronRight
            aria-hidden="true"
            className={cn(
              'size-3 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
              open && 'rotate-90'
            )}
          />
          <span className="font-medium text-foreground">{title}</span>
          {count ? (
            <span className="text-2xs tabular-nums text-muted-foreground">{count}</span>
          ) : null}
          <span className="flex-1" />
          {summary}
        </button>
        {action}
      </div>
      {open ? (
        <div id={contentId} className="@container pb-1.5">
          {children}
        </div>
      ) : null}
    </section>
  )
}
