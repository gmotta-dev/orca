import { branchRefLabel } from '../git/refs/branch-ref-label'

/** Converts a workspace label into a kebab-case git branch name while preserving `/` namespace segments. */
export function slugifyWorkspaceNameToBranch(label: string): string {
  return label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split('/')
    .map((segment) =>
      segment
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
    )
    .filter((segment) => segment.length > 0)
    .join('/')
}

export function extractLocalBranchNameFromRef(refName: string): string {
  if (refName.startsWith('refs/remotes/')) {
    return refName.replace(/^refs\/remotes\/[^/]+\//, '')
  }
  const label = branchRefLabel(refName)
  return label.replace(/^origin\//, '')
}
