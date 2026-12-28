import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type { PRCheckDetail } from '../../../../../../shared/github/checks/check-types'
import type { PRMergeableState } from '../../../../../../shared/github/pull-requests/pull-request-types'
import type { ChecksPanelActiveContentModel } from './active-content-props'
import { ConfirmationDialogProvider } from '@/components/dismiss/confirmation/confirmation-dialog'
import { ChecksPanelActiveContent } from './active-content'

// Synthetic data only: invented repository, branch, commits and paths.
const noop = (): void => {}
const oid = (digit: string): string => digit.repeat(40)
const minutesAgo = (minutes: number): number => Date.now() - minutes * 60_000

type Scenario = {
  mergeable?: PRMergeableState
  unpushed?: boolean
  unpulled?: number
  behind?: number
  files?: number
  failing?: boolean
  baseMissing?: boolean
}

const FILES = [
  { path: 'src/overlay/overlay-filter.ts', status: 'modified', added: 148, removed: 32 },
  { path: 'src/overlay/rules/apply-rule.ts', status: 'added', added: 96 },
  { path: 'src/components/FilterPanel.tsx', status: 'modified', added: 61, removed: 40 },
  { path: 'src/overlay/legacy-filter.ts', status: 'deleted', removed: 13 },
  { path: 'src/styles/overlay.css', status: 'modified', added: 35 }
] as const

function installApi({ unpushed, behind = 0, files, baseMissing }: Scenario): void {
  const entries = files
    ? Array.from({ length: files }, (_, index) => ({
        path: `src/generated/file-${index}.ts`,
        status: 'modified' as const,
        added: 3
      }))
    : [...FILES]
  const pushedCommits = [
    { id: oid('a'), subject: 'Apply rule when overlay filter changes', timestamp: minutesAgo(5) },
    { id: oid('b'), subject: 'Extract rule matching', timestamp: minutesAgo(60) },
    { id: oid('c'), subject: 'Add filter panel controls', timestamp: minutesAgo(180) }
  ].map((commit) => ({ ...commit, parentIds: [], message: commit.subject, pushed: true }))
  const localCommits = unpushed
    ? [
        { id: oid('e'), subject: 'Handle empty filter list' },
        { id: oid('f'), subject: 'Fix rule order' }
      ].map((commit) => ({ ...commit, parentIds: [], message: commit.subject, pushed: false }))
    : []
  const items = [...localCommits, ...pushedCommits]
  window.api.git.branchCompare = async () => ({
    summary: {
      baseRef: 'origin/main',
      baseOid: oid('0'),
      compareRef: 'overlay-filter-apply-rule',
      headOid: items[0].id,
      mergeBase: oid('0'),
      changedFiles: entries.length,
      status: baseMissing ? 'invalid-base' : 'ready'
    },
    entries
  })
  window.api.git.history = async () => ({
    items,
    hasIncomingChanges: false,
    hasOutgoingChanges: Boolean(unpushed),
    hasMore: false,
    limit: 100,
    branch: {
      baseRef: { id: 'refs/remotes/origin/main', name: 'origin/main' },
      ahead: items.length,
      behind,
      unpushed: localCommits.length
    }
  })
  window.api.gh.workItemByOwnerRepo = async () => ({
    id: 'pr-22',
    type: 'pr',
    number: 22,
    title: 'Overlay filter apply rule',
    state: 'open',
    url: 'https://github.com/example/sample/pull/22',
    labels: ['enhancement', 'overlay'],
    labelColors: { enhancement: 'a2eeef', overlay: 'd876e3' },
    updatedAt: new Date(minutesAgo(5)).toISOString(),
    author: null
  })
}

