import type { AppState } from '@/store/types'
import type { HostedReviewSlice } from '@/store/slices/hosted-review/hosted-review'
import { findHostedReviewRepoByPath } from '@/store/slices/hosted-review/hosted-review-cache-state'
import { clearPrCreateOptions, prCreateScope, readPrLabels } from './pr-create-options-store'

type ReviewCreation = Pick<HostedReviewSlice, 'createHostedReview' | 'createStackedHostedReview'>
type CreationInput = Parameters<ReviewCreation['createHostedReview']>[1]
type CreationResult =
  | Awaited<ReturnType<ReviewCreation['createHostedReview']>>
  | Awaited<ReturnType<ReviewCreation['createStackedHostedReview']>>

function createdReview(result: CreationResult): { number: number; url: string } | null {
  if (result.ok) {
    return { number: result.number, url: result.url }
  }
  // Stack registration can fail after GitHub already created the PR.
  const created = 'createdReview' in result ? result.createdReview : undefined
  return created?.number ? { number: created.number, url: created.url } : null
}

/** Adds the picked labels right after creation, so a label failure never reads as a failed PR. */
export function withPrLabels(get: () => AppState, creation: ReviewCreation): ReviewCreation {
  const labeled =
    <Result extends CreationResult>(
      createReview: (repoPath: string, input: CreationInput) => Promise<Result>
    ) =>
    async (repoPath: string, input: CreationInput): Promise<Result> => {
      const repo = findHostedReviewRepoByPath(
        get().repos,
        repoPath,
        input.repoId,
        input.repoOwnerExecutionHostId
      )
      if (!repo || input.provider !== 'github' || !input.head) {
        return createReview(repoPath, input)
      }
      const scope = prCreateScope(repo, input.head)
      const labels = readPrLabels(scope)
      const result = await createReview(repoPath, input)
      const review = createdReview(result)
      if (review) {
        clearPrCreateOptions(scope)
        if (labels.length > 0) {
          const { addLabelsToCreatedPr } = await import('./pr-label-apply')
          await addLabelsToCreatedPr(repo, review, labels)
        }
      }
      return result
    }
  return {
    createHostedReview: labeled(creation.createHostedReview),
    createStackedHostedReview: labeled(creation.createStackedHostedReview)
  }
}
