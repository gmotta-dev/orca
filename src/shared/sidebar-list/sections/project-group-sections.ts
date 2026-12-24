import type { OccurrenceSectionPath } from '../lineage/worktree-occurrence-plan'
import type { RenderableFolderWorkspace } from '../folders/folder-workspace-lanes'
import type { ProjectGroup } from '../../project/groups/project-group-types'
import type { ProjectOrderBy } from '../../ui-chrome/ui-chrome-types'
import { getDistinctProjectGroups } from '../../project/groups/project-groups'
import { getProjectGroupHeaderKey } from './group-keys'
import { appendOrderedGroups } from './group-sections'
import type { SectionAppendContext } from './group-sections'
import type { OrderedGroupEntry } from './worktree-group-entry'
import { appendWorktreeRows } from './row-builders'
import { getFolderLaneSectionKey } from '../folders/folder-workspace-occurrences'
import { walkProjectGroupTree } from './project-group-tree'
import {
  compareRecentRank,
  createRecentRankLookup,
  withRepoSectionDisplayLabels
} from './project-section-order'

export function appendProjectGroupSections(
  ctx: SectionAppendContext,
  args: {
    orderedGroups: OrderedGroupEntry[]
    projectGroups: readonly ProjectGroup[]
    folderWorkspaces: readonly RenderableFolderWorkspace[]
    hideEmptyGroups: boolean
    hiddenGroupIds: ReadonlySet<string>
    projectOrderBy: ProjectOrderBy
    repoOrder: Map<string, number> | undefined
    /** List projects at the root; only a group's own folder workspaces keep its header. */
    flatten?: boolean
  }
): void {
  const { result, collapsedGroups } = ctx
  // Folder membership is already resolved above grouping; only count here (#15362).
  const folderCountByGroupId = new Map<string, number>()
  for (const pair of args.folderWorkspaces) {
    const groupId = pair.folderWorkspace.projectGroupId
    folderCountByGroupId.set(groupId, (folderCountByGroupId.get(groupId) ?? 0) + 1)
  }
  const flatKeys: string[] = []
  walkProjectGroupTree(
    {
      entries: args.orderedGroups,
      projectGroups: args.projectGroups,
      folderCountByGroupId,
      hideEmptyGroups: args.hideEmptyGroups,
      hiddenGroupIds: args.hiddenGroupIds,
      projectOrderBy: args.projectOrderBy,
      repoOrder: args.repoOrder
    },
    {
      group: (projectGroup, treeDepth, treeCount, projects) => {
        const key = getProjectGroupHeaderKey(projectGroup.id)
        const folderCount = folderCountByGroupId.get(projectGroup.id) ?? 0
        if (args.flatten && folderCount === 0) {
          return true
        }
        const depth = args.flatten ? 0 : treeDepth
        const count = args.flatten ? folderCount : treeCount
        result.push({
          type: 'header',
          key,
          label: projectGroup.name,
          count,
          icon: { kind: 'project' },
          projectGroup,
          projectGroupRepos: projects
            .slice(0, 2)
            .flatMap(([, entry]) => (entry.repo ? [entry.repo] : [])),
          projectGroupDepth: depth
        })
        if (collapsedGroups.has(key)) {
          return args.flatten === true
        }
        // The group's folders, with whatever is nested under them, precede its projects.
        appendWorktreeRows(result, ctx.repoOf, ctx.occurrencePlan, {
          collapsedGroups,
          groupDepth: depth + 1,
          sectionKey: getFolderLaneSectionKey(projectGroup.id),
          hostContextLabelByWorktreeIdentity: ctx.mixedWorktreeHostContextLabels,
          folderPairByIdentity: ctx.folderPairByIdentity
        })
        return true
      },
      projects: (entries, depth) => {
        if (args.flatten) {
          flatKeys.push(...entries.map(([key]) => key))
        } else {
          appendOrderedGroups(ctx, entries, depth)
        }
      }
    }
  )
  if (args.flatten) {
    const entryByKey = new Map(args.orderedGroups.map((entry) => [entry[0], entry]))
    const entries = flatKeys.flatMap((key) => {
      const entry = entryByKey.get(key)
      return entry ? [entry] : []
    })
    if (args.projectOrderBy === 'recent') {
      const rankOf = createRecentRankLookup<OrderedGroupEntry>()
      entries.sort((left, right) => compareRecentRank(rankOf(left), rankOf(right)))
    }
    appendOrderedGroups(ctx, withRepoSectionDisplayLabels(entries))
  }
}

/** The same group parents used by section emission, including missing-parent roots. */
export function getProjectGroupOccurrencePaths(projectGroups: readonly ProjectGroup[]) {
  const groupsById = new Map(projectGroups.map((group) => [group.id, group]))
  const paths = new Map<string, OccurrenceSectionPath>()
  for (const group of getDistinctProjectGroups(projectGroups)) {
    const pending: ProjectGroup[] = []
    const seen = new Set<string>()
    let current: ProjectGroup | undefined = group
    while (current && !paths.has(current.id) && !seen.has(current.id)) {
      seen.add(current.id)
      pending.push(current)
      current = current.parentGroupId ? groupsById.get(current.parentGroupId) : undefined
    }
    let parent = current ? paths.get(current.id) : undefined
    for (let index = pending.length - 1; index >= 0; index -= 1) {
      const entry = pending[index]
      const path: OccurrenceSectionPath = { key: getProjectGroupHeaderKey(entry.id), parent }
      paths.set(entry.id, path)
      parent = path
    }
  }
  return paths
}
