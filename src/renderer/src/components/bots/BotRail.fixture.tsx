import { defineFixture } from '../../component-fixtures/component-fixture'
import { stubBots } from '../../component-fixtures/fixture-bots'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'
import { acceptedAgentStatuses } from '@/store/slices/agent-status/status-ownership/accepted-agent-statuses'
import type { AgentStatusEntry } from '../../../../shared/agent-status/contracts/agent-status-types'
import { chatPaneKey } from '../../../../shared/agent-session/view/chat-pane-address'
import { mascotAvatar } from '../../../../shared/bot-avatar'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { makeTestBot } from '../../../../shared/bots/bot.test-fixture'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { ConfirmationDialogProvider } from '../dismiss/confirmation/confirmation-dialog'
import { SidebarBotsSection } from './SidebarBotsSection'
import { BOT_FOLDER_KEY, notifyBotFolders } from './bot-folder-preference'
import { botSidebarEntryKey } from './bot-sidebar-entry-keys'

const NOW = Date.now()
const bots = (
  [
    ['writer', 'Writer', 'K2'],
    ['social', 'Social', 'H1'],
    ['ads', 'Ads', 'B1'],
    ['seo', 'SEO', 'T1'],
    ['reports', 'Reports', 'F1'],
    ['sheets', 'Spreadsheets', 'A1'],
    ['triage', 'Issue triage', 'Q1'],
    ['replies', 'Replies', 'T1'],
    ['refunds', 'Refunds', 'M1'],
    ['finance', 'Finance', 'M1'],
    ['agenda', 'Agenda', 'B1']
  ] as const
).map(([id, name, avatar], order) =>
  makeTestBot({
    id,
    name,
    avatar: mascotAvatar(avatar),
    folderWorkspaceId: `fw-${id}`,
    chatSessionId: `chat-${id}`,
    sidebarOrder: order
  })
)
const folder = (name: string, ids: string[]) => ({
  id: name,
  name,
  icon: 'Layers',
  folded: false,
  keys: ids.map((id) => botSidebarEntryKey(bots.find((bot) => bot.id === id)!))
})
const layout = {
  folders: [
    folder('Marketing', ['writer', 'social', 'ads', 'seo']),
    folder('Data', ['reports', 'sheets']),
    folder('Support', ['triage', 'replies', 'refunds']),
    folder('Later', [])
  ],
  loose: []
}
const chat: BotGroup = {
  id: 'rail-crew',
  name: 'Launch crew',
  hostId: 'local',
  folderWorkspaceId: 'fw-rail-crew',
  members: ['ads', 'reports', 'finance'].map((botId) => ({
    botId,
    sessionId: `rail-crew-${botId}`
  })),
  replyMode: { kind: 'mentions' },
  revision: 1,
  folder: 'rail-crew',
  createdAt: 1
}
const status = (id: string, state: AgentStatusEntry['state']): AgentStatusEntry => ({
  paneKey: chatPaneKey(`chat-${id}`),
  worktreeId: folderWorkspaceKey(`fw-${id}`),
  agentType: 'claude',
  prompt: '',
  state,
  updatedAt: NOW,
  stateStartedAt: NOW,
  stateHistory: []
})
const statuses = [
  status('social', 'working'),
  status('finance', 'working'),
  status('triage', 'waiting')
]

const until = async (find: () => Element | null | undefined): Promise<HTMLElement> => {
  for (;;) {
    const found = find()
    if (found instanceof HTMLElement) {
      return found
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}
const cluster = (scope: ParentNode, name: string) =>
  scope.querySelector(`[data-bot-cluster="folder:${name}"]`)

const rail = (interact?: (frame: HTMLElement) => Promise<void>) =>
  defineFixture({
    width: 300,
    store: {
      folderWorkspaces: [...bots, chat].map((bot) =>
        makeFolderWorkspace({
          id: bot.folderWorkspaceId,
          projectGroupId: 'bots',
          name: bot.name,
          folderPath: `/home/me/.orca/bots/${bot.id}`,
          isUnread: bot.id === 'sheets'
        })
      ),
      agentStatusByPaneKey: acceptedAgentStatuses(statuses.map((entry) => [entry.paneKey, entry]))
    },
    setup: () => {
      localStorage.setItem(BOT_FOLDER_KEY, JSON.stringify(layout))
      notifyBotFolders()
      stubBots(bots, undefined, { results: { 'bots.groups.list': { groups: [chat] } } })
    },
    render: () => (
      <ConfirmationDialogProvider>
        <div className="bg-worktree-sidebar py-2 text-worktree-sidebar-foreground">
          <SidebarBotsSection rail onOpenBot={() => {}} />
        </div>
      </ConfirmationDialogProvider>
    ),
    interact
  })

export const closed = rail()
export const railMenu = rail(async (frame) => {
  ;(await until(() => cluster(frame, 'Marketing'))).click()
})
export const panelMenu = rail(async (frame) => {
  await until(() => cluster(frame, 'Marketing'))
  frame.querySelector<HTMLElement>('button[aria-expanded]')?.click()
  const list = await until(() => document.querySelector('[data-bot-sidebar-list]'))
  ;(await until(() => cluster(list, 'Marketing'))).click()
})
