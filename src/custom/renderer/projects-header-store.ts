import { useEffect } from 'react'
import { create } from 'zustand'

type ProjectsCollapse = { allCollapsed: boolean; onToggle: () => void }

/** Links the Projects header to the list, which owns the groups and the rendered rows. */
export const useProjectsHeaderStore = create<{
  groupsTarget: HTMLElement | null
  collapse: ProjectsCollapse | null
}>(() => ({ groupsTarget: null, collapse: null }))

export function setProjectsHeaderGroupsTarget(groupsTarget: HTMLElement | null): void {
  useProjectsHeaderStore.setState({ groupsTarget })
}

export function usePublishProjectsCollapse(
  available: boolean,
  allCollapsed: boolean,
  onToggle: () => void
): void {
  useEffect(() => {
    useProjectsHeaderStore.setState({ collapse: available ? { allCollapsed, onToggle } : null })
    return () => useProjectsHeaderStore.setState({ collapse: null })
  }, [allCollapsed, available, onToggle])
}