function panelModel(scenario: Scenario): ChecksPanelActiveContentModel {
  const mergeable = scenario.mergeable ?? 'MERGEABLE'
  const check: PRCheckDetail = {
    name: 'verify',
    status: 'completed',
    conclusion: scenario.failing ? 'failure' : 'success',
    url: 'https://example.com/check'
  }
  const activeReview = {
    provider: 'github',
    number: 22,
    title: 'Overlay filter apply rule',
    state: 'open',
    url: 'https://github.com/example/sample/pull/22',
    status: scenario.failing ? 'failure' : 'success',
    updatedAt: new Date(minutesAgo(5)).toISOString(),
    mergeable,
    mergeStateStatus: mergeable === 'MERGEABLE' ? 'CLEAN' : undefined,
    baseRefName: 'main',
    headSha: oid('a'),
    ...(mergeable === 'CONFLICTING'
      ? {
          conflictSummary: {
            baseRef: 'main',
            baseCommit: '0000000',
            commitsBehind: 4,
            files: ['src/overlay/overlay-filter.ts', 'src/components/FilterPanel.tsx']
          }
        }
      : {})
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a fixture supplies only the fields this screen reads.
  return {
    activeConflictReview: mergeable === 'CONFLICTING' ? activeReview : null,
    activeGitLabReview: null,
    activeReview,
    activeWorktree: {
      id: 'fixture-worktree',
      path: '/sample/worktree',
      branch: 'overlay-filter-apply-rule',
      head: oid(scenario.unpushed ? 'e' : 'a')
    },
    activeWorktreeId: 'fixture-worktree',
    agentComposerState: null,
    branch: 'overlay-filter-apply-rule',
    canTargetPRComments: true,
    canUnlinkReview: true,
    checks: [check],
    checksLoaded: true,
    comments: [],
    commentsLoaded: true,
    fetchPRForBranch: async () => null,
    getGitLabProjectRef: () => null,
    gitLabPipelineCheck: null,
    handleAddPRComment: async () => ({ ok: true }),
    handleLoadCheckDetails: async () => null,
    handlePullBranch: async () => {},
    handleRefresh: noop,
    isPanelVisible: true,
    ownerTarget: { kind: 'local' },
    pr: { ...activeReview, checksStatus: activeReview.status },
    pushBeforeCreatePullRequest: async () => true,
    refreshHostedReviewAfterMutation: async () => {},
    remoteStatusInvalidation: {
      hasUpstream: true,
      ahead: scenario.unpushed ? 2 : 0,
      behind: scenario.unpulled ?? 0
    },
    repo: { id: 'fixture-repo', path: '/sample/repo', worktreeBaseRef: 'origin/main' },
    setChecksPanelContentRef: noop,
    settings: null,
    sourceControlAiActionsVisible: true,
    stateRequestKey: 'fixture'
  } as unknown as ChecksPanelActiveContentModel
}

const panel = (scenario: Scenario, width = 400) =>
  defineFixture({
    width,
    setup: () => installApi(scenario),
    render: () => (
      <ConfirmationDialogProvider>
        <div className="bg-sidebar text-foreground">
          <ChecksPanelActiveContent
            model={panelModel(scenario)}
            refreshError={null}
            coldChecks={false}
            coldComments={false}
            commentsError={null}
          />
        </div>
      </ConfirmationDialogProvider>
    ),
    interact: async (frame) => {
      await new Promise((resolve) => setTimeout(resolve, 100))
      for (const button of frame.querySelectorAll('button')) {
        if (button.textContent?.startsWith('Commits') && scenario.unpushed) {
          button.click()
        }
      }
    }
  })

export const ready = panel({})
export const unpushed = panel({ unpushed: true })
export const unpushedNarrow = panel({ unpushed: true, unpulled: 3 }, 280)
export const conflicting = panel({ mergeable: 'CONFLICTING' })
export const checking = panel({ mergeable: 'UNKNOWN' })
export const behindWithFailedCheck = panel({ behind: 4, failing: true, unpulled: 2 })
export const manyFiles = panel({ files: 240 })
export const baseMissing = panel({ baseMissing: true })
