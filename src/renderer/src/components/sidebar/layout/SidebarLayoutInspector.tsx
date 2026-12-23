import { Suspense, useRef, useState, type RefObject } from 'react'
import { SquareMousePointer } from 'lucide-react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { useAppStore } from '@/store'
import { selectDrawsWorktreeCardCustom } from '@/store/appearance/worktree-card-style'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'

const LayoutPanel = lazy(() => import('./LayoutPanel'))

export function SidebarLayoutInspector() {
  const custom = useAppStore(selectDrawsWorktreeCardCustom)
  const t = useTranslate()
  if (!custom) {
    return null
  }
  return <Inspector label={t('sidebarLayout.editSidebarLayout', 'Edit sidebar layout')} />
}

function Inspector({ label }: { label: string }) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              ref={trigger}
              size="icon-xs"
              variant={open ? 'secondary' : 'ghost-muted'}
              aria-label={label}
              aria-pressed={open}
              data-workspace-board-preserve-open=""
            >
              <SquareMousePointer className="size-3.5" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      {open && (
        <LayoutInspectorContent label={label} trigger={trigger} close={() => setOpen(false)} />
      )}
    </Popover>
  )
}

function measure(button: HTMLElement | null) {
  const shell = button?.closest('[data-sidebar-content-shell]')
  if (!button || !shell) {
    return { root: null, sideOffset: 8 }
  }
  const gap = shell.getBoundingClientRect().right - button.getBoundingClientRect().right
  return {
    root: shell.querySelector<HTMLElement>('[data-worktree-custom-style]'),
    sideOffset: Math.max(8, gap + 8)
  }
}

/** Mount only while open: it measures the sidebar around its trigger once. */
export function LayoutInspectorContent({
  label,
  trigger,
  close
}: {
  label: string
  trigger: RefObject<HTMLElement | null>
  close: () => void
}) {
  const [{ root, sideOffset }] = useState(() => measure(trigger.current))
  return (
    <PopoverContent
      aria-label={label}
      data-sidebar-layout-editor=""
      side="right"
      align="start"
      sideOffset={sideOffset}
      collisionPadding={8}
      tone="panel"
      className="w-[354px] max-w-[calc(100vw-16px)]"
      onInteractOutside={(event) => {
        if (event.target instanceof Node && root?.contains(event.target)) {
          event.preventDefault()
        }
      }}
    >
      <Suspense fallback={<div className="p-3 text-xs">{label}</div>}>
        <LayoutPanel root={root} close={close} />
      </Suspense>
    </PopoverContent>
  )
}
