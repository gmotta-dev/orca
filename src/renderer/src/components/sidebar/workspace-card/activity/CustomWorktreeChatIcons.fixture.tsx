import { useAppStore } from '@/store'
import { defineFixture } from '../../../../component-fixtures/component-fixture'
import {
  FIXTURE_REPO,
  makeWorktree,
  seedWorkspaces,
  type WorkspaceSeed
} from '../../worktree-card-slot-fixture-seeds'
import type { AgentChildWorkView } from '../../../../../../shared/agent-status/child-work/agent-status-child-work-view'
import WorktreeCard from '../surface/WorktreeCard'

const now = Date.now()
const claude = { agentType: 'claude', minutesAgo: 3 } as const
const codex = { agentType: 'codex', minutesAgo: 5 } as const
const SEEDS: WorkspaceSeed[] = [
  {
    id: 'chat-icons-one-running',
    name: 'one-running-one-seen',
    agents: [
      { ...claude, state: 'working' },
      { ...claude, state: 'done' }
    ]
  },
  {
    id: 'chat-icons-subagent',
    name: 'running-with-subagent',
    agents: [
      { ...claude, state: 'working' },
      { ...claude, state: 'done' }
    ]
  },
  {
    id: 'chat-icons-finished',
    name: 'one-running-one-finished',
    agents: [
      { ...claude, state: 'working' },
      { ...codex, state: 'done', unread: true }
    ]
  },
  {
    id: 'chat-icons-needs',
    name: 'needs-you-and-failed',
    agents: [
      { ...claude, state: 'blocked' },
      { ...codex, state: 'done', failed: true }
    ]
  },
  {
    id: 'chat-icons-done',
    name: 'finished-not-seen',
    agents: [{ ...claude, state: 'done', unread: true }]
  },
  {
    id: 'chat-icons-failed',
    name: 'failed',
    agents: [{ ...codex, state: 'done', failed: true }]
  },
  { id: 'chat-icons-seen', name: 'all-seen', agents: [{ ...claude, state: 'done' }] }
]

function subagent(id: string, agentType: string): AgentChildWorkView {
  return {
    id,
    providerId: `task-${id}`,
    kind: 'agent',
    name: `sample-${id}`,
    agentType,
    state: 'working',
    membership: 'live',
    firstObservedAt: now,
    observedAt: now,
    stoppable: true,
    invocation: { invocationId: `spawn-${id}`, generation: 1 }
  }
}

function setup(): void {
  seedWorkspaces(SEEDS, now)
  useAppStore.setState((state) => ({
    settings: state.settings
      ? {
          ...state.settings,
          experimentalNewWorktreeCardStyle: true,
          experimentalWorktreeCardCustom: true
        }
      : null,
    worktreeCardProperties: ['status', 'inline-agents'],
    agentStatusByPaneKey: state.agentStatusByPaneKey.replace(
      [...state.agentStatusByPaneKey.entries()].map(([key, entry]) => [
        key,
        entry.worktreeId === 'chat-icons-subagent' && entry.state === 'working'
          ? { ...entry, children: [subagent('a', 'workflow'), subagent('b', 'claude')] }
          : entry
      ])
    )
  }))
}

export const chatStatusDots = defineFixture({
  width: 320,
  setup,
  render: () => (
    <div className="flex flex-col gap-1 bg-worktree-sidebar p-2 text-worktree-sidebar-foreground">
      {SEEDS.map((seed, index) => (
        <WorktreeCard
          key={seed.id}
          worktree={makeWorktree(seed, now)}
          repo={FIXTURE_REPO}
          hideRepoBadge
          isActive={index === 1}
          flushSurface
          nativeDragEnabled={false}
        />
      ))}
    </div>
  )
})
