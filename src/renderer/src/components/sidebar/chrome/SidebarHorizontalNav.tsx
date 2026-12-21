import React from 'react'
import { BookOpen, CalendarClock, Files, Smartphone } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { SetupGuideSidebarEntry } from '../../setup-guide/SetupGuideSidebarEntry'

const AgentDashboardSidebarEntry = lazyWithRetry(
  () => import('../../dashboard/sidebar/AgentDashboardSidebarEntry')
)

const LazySidebarTaskNavButton = lazyWithRetry(
  () => import('./SidebarTaskNavButton').then((m) => ({ default: m.SidebarTaskNavButton })),
  { reloadKey: 'sidebar-task-nav-button' }
)

type SidebarHorizontalNavProps = {
  appRailVisible: boolean
  showArtifactsButton: boolean
  showSkillsButton: boolean
  showAutomationsButton: boolean
  showMobileButton: boolean
  showAgentDashboardButton: boolean
  artifactsActive: boolean
  skillsActive: boolean
  automationsActive: boolean
  mobileActive: boolean
  mobileBadgeVisible: boolean
  onDismissMobileBadge: () => void
  onOpenArtifacts: () => void
  onOpenSkills: () => void
  onOpenAutomations: () => void
  onOpenMobile: () => void
  onHideArtifacts: () => void
  onHideSkills: () => void
  onHideAutomations: () => void
  onHideMobile: () => void
  renderHideMenu: (onHide: () => void) => React.ReactNode
}

export function SidebarHorizontalNav(props: SidebarHorizontalNavProps): React.JSX.Element {
  const t = useTranslate()
  const shortcuts = [
    {
      visible: props.showArtifactsButton,
      label: t('auto.components.sidebar.SidebarNav.artifacts', 'Artifacts'),
      Icon: Files,
      active: props.artifactsActive,
      open: props.onOpenArtifacts,
      hide: props.onHideArtifacts
    },
    {
      visible: props.showSkillsButton,
      label: t('auto.components.sidebar.SidebarNav.skills', 'Skills'),
      Icon: BookOpen,
      active: props.skillsActive,
      open: props.onOpenSkills,
      hide: props.onHideSkills
    },
    {
      visible: props.showAutomationsButton,
      label: t('auto.components.sidebar.SidebarNav.f323383e9a', 'Automations'),
      Icon: CalendarClock,
      active: props.automationsActive,
      open: props.onOpenAutomations,
      hide: props.onHideAutomations
    },
    {
      visible: props.showMobileButton,
      label: t('auto.components.sidebar.SidebarNav.1b5c41caee', 'Orca Mobile'),
      Icon: Smartphone,
      active: props.mobileActive,
      open: () => {
        props.onDismissMobileBadge()
        props.onOpenMobile()
      },
      hide: props.onHideMobile
    }
  ]

  return (
    <div data-contextual-tour-target="sidebar-navigation" className="px-2">
      <SetupGuideSidebarEntry />
      {!props.appRailVisible && (
        <div className="flex items-center gap-1 py-1 empty:hidden">
          <React.Suspense fallback={null}>
            <LazySidebarTaskNavButton horizontal />
          </React.Suspense>
          {shortcuts.map(
            ({ visible, label, Icon, active, open, hide }) =>
              visible && (
                <ContextMenu key={label}>
                  <Tooltip>
                    <ContextMenuTrigger asChild>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={label}
                          aria-current={active ? 'page' : undefined}
                          onClick={open}
                          className="sidebar-rail-action"
                        >
                          <Icon className="size-[18px]" />
                          {Icon === Smartphone && props.mobileBadgeVisible && (
                            <span className="absolute right-1 top-1 size-1.5 rounded-full bg-blue-400" />
                          )}
                        </button>
                      </TooltipTrigger>
                    </ContextMenuTrigger>
                    <TooltipContent side="bottom" sideOffset={4}>
                      {label}
                    </TooltipContent>
                  </Tooltip>
                  {props.renderHideMenu(hide)}
                </ContextMenu>
              )
          )}
        </div>
      )}
      {props.showAgentDashboardButton && (
        <React.Suspense fallback={null}>
          <AgentDashboardSidebarEntry />
        </React.Suspense>
      )}
    </div>
  )
}
