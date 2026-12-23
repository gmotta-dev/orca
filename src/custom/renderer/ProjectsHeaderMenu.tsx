import React, { Suspense, useCallback, useRef, useState } from 'react'
import {
  Bell,
  ChevronsDownUp,
  ChevronsUpDown,
  Ellipsis,
  FolderPlus,
  Plus,
  SlidersHorizontal,
  SquareMousePointer
} from 'lucide-react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { openWorkspaceCreationComposerWithTourHandoff } from '@/components/contextual-tours/workspace-creation-tour-handoff'
import {
  AddRemoteHostDialog,
  type AddRemoteHostMode
} from '@/components/sidebar/host-admission/ssh/AddRemoteHostDialog'
import { LayoutInspectorContent } from '@/components/sidebar/layout/SidebarLayoutInspector'
import { useWorkspaceOptionsFilterBadge } from '@/components/sidebar/worktree-list/controls/use-workspace-options-filter-badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverAnchor } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { formatOptionalPrimaryShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useProjectsHeaderStore } from './projects-header-store'

const LazyWorkspaceOptions = lazyWithRetry(
  () =>
    import('@/components/sidebar/worktree-list/controls/workspace-options-menu-items').then(
      (m) => ({ default: m.WorkspaceOptionsMenuItems })
    ),
  { reloadKey: 'projects-header-workspace-options' }
)
const LazyAddProject = lazyWithRetry(
  () =>
    import('@/components/sidebar/project-admission/menu/AddProjectMenuOpenContent').then((m) => ({
      default: m.AddProjectMenuOpenContent
    })),
  { reloadKey: 'projects-header-add-project' }
)

export function ProjectsHeaderMenu({
  showActivity,
  activityBadgeTarget,
  activitySummaryTarget,
  onMenuOpenChange
}: {
  showActivity: boolean
  activityBadgeTarget?: React.Ref<HTMLSpanElement>
  activitySummaryTarget?: React.Ref<HTMLSpanElement>
  onMenuOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const trigger = useRef<HTMLButtonElement>(null)
  const openLayoutOnClose = useRef(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [layoutOpen, setLayoutOpen] = useState(false)
  const [remoteHostMode, setRemoteHostMode] = useState<AddRemoteHostMode | null>(null)
  const keybindings = useAppStore((s) => s.keybindings)
  const collapse = useProjectsHeaderStore((s) => s.collapse)
  const { activeFilterCount, showClearProjectFilter } = useWorkspaceOptionsFilterBadge()
  const createShortcut = formatOptionalPrimaryShortcutLabel('workspace.create', keybindings)
  const collapseShortcut = formatOptionalPrimaryShortcutLabel(
    'sidebar.projects.toggleCollapse',
    keybindings
  )
  const label = t('projectsHeaderMenu.label', 'Projects menu')
  const layoutLabel = t('sidebarLayout.editSidebarLayout', 'Edit sidebar layout')
  const changeOpen = useCallback(
    (open: boolean) => {
      setMenuOpen(open)
      onMenuOpenChange(open)
    },
    [onMenuOpenChange]
  )

  return (
    <>
      <Popover open={layoutOpen} onOpenChange={setLayoutOpen}>
        <DropdownMenu modal={false} open={menuOpen} onOpenChange={changeOpen}>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <PopoverAnchor asChild>
                  <Button
                    ref={trigger}
                    type="button"
                    variant="ghost-muted"
                    size="icon-xs"
                    className="relative shrink-0"
                    aria-label={label}
                    data-workspace-board-preserve-open=""
                    data-contextual-tour-target="workspace-create-control"
                  >
                    <Ellipsis className="size-3.5" />
                    <span
                      ref={activityBadgeTarget}
                      className="pointer-events-none absolute inset-0"
                    />
                  </Button>
                </PopoverAnchor>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {label}
            </TooltipContent>
          </Tooltip>
          <DropdownMenuContent
            side="bottom"
            align="start"
            sideOffset={6}
            className="w-64"
            data-workspace-board-preserve-open=""
            onCloseAutoFocus={(event) => {
              // Focus returning to the trigger would dismiss a panel opened any earlier.
              if (openLayoutOnClose.current) {
                openLayoutOnClose.current = false
                event.preventDefault()
                setLayoutOpen(true)
              }
            }}
          >
            <DropdownMenuItem onSelect={() => openWorkspaceCreationComposerWithTourHandoff()}>
              <Plus />
              {t('auto.components.sidebar.SidebarHeader.92154beb7e', 'New workspace')}
              {createShortcut && <DropdownMenuShortcut>{createShortcut}</DropdownMenuShortcut>}
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <FolderPlus />
                {t('auto.components.sidebar.SidebarHeader.addProject', 'Add project')}
              </DropdownMenuSubTrigger>
              <Suspense fallback={null}>
                <LazyAddProject
                  asSubmenu
                  defaultHostId={null}
                  onOpenEntryRequest={(entryRequest) =>
                    appStoreActions.openModal('add-repo', { entryRequest })
                  }
                  onOpenRemoteHostDialog={setRemoteHostMode}
                  onCloseMenu={() => changeOpen(false)}
                  preserveWorkspaceBoardOpen
                />
              </Suspense>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            {showActivity && (
              <DropdownMenuItem onSelect={() => appStoreActions.setSidebarBody('agents')}>
                <Bell />
                {t('dashboard.sidebar.openActivity', 'View activity')}
                <DropdownMenuShortcut>
                  <span ref={activitySummaryTarget} />
                </DropdownMenuShortcut>
              </DropdownMenuItem>
            )}
            {collapse && (
              <DropdownMenuItem onSelect={collapse.onToggle}>
                {collapse.allCollapsed ? <ChevronsUpDown /> : <ChevronsDownUp />}
                {collapse.allCollapsed
                  ? t(
                      'auto.components.sidebar.SidebarHeader.expandAllProjects',
                      'Expand all projects'
                    )
                  : t(
                      'auto.components.sidebar.SidebarHeader.collapseAllProjects',
                      'Collapse all projects'
                    )}
                {collapseShortcut && (
                  <DropdownMenuShortcut>{collapseShortcut}</DropdownMenuShortcut>
                )}
              </DropdownMenuItem>
            )}
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <SlidersHorizontal />
                {activeFilterCount > 0
                  ? t(
                      'auto.components.sidebar.SidebarWorkspaceOptionsMenu.optionsFilterCount',
                      'Workspace options ({{count}} filters)',
                      {
                        count: activeFilterCount,
                        defaultValue_one: 'Workspace options ({{count}} filter)'
                      }
                    )
                  : t(
                      'auto.components.sidebar.SidebarWorkspaceOptionsMenu.9919ae1082',
                      'Workspace options'
                    )}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent
                scrollable
                collisionPadding={8}
                className="w-72 pb-2"
                data-workspace-board-preserve-open=""
              >
                <Suspense fallback={null}>
                  <LazyWorkspaceOptions
                    preserveWorkspaceBoardOpen
                    showClearProjectFilter={showClearProjectFilter}
                  />
                </Suspense>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem
              onSelect={() => {
                openLayoutOnClose.current = true
              }}
            >
              <SquareMousePointer />
              {layoutLabel}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {layoutOpen && (
          <LayoutInspectorContent
            label={layoutLabel}
            trigger={trigger}
            close={() => setLayoutOpen(false)}
          />
        )}
      </Popover>
      <AddRemoteHostDialog mode={remoteHostMode} onOpenChange={setRemoteHostMode} />
    </>
  )
}
