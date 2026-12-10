import { PanelLeftOpen } from 'lucide-react'
import { useAppStore } from '@/store/index'
import { setLeftPaneCollapsed } from './left-pane-collapse-store'

type CollapsedLeftPaneStripProps = {
  worktreeId: string
  hiddenGroupIds: readonly string[]
}

export function CollapsedLeftPaneStrip({
  worktreeId,
  hiddenGroupIds
}: CollapsedLeftPaneStripProps): React.JSX.Element {
  const hiddenTabCount = useAppStore((state) => {
    const tabs = state.unifiedTabsByWorktree[worktreeId]
    if (!tabs || tabs.length === 0) {
      return 0
    }
    let count = 0
    for (const tab of tabs) {
      if (hiddenGroupIds.includes(tab.groupId)) {
        count += 1
      }
    }
    return count
  })

  const restore = (): void => {
    setLeftPaneCollapsed(worktreeId, false)
  }

  return (
    <div
      data-custom-collapsed-left-pane-strip="true"
      className="flex w-7 shrink-0 flex-col items-center border-r border-border bg-tab-bar select-none"
    >
      <button
        type="button"
        onClick={restore}
        title="Restore left panel (Ctrl+Alt+X)"
        aria-label="Restore left panel"
        className="flex h-(--workspace-tab-row-height) w-full shrink-0 items-center justify-center border-b border-border text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
      >
        <PanelLeftOpen className="size-3.5" />
      </button>
      <button
        type="button"
        onClick={restore}
        title="Restore left panel (Ctrl+Alt+X)"
        aria-label="Restore left panel"
        className="flex flex-1 w-full flex-col items-center justify-start gap-2 pt-2.5 text-muted-foreground/75 transition-colors hover:bg-accent/40 hover:text-foreground"
      >
        {hiddenTabCount > 0 ? (
          <span className="inline-flex min-w-4 items-center justify-center rounded-sm bg-muted px-1 py-0.5 text-[10px] font-medium leading-none text-muted-foreground">
            {hiddenTabCount}
          </span>
        ) : null}
      </button>
    </div>
  )
}
