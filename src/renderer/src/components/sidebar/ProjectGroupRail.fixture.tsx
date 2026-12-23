import React, { useState } from 'react'
import { defineFixture } from '../../component-fixtures/component-fixture'
import type { ProjectGroup } from '../../../../shared/project/groups/project-group-types'
import type { Repo } from '../../../../shared/repository/repo-types'
import SidebarHeader from './chrome/SidebarHeader'
import type { AgentStatusEntry } from '../../../../shared/agent-status/contracts/agent-status-types'
import {
  chatPaneKey,
  structuredAgentSessionTabId
} from '../../../../shared/agent-session/view/structured-agent-session-projection'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { acceptedAgentStatuses } from '@/store/slices/agent-status/status-ownership/accepted-agent-statuses'
import { makeStructuredChatTab } from '@/store/slices/tabs/tab-group.test-fixture'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'
import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import { ProjectGroupRail } from '../../../../custom/renderer/ProjectGroupRail'

const noop = (): void => undefined
const asyncNoop = async (): Promise<void> => undefined

function group(id: string, name: string, icon: string | null, color: string | null): ProjectGroup {
  return {
    id,
    name,
    icon,
    color,
    parentPath: null,
    parentGroupId: null,
    createdFrom: 'manual',
    tabOrder: 0,
    isCollapsed: false,
    createdAt: 0,
    updatedAt: 0
  }
}

const projectGroups = [
  group('a', 'Local Development', 'Code', '#22c55e'),
  group('b', 'Projects', 'Rocket', '#ec4899'),
  group('c', 'Utils', 'Palette', '#8b5cf6'),
  group('d', 'Work', null, null)
]
const manyGroups = [
  ...projectGroups,
  group('e', 'Clients with a rather long group name', 'Briefcase', '#f59e0b'),
  group('f', 'Research', 'Flask', '#3b82f6'),
  group('g', 'Archive', 'Archive', '#1e3a8a'),
  group('h', 'Design', 'Brush', '#fafafa')
]
const reposOf = (groups: ProjectGroup[]): Repo[] =>
  groups.map((item) => ({
    id: item.id,
    path: `/repos/${item.id}`,
    displayName: item.name,
    badgeColor: '#14b8a6',
    addedAt: 0,
    projectGroupId: item.id
  }))

type Chat = [groupId: string, chat: Partial<AgentStatusEntry> | 'unread']

/** One folder workspace per chat, so each group reads real agent rows. */
function activity(chats: Chat[]) {
  const id = (index: number): string => `chat-${index}`
  return {
    folderWorkspaces: chats.map(([projectGroupId, chat], index) =>
      makeFolderWorkspace({
        id: id(index),
        projectGroupId,
        name: id(index),
        folderPath: `/work/${id(index)}`,
        isUnread: chat === 'unread'
      })
    ),
    // A finished chat reports only while its tab is open.
    unifiedTabsByWorktree: Object.fromEntries(
      chats.map((_, index) => {
        const worktreeId = folderWorkspaceKey(id(index))
        const tabId = structuredAgentSessionTabId(id(index))
        return [worktreeId, [makeStructuredChatTab({ id: tabId, entityId: id(index), worktreeId })]]
      })
    ),
    agentStatusByPaneKey: acceptedAgentStatuses(
      chats.flatMap(([, chat], index) => {
        if (chat === 'unread') {
          return []
        }
        const entry: AgentStatusEntry = {
          paneKey: chatPaneKey(id(index)),
          worktreeId: folderWorkspaceKey(id(index)),
          agentType: 'claude',
          prompt: '',
          state: 'done',
          updatedAt: Date.now(),
          stateStartedAt: Date.now(),
          stateHistory: [],
          ...chat
        }
        return [[entry.paneKey, entry] as const]
      })
    )
  }
}

const chats: Chat[] = [
  ['a', { state: 'working' }],
  ['a', { state: 'working' }],
  ['a', 'unread'],
  ['b', { state: 'waiting' }],
  ['b', { state: 'working' }],
  ['c', 'unread'],
  ['d', { state: 'done' }],
  ['e', { state: 'working', workingMode: 'monitoring' }],
  ['f', { state: 'done', interrupted: true }]
]

function Rail({ initial }: { initial: string | null }): React.JSX.Element {
  const [active, setActive] = useState(initial)
  return (
    <div className="bg-worktree-sidebar px-1 pb-2 text-worktree-sidebar-foreground">
      <SidebarHeader collapsible onWorkspaceBoardMenuOpenChange={noop} />
      <ProjectGroupRail
        defaultHostId="local"
        activeGroupId={active}
        onSelect={setActive}
        actions={{
          handleRefreshProjectGroup: asyncNoop,
          handleRenameProjectGroup: noop,
          handleDeleteProjectGroup: noop
        }}
      />
    </div>
  )
}

const store = {
  projectGroups,
  repos: reposOf(projectGroups),
  ...activity(chats),
  groupBy: 'repo' as const,
  settings: {
    ...getDefaultSettings('/home/me'),
    experimentalNewWorktreeCardStyle: true,
    experimentalWorktreeCardCustom: true
  }
}

export const all = defineFixture({ width: 280, store, render: () => <Rail initial={null} /> })
export const selected = defineFixture({ width: 280, store, render: () => <Rail initial="b" /> })
export const narrow = defineFixture({ width: 220, store, render: () => <Rail initial="d" /> })
export const menu = defineFixture({
  width: 280,
  store,
  render: () => <Rail initial={null} />,
  interact: (frame) => {
    frame
      .querySelector('[aria-haspopup="menu"]')
      ?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
  }
})

const manyStore = { ...store, projectGroups: manyGroups, repos: reposOf(manyGroups) }
const hover = (frame: HTMLElement): Promise<void> => {
  frame
    .querySelector('[data-project-group-bubble]')
    ?.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
  return new Promise((resolve) => setTimeout(resolve, 500))
}
export const many = defineFixture({
  width: 280,
  store: manyStore,
  render: () => <Rail initial="g" />
})
export const panel = defineFixture({
  width: 280,
  store: manyStore,
  render: () => <Rail initial="b" />,
  interact: hover
})
