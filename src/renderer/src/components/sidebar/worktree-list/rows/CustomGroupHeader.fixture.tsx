import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type { GroupHeaderRow } from '../../../../../../shared/sidebar-list/row-types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import { layoutSizes } from '../../layout/sidebar-layout'
import { estimateRenderRowSize } from '../viewport/virtual-rows'
import { renderWorktreeSectionHeaderRow } from './SectionHeader'
import type { SectionHeaderRowContext } from './section-header-row-context'

const noop = (): void => undefined

function repo(id: string, icon: string, badgeColor: string): Repo {
  return {
    id,
    path: `/repos/${id}`,
    displayName: id,
    badgeColor,
    addedAt: 0,
    repoIcon: { type: 'lucide', name: icon }
  }
}

const api = repo('API', 'Rocket', '#ec4899')
const web = repo('Web', 'Bot', '#14b8a6')
const docs = repo('Docs', 'Palette', '#8b5cf6')
const repos = [api, web, docs]

function groupRow(
  name: string,
  icon: string,
  color: string,
  projects: Repo[],
  depth = 0
): GroupHeaderRow {
  return {
    type: 'header',
    key: `group:${name}`,
    label: name,
    count: projects.length,
    icon: { kind: 'project' },
    projectGroupRepos: projects,
    projectGroupDepth: depth,
    projectGroup: {
      id: name,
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
}

function repoRow(item: Repo, depth: number): GroupHeaderRow {
  return {
    type: 'header',
    key: `repo:${item.id}`,
    label: item.displayName,
    count: 1,
    icon: { kind: 'project' },
    repo: item,
    projectGroupDepth: depth
  }
}

const rows: GroupHeaderRow[] = [
  groupRow('Local Development', 'Code', '#22c55e', [api, web]),
  repoRow(api, 1),
  groupRow('Nested', 'Folder', '#38bdf8', [web], 1),
  repoRow(web, 2),
  groupRow('Utils', 'Palette', '#8b5cf6', repos),
  groupRow('A project group with a very long name', 'Layers', '#ec4899', repos),
  repoRow(docs, 0)
]

const collapsedGroups = new Set([
  'group:Utils',
  'group:A project group with a very long name',
  ...repos.map((item) => `repo:${item.id}`)
])

const empty = new Map<string, never>()
const ctx = {
  customCardStyle: true,
  groupBy: 'repo',
  collapsedGroups,
  workspaceStatuses: [],
  projectGroups: [],
  folderWorkspacePathStatuses: {},
  headerDrag: {
    canReorderRepoHeaders: false,
    canReorderProjectGroupHeaders: false,
    repoHeaderIndexByRepoId: empty,
    repoHeaderBucketByRepoId: empty,
    projectGroupHeaderIndexByGroupId: empty,
    projectGroupHeaderBucketByGroupId: empty,
    repoHeaderSectionEndByRepoId: empty,
    projectGroupHeaderSectionEndByGroupId: empty,
    rootProjectHeaderSectionEndByKey: empty,
    rootProjectHeaderCountByOccurrenceKey: empty,
    sidebarRepoHeaderIdsByBucket: empty,
    sidebarProjectGroupHeaderIdsByBucket: empty
  },
  projectActions: { getWorktreeVisibilityDefaults: noop },
  toggleGroupWithScrollAnchor: noop
} as unknown as SectionHeaderRowContext

function GroupHeaders(): React.JSX.Element {
  const sizes = layoutSizes({})
  const heights = rows.map((_, index) => estimateRenderRowSize(rows, index, 0, null, true, sizes))
  const starts = heights.map((_, index) => heights.slice(0, index).reduce((a, b) => a + b, 0))
  return (
    <div
      data-worktree-custom-style=""
      className="relative bg-worktree-sidebar text-worktree-sidebar-foreground"
      style={{ height: heights.reduce((a, b) => a + b, 0) }}
    >
      {rows.map((row, index) =>
        renderWorktreeSectionHeaderRow({
          ctx,
          row,
          vItem: {
            key: row.key,
            index,
            start: starts[index],
            end: starts[index] + heights[index],
            size: heights[index],
            lane: 0
          },
          isActiveStickyHeader: false,
          hasStickyHost: false,
          stickyPush: null,
          hasHeaderTopSpacing: index > 0,
          collapsibleHeaderKeys: new Set(rows.map((item) => item.key)),
          measureVirtualRowElement: noop
        })
      )}
    </div>
  )
}

export const groups = defineFixture({
  width: 337,
  store: { repos },
  render: () => <GroupHeaders />
})

export const hovered = defineFixture({
  width: 337,
  store: { repos },
  render: () => <GroupHeaders />,
  interact: (frame) => {
    frame
      .querySelectorAll<HTMLElement>('[data-custom-group-header] [data-repo-header-actions] button')
      .item(2)
      ?.focus()
  }
})
