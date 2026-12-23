import type { ProjectGroup } from '../../shared/project/groups/project-group-types'
import type { Repo } from '../../shared/repository/repo-types'
import { getDistinctProjectGroups } from '../../shared/project/groups/project-groups'
import { isRepoHiddenFromProjects } from '../../shared/project/catalog/hidden-projects'
import { compareCodePoints, compareSidebarText } from '../../shared/sidebar-list/sorting/text-order'

// An empty allow-list means "no filter", so a group with nothing to list needs an id no project has.
const NO_PROJECT_ID = '\0no-project-in-group'

/** Every group once, parents before their children, in sidebar order. */
export function orderProjectGroups(projectGroups: readonly ProjectGroup[]): ProjectGroup[] {
  const groups = getDistinctProjectGroups(projectGroups)
  const ids = new Set(groups.map((group) => group.id))
  const childrenByParent = new Map<string | null, ProjectGroup[]>()
  for (const group of groups) {
    const parent = group.parentGroupId && ids.has(group.parentGroupId) ? group.parentGroupId : null
    childrenByParent.set(parent, [...(childrenByParent.get(parent) ?? []), group])
  }
  const ordered: ProjectGroup[] = []
  const visit = (parentId: string | null): void => {
    const children = (childrenByParent.get(parentId) ?? []).sort(
      (left, right) =>
        left.tabOrder - right.tabOrder ||
        compareSidebarText(left.name, right.name) ||
        compareCodePoints(left.id, right.id)
    )
    for (const child of children) {
      ordered.push(child)
      visit(child.id)
    }
  }
  visit(null)
  return ordered
}

/** The group and everything nested under it. */
export function getProjectGroupSubtreeIds(
  projectGroups: readonly ProjectGroup[],
  groupId: string
): Set<string> {
  const ids = new Set([groupId])
  let size = 0
  while (size !== ids.size) {
    size = ids.size
    for (const group of projectGroups) {
      if (group.parentGroupId && ids.has(group.parentGroupId)) {
        ids.add(group.id)
      }
    }
  }
  return ids
}

/** Narrows the sidebar's project filter and groups to one group; an unknown group narrows nothing. */
export function narrowToProjectGroup<
  T extends { filterRepoIds: readonly string[]; projectGroups: readonly ProjectGroup[] }
>(
  inputs: T,
  repos: readonly Repo[],
  groupId: string | null
): Pick<T, 'projectGroups'> & { filterRepoIds: string[] } {
  const { filterRepoIds, projectGroups } = inputs
  if (!groupId || !projectGroups.some((group) => group.id === groupId)) {
    return { filterRepoIds: [...filterRepoIds], projectGroups }
  }
  const groupIds = getProjectGroupSubtreeIds(projectGroups, groupId)
  const allowed = filterRepoIds.length > 0 ? new Set(filterRepoIds) : null
  const listed = new Set<string>()
  for (const repo of repos) {
    if (
      repo.projectGroupId &&
      groupIds.has(repo.projectGroupId) &&
      !isRepoHiddenFromProjects(repo) &&
      (!allowed || allowed.has(repo.id))
    ) {
      listed.add(repo.id)
    }
  }
  return {
    filterRepoIds: listed.size > 0 ? [...listed] : [NO_PROJECT_ID],
    projectGroups: projectGroups.filter((group) => groupIds.has(group.id))
  }
}
