import { useState } from 'react'
import { defineFixture } from '@/component-fixtures/component-fixture'
import { CreateHostedReviewComposer } from '../../hosted-review/creation/CreateHostedReviewComposer'
import { CreatePrBasePopover } from '../../../../../../custom/renderer/CreatePrBasePopover'
import { PrLabelsField } from '../../../../../../custom/renderer/PrLabelsField'
import {
  clearPrCreateOptions,
  prCreateScope,
  togglePrLabel
} from '../../../../../../custom/renderer/pr-create-options-store'
import type { Repo } from '../../../../../../shared/repository/repo-types'

const BRANCH = 'feature/sample-cards'
const REPO: Repo = {
  id: 'fixture-pr-labels',
  path: '/sample/app',
  displayName: 'app',
  badgeColor: '#7c3aed',
  addedAt: 0
}
const LABELS = [
  { name: 'deploy-preview', color: '0e8a16' },
  { name: 'skip-e2e', color: 'd93f0b' },
  { name: 'env:staging', color: '1d76db' },
  { name: 'env:production', color: 'b60205' }
]

function setup(): void {
  const scope = prCreateScope(REPO, BRANCH)
  clearPrCreateOptions(scope)
  togglePrLabel(scope, 'deploy-preview')
  togglePrLabel(scope, 'skip-e2e')
  window.api.gh.repoSlug = async () => ({ owner: 'sample', repo: 'app', host: 'github.com' })
  window.api.gh.listLabels = async () => LABELS
}

function HeaderPopover({ withForm }: { withForm: boolean }): React.JSX.Element {
  const [open, setOpen] = useState(true)
  const [base, setBase] = useState('develop')
  return (
    <div className="flex h-80 items-start justify-end p-2">
      <CreatePrBasePopover
        action={{
          kind: withForm ? 'create_pr' : 'create_pr_intent',
          label: 'Create PR',
          title: 'Create PR',
          disabled: false
        }}
        scope={prCreateScope(REPO, BRANCH)}
        repo={REPO}
        provider="github"
        headBranch={BRANCH}
        defaultBaseRef="develop"
        composer={withForm ? { base, setBase, repoDefaultBase: 'main', blocked: false } : null}
        open={open}
        onOpenChange={setOpen}
        onConfirm={() => setOpen(false)}
      />
    </div>
  )
}

async function openLabels(): Promise<void> {
  const trigger = [...document.querySelectorAll<HTMLElement>('[role=combobox]')].find((node) =>
    node.textContent?.includes('skip-e2e')
  )
  trigger?.click()
  await new Promise((resolve) => setTimeout(resolve, 300))
}

export const beforePush = defineFixture({
  width: 340,
  setup,
  render: () => <HeaderPopover withForm={false} />
})

export const withForm = defineFixture({
  width: 340,
  setup,
  render: () => <HeaderPopover withForm />
})

export const choosingLabels = defineFixture({
  width: 340,
  setup,
  render: () => <HeaderPopover withForm={false} />,
  interact: openLabels
})

const noop = (): void => {}

export const composerLabels = defineFixture({
  width: 260,
  setup,
  render: () => (
    <CreateHostedReviewComposer
      provider="github"
      branch={BRANCH}
      base="develop"
      setBase={noop}
      repoDefaultBase="main"
      title="Add sample cards"
      setTitle={noop}
      body=""
      setBody={noop}
      draft={false}
      setDraft={noop}
      stackedCreationSupported={false}
      stackParentReview={null}
      baseQuery=""
      setBaseQuery={noop}
      baseResults={[]}
      setBaseResults={noop}
      baseSearchPending={false}
      baseSearchError={null}
      aiGenerationEnabled
      generating={false}
      generateDisabled={false}
      generateError={null}
      createError={null}
      isCreating={false}
      primaryAction={{ disabled: false, title: 'Create PR' }}
      onGenerate={noop}
      onCancelGenerate={noop}
      onPrimaryAction={noop}
      labelsField={<PrLabelsField repo={REPO} branch={BRANCH} />}
    />
  )
})
