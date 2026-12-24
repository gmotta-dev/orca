import type React from 'react'
import { MainSidebarBotsSection } from './sidebar-lazy-sections'
import { LoadingMarker, SidebarLoadingBoundary } from './SidebarLoadingStatus'
import { SidebarBotsSplit } from './SidebarBotsSplit'

/** The main window's Bots section: Custom's fixed rail, or upstream's resizable split. */
export function SidebarMainBotsSlot({
  rail,
  sidebarOpen,
  standalone,
  onOpenBot,
  ...split
}: {
  rail: boolean
  sidebarOpen: boolean
  onOpenBot: () => void
} & Omit<React.ComponentProps<typeof SidebarBotsSplit>, 'children'>): React.JSX.Element {
  const body = (
    <SidebarLoadingBoundary section="bots">
      <MainSidebarBotsSection.WithFallback
        rail={rail}
        recoveryEnabled={sidebarOpen}
        sidebarOpen={sidebarOpen}
        fallback={<LoadingMarker active={sidebarOpen} />}
        onOpenBot={onOpenBot}
        reorderable={!rail && !standalone}
        standalone={standalone}
      />
    </SidebarLoadingBoundary>
  )
  return rail ? (
    body
  ) : (
    <SidebarBotsSplit {...split} standalone={standalone}>
      {body}
    </SidebarBotsSplit>
  )
}
