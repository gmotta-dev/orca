import { Suspense, useRef, useState } from 'react'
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
  const [sideOffset, setSideOffset] = useState(8)
  const [root, setRoot] = useState<HTMLElement | null>(null)
  function change(next: boolean) {
    const button = trigger.current
    if (next && button) {
      const shell = button.closest('[data-sidebar-content-shell]')
      setRoot(shell?.querySelector<HTMLElement>('[data-worktree-custom-style]') ?? null)
      setSideOffset(
        shell
          ? Math.max(
              8,
              shell.getBoundingClientRect().right - button.getBoundingClientRect().right + 8
            )
          : 8
      )
    }
    setOpen(next)
  }
  return (
    <Popover open={open} onOpenChange={change}>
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
        {open && (
          <Suspense fallback={<div className="p-3 text-xs">{label}</div>}>
            <LayoutPanel root={root} close={() => change(false)} />
          </Suspense>
        )}
      </PopoverContent>
    </Popover>
  )
}
