import { toast } from 'sonner'
import { codeHostErrorText } from '@/lib/source-control/remote/code-host-error-copy'
import { callGitHubTargetOperation } from '@/lib/work-items/github/github-work-item-target-request'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { hostedReviewRepoOwnerTarget } from '@/store/slices/hosted-review/hosted-review-cache-state'
import { parseGitHubItemRepository } from '../../shared/github/work-items/work-item-target'
import type { GitHubWorkItem } from '../../shared/github/work-items/work-item-types'
import { getGitHubLabelColor } from '../../shared/github/work-items/label-colors'
import type { Repo } from '../../shared/repository/repo-types'

type ReviewRef = { number: number; url: string }
type LabelUpdates = { addLabels?: string[]; removeLabels?: string[] }

// The issue-source default can be a fork's upstream, where this number is another item.
function requireReviewRepository(review: ReviewRef) {
  const ownerRepo = parseGitHubItemRepository(review.url)
  if (!ownerRepo) {
    throw new Error('Could not identify the pull request repository.')
  }
  return ownerRepo
}

export async function updatePrLabels(
  repo: Repo,
  review: ReviewRef,
  updates: LabelUpdates
): Promise<void> {
  const result = await callGitHubTargetOperation({
    target: hostedReviewRepoOwnerTarget(repo),
    ownerRepo: requireReviewRepository(review),
    method: 'github.updateIssue',
    params: { repo: repo.id, number: review.number, updates },
    local: (exact) =>
      window.api.gh.updateIssue({
        repoPath: repo.path,
        repoId: repo.id,
        number: review.number,
        updates,
        ...exact
      })
  })
  if (!result.ok) {
    throw new Error(codeHostErrorText(result))
  }
}

export type PrLabel = { name: string; color?: string }

export async function readPrLabelsFromGitHub(repo: Repo, review: ReviewRef): Promise<PrLabel[]> {
  const { owner, repo: name, host } = requireReviewRepository(review)
  const query = {
    owner,
    ...(host ? { host } : {}),
    number: review.number,
    type: 'pr' as const,
    preview: true
  }
  const item = await callGitHubTargetOperation<Omit<GitHubWorkItem, 'repoId'> | null>({
    target: hostedReviewRepoOwnerTarget(repo),
    method: 'github.workItemByOwnerRepo',
    params: { repo: repo.id, ownerRepo: name, ...query },
    read: true,
    local: () =>
      window.api.gh.workItemByOwnerRepo({
        repoPath: repo.path,
        repoId: repo.id,
        repo: name,
        ...query
      })
  })
  if (!item) {
    throw new Error('GitHub returned no pull request.')
  }
  return item.labels.map((label) => ({
    name: label,
    color: getGitHubLabelColor(item.labelColors, label)
  }))
}

export async function addLabelsToCreatedPr(
  repo: Repo,
  review: ReviewRef,
  labels: readonly string[]
): Promise<void> {
  try {
    await updatePrLabels(repo, review, { addLabels: [...labels] })
  } catch (error) {
    console.warn('[SourceControl] Adding labels to the created PR failed', error)
    toast.error(`PR #${review.number} was created, but its labels were not added`, {
      description: `${labels.join(', ')}: ${readIpcErrorDetail(error) ?? 'Add them on GitHub.'}`
    })
  }
}
