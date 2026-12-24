import React from 'react'
import { isSecondaryAppWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { Layers, Plus, RefreshCw, Palette, Shapes, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { useAppStore } from '@/store'
import { IconLibraryPicker } from '@/components/repo/IconLibraryPicker'
import { REPO_COLORS } from '../../../../../../shared/repository/appearance/repo-badge-color'
import {
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuContent,
  DropdownMenuItem
} from '@/components/ui/dropdown-menu'
import { applyMultiRepoProjectUpgradeResult } from '@/lib/workspace/project-group-upgrade'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { useTranslate } from '@/i18n/use-translate'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import { getFolderProjectGroupRefreshHandler } from './project-group-folder-refresh'
import { stopRepoHeaderMenuEvent } from './header-event-guards'

export function ProjectGroupHeaderMenuContent({
  customAppearance,
  groupId,
  hostId,
  label,
  projectGroup,
  onCreateWorkspace,
  onRefreshProjectGroup,
  onRename,
  onDelete
}: {
  customAppearance?: boolean
  groupId: string
  hostId?: ExecutionHostId
  label: string
  projectGroup: ProjectGroup | null
  onCreateWorkspace?: (projectGroup: ProjectGroup) => void
  onRefreshProjectGroup?: (projectGroup: ProjectGroup) => void
  onRename: (groupId: string, currentName: string, hostId?: ExecutionHostId) => void
  onDelete: (groupId: string, groupName: string, hostId?: ExecutionHostId) => void
}): React.JSX.Element {
  const t = useTranslate()
  const save = async (updates: Partial<Pick<ProjectGroup, 'icon' | 'color'>>): Promise<void> => {
    if (!(await useAppStore.getState().updateProjectGroup(groupId, updates, { hostId }))) {
      toast.error(t('customGroup.failed', 'Could not save group appearance'))
    }
  }
  const auto = t('customGroup.auto', 'Automatic')
  const onRefresh = getFolderProjectGroupRefreshHandler(projectGroup, onRefreshProjectGroup)
  const canUpgradeToMultiRepo = Boolean(
    projectGroup &&
    projectGroup.createdFrom === 'folder-scan' &&
    projectGroup.parentPath &&
    !projectGroup.parentGroupId &&
    !projectGroup.connectionId &&
    (!hostId || hostId === LOCAL_EXECUTION_HOST_ID)
  )
  const handleUpgrade = (): void => {
    void window.api.projectGroups
      .upgradeToMultiRepoProject({ groupId })
      .then(async (result) => {
        if (result.upgraded) {
          await applyMultiRepoProjectUpgradeResult(result)
          if (result.sessionRekeyFailed) {
            toast.warning(
              t(
                'settings.projectGroup.upgradedToMultiRepoSessionRekeyWarning',
                'Upgraded "{{name}}" to a Multi-Repo Project, but existing chats could not be re-linked yet. Restart Orca to finish linking them.',
                { name: label }
              )
            )
          } else {
            toast.success(
              t(
                'settings.projectGroup.upgradedToMultiRepo',
                'Upgraded "{{name}}" to a Multi-Repo Project',
                { name: label }
              )
            )
          }
        }
      })
      .catch((error: unknown) => {
        toast.error(readIpcErrorDetail(error) ?? String(error))
      })
  }
  return (
    <DropdownMenuContent
      align="end"
      side="bottom"
      sideOffset={6}
      // Why: Radix portals keep React bubbling through the project header; block menu events from arming row drag/collapse.
      onPointerDown={stopRepoHeaderMenuEvent}
      onMouseDown={stopRepoHeaderMenuEvent}
      onPointerUp={stopRepoHeaderMenuEvent}
      onMouseUp={stopRepoHeaderMenuEvent}
      onClick={stopRepoHeaderMenuEvent}
      onKeyDown={stopRepoHeaderMenuEvent}
    >
      {onCreateWorkspace && projectGroup && (
        <DropdownMenuItem onSelect={() => onCreateWorkspace(projectGroup)}>
          <Plus className="size-3.5" />
          {t('auto.components.sidebar.SidebarHeader.92154beb7e', 'New workspace')}
        </DropdownMenuItem>
      )}
      {customAppearance && projectGroup && (
        <>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Shapes className="size-3.5" />
              {t('customGroup.icon', 'Group icon')}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-80 p-2" scrollable>
              <DropdownMenuItem onSelect={() => void save({ icon: null })}>{auto}</DropdownMenuItem>
              <IconLibraryPicker
                selected={projectGroup.icon}
                onPick={(icon) => void save({ icon: icon.type === 'image' ? icon.src : icon.name })}
              />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Palette className="size-3.5" />
              {t('customGroup.color', 'Group color')}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent scrollable>
              <DropdownMenuRadioGroup
                value={projectGroup.color ?? ''}
                onValueChange={(color) => void save({ color: color || null })}
              >
                <DropdownMenuRadioItem value="">{auto}</DropdownMenuRadioItem>
                {REPO_COLORS.map((color) => (
                  <DropdownMenuRadioItem key={color} value={color}>
                    <span className="size-3.5 rounded-full" style={{ backgroundColor: color }} />
                    {color}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          {(projectGroup.icon || projectGroup.color) && (
            <DropdownMenuItem onSelect={() => void save({ color: null, icon: null })}>
              <RotateCcw className="size-3.5" />
              {t('customGroup.reset', 'Reset group appearance')}
            </DropdownMenuItem>
          )}
        </>
      )}
      {canUpgradeToMultiRepo ? (
        <DropdownMenuItem onSelect={handleUpgrade}>
          <Layers className="size-3.5" />
          {t('settings.projectGroup.upgradeButton', 'Upgrade to Multi-Repo Project')}
        </DropdownMenuItem>
      ) : null}
      {onRefresh ? (
        <DropdownMenuItem onSelect={onRefresh}>
          <RefreshCw className="size-3.5" />
          {t('auto.components.sidebar.WorktreeList.refreshProjectGroup', 'Refresh projects')}
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuItem onSelect={() => onRename(groupId, label, hostId)}>
        {t('auto.components.sidebar.WorktreeList.4d7b73658c', 'Rename group')}
      </DropdownMenuItem>
      {/* Another window may show only some of the group's projects. */}
      {!isSecondaryAppWindow() && (
        <DropdownMenuItem variant="destructive" onSelect={() => onDelete(groupId, label, hostId)}>
          {t('auto.components.sidebar.WorktreeList.902115cdbe', 'Delete group')}
        </DropdownMenuItem>
      )}
    </DropdownMenuContent>
  )
}
