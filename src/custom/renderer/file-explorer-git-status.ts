import { useMemo } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { GitBranchChangeEntry } from '../../shared/git/diff/git-diff-compare-types'
import type { GitStatusEntry } from '../../shared/git/status/git-status-types'
import { buildFolderStatusMap, buildStatusMap } from '../../shared/git/status/git-path-decoration'

const NO_GIT_STATUS_ENTRIES: GitStatusEntry[] = []
const NO_GIT_BRANCH_CHANGE_ENTRIES: GitBranchChangeEntry[] = []

/** Merges uncommitted git status with branch-compare entries so File Explorer matches Source Control. */
export function useFileExplorerGitStatusMaps(
  activeWorktreeId: string | null,
  showGitDecorations: boolean
) {
  const entries = useAppStoreKey('gitStatusByWorktree', (byWorktree) =>
    activeWorktreeId && showGitDecorations
      ? (byWorktree[activeWorktreeId] ?? NO_GIT_STATUS_ENTRIES)
      : NO_GIT_STATUS_ENTRIES
  )
  const branchEntries = useAppStoreKey('gitBranchChangesByWorktree', (byWorktree) =>
    activeWorktreeId && showGitDecorations
      ? (byWorktree[activeWorktreeId] ?? NO_GIT_BRANCH_CHANGE_ENTRIES)
      : NO_GIT_BRANCH_CHANGE_ENTRIES
  )

  const mergedEntries = useMemo(() => {
    if (branchEntries.length === 0) {
      return entries
    }
    if (entries.length === 0) {
      return branchEntries
    }
    const uncommittedPaths = new Set(entries.map((entry) => entry.path))
    return [...entries, ...branchEntries.filter((entry) => !uncommittedPaths.has(entry.path))]
  }, [entries, branchEntries])

  const statusByRelativePath = useMemo(() => buildStatusMap(mergedEntries), [mergedEntries])
  const folderStatusByRelativePath = useMemo(
    () => buildFolderStatusMap(mergedEntries),
    [mergedEntries]
  )

  return { statusByRelativePath, folderStatusByRelativePath }
}
