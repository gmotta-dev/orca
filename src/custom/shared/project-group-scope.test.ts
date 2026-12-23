import { describe, expect, it } from 'vitest'
import type { ProjectGroup } from '../../shared/project/groups/project-group-types'
import type { Repo } from '../../shared/repository/repo-types'
import type { Worktree } from '../../shared/worktree/types'
import { planSidebarRows } from '../../shared/sidebar-list/sidebar-row-plan'
import { cloneDefaultWorkspaceStatuses } from '../../shared/workspace/status/workspace-statuses'
import { narrowToProjectGroup } from './project-group-scope'

const group = (
  id: string,
  tabOrder: number,
  parentGroupId: string | null = null
): ProjectGroup => ({
  id,
  name: id,
  parentPath: null,
  parentGroupId,
  createdFrom: 'manual',
  tabOrder,
  isCollapsed: false,
  color: null,
  createdAt: 0,
  updatedAt: 0
})
const repo = (id: string, projectGroupId: string | null): Repo => ({
  id,
  path: `/repos/${id}`,
  displayName: id,
  badgeColor: '#737373',
  addedAt: 0,
  projectGroupId
})
const worktree = (repoId: string, lastActivityAt: number): Worktree =>
  ({
    id: `${repoId}::/${repoId}`,
    repoId,
    path: `/${repoId}`,
    displayName: repoId,
    lastActivityAt,
    hostId: 'local'
  }) as Worktree

const projectGroups = [
  group('work', 0),
  group('clients', 0, 'work'),
  group('home', 1),
  group('bare', 2)
]
const repos = [
  repo('api', 'work'),
  repo('shop', 'clients'),
  repo('blog', 'home'),
  repo('loose', null)
]

const narrowedIds = (groupId: string | null, filterRepoIds: string[] = []): string[] =>
  narrowToProjectGroup({ filterRepoIds, projectGroups }, repos, groupId).filterRepoIds

describe('narrowToProjectGroup', () => {
  it('lists a group with its nested groups, inside the user filter', () => {
    expect(narrowedIds('work')).toEqual(['api', 'shop'])
    expect(narrowedIds('work', ['shop', 'blog'])).toEqual(['shop'])
    expect(narrowedIds(null, ['blog'])).toEqual(['blog'])
    expect(narrowedIds('deleted')).toEqual([])
  })

  it('never turns an empty group into an unfiltered list', () => {
    for (const ids of [narrowedIds('bare'), narrowedIds('home', ['api'])]) {
      expect(ids).toHaveLength(1)
      expect(repos.map((entry) => entry.id)).not.toContain(ids[0])
    }
  })
})

describe('flattened project groups', () => {
  const headers = (projectOrderBy: 'manual' | 'recent', collapsed: string[] = []) =>
    planSidebarRows({
      groupBy: 'repo',
      sortBy: 'recent',
      worktrees: [
        worktree('api', 10),
        worktree('shop', 40),
        worktree('blog', 30),
        worktree('loose', 20)
      ],
      repoMap: new Map(repos.map((entry) => [entry.id, entry])),
      repos,
      repoOrder: new Map(repos.map((entry, index) => [entry.id, index])),
      prGroupOf: () => 'in-progress',
      workspaceStatuses: cloneDefaultWorkspaceStatuses(),
      projectOrderBy,
      lineageById: {},
      worktreeMap: new Map(),
      nestLineage: true,
      projectGroups,
      flattenProjectGroups: true,
      placeholderRepoIds: new Set(),
      importedWorktreesByRepo: new Map(),
      newExternalWorktreesInboxByRepo: new Map(),
      pendingCreations: [],
      folderWorkspaces: [],
      defaultHostId: 'local',
      pinnedDisplayPolicy: 'single-location',
      filterRepoIds: []
    })
      .render(new Set(collapsed))
      .flatMap((row) =>
        row.type === 'header' ? [`${row.repo?.id ?? row.key}@${row.projectGroupDepth ?? 0}`] : []
      )

  it('keeps every project at the root, by recency across groups, even under a collapsed group', () => {
    expect(headers('recent', ['project-group:work'])).toEqual([
      'shop@0',
      'blog@0',
      'loose@0',
      'api@0'
    ])
  })

  it('keeps each group’s projects together in manual order', () => {
    const order = headers('manual')
    expect([...order].sort()).toEqual(['api@0', 'blog@0', 'loose@0', 'shop@0'])
    expect(order.indexOf('shop@0')).toBe(order.indexOf('api@0') + 1)
  })
})
