import { toast } from 'sonner'
import { codeHostErrorText } from '@/lib/source-control/remote/code-host-error-copy'
import { callGitHubTargetOperation } from '@/lib/work-items/github/github-work-item-target-request'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { hostedReviewRepoOwnerTarget } from '@/store/slices/hosted-review/hosted-review-cache-state'
import { parseGitHubItemRepository } from '../../shared/github/work-items/work-item-target'
import type { Repo } from '../../shared/repository/repo-types'

export async function addLabelsToCreatedPr(
  repo: Repo,
  review: { number: number; url: string },
  labels: readonly string[]
): Promise<void> {
  try {
    // The issue-source default can be a fork's upstream, where this number is another item.
    const ownerRepo = parseGitHubItemRepository(review.url)
    if (!ownerRepo) {
      throw new Error('Could not identify the pull request repository.')
    }
    const updates = { addLabels: [...labels] }
    const result = await callGitHubTargetOperation({
      target: hostedReviewRepoOwnerTarget(repo),
      ownerRepo,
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
  } catch (error) {
    console.warn('[SourceControl] Adding labels to the created PR failed', error)
    toast.error(`PR #${review.number} was created, but its labels were not added`, {
      description: `${labels.join(', ')}: ${readIpcErrorDetail(error) ?? 'Add them on GitHub.'}`
    })
  }
}
