import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import type { RepoIcon } from '../../../../shared/repository/appearance/repo-icon'
import type { Repo } from '../../../../shared/repository/repo-types'
import { RepoCircleMark } from '../../../../custom/renderer/RepoCircleMark'
import { RepoIconSizeControl } from '../../../../custom/renderer/RepoIconSizeControl'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { RepositoryIconPicker } from '../settings/repository/identity/RepositoryIconPicker'
import { ProjectPeekPopover } from './project-peek/ProjectPeekPopover'
import { useRepoMarkAppearance } from './RepoMark'

const svg = (body: string): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`)}`
const padded = svg('<path fill="#ef4444" d="M26 20h12l4 26H22z"/>')
const photo = svg(
  '<path fill="#334155" d="M0 0h64v64H0z"/><circle cx="32" cy="32" r="14" fill="#fff"/>'
)

const upload = { type: 'image', source: 'upload', src: padded } as const
const icons: [string, RepoIcon][] = [
  ['padded', upload],
  ['padded-large', { ...upload, scale: 2 }],
  ['lucide', { type: 'lucide', name: 'Rocket' }],
  ['lucide-large', { type: 'lucide', name: 'Rocket', scale: 1.4 }],
  ['emoji-large', { type: 'emoji', emoji: '🚀', scale: 1.4 }],
  ['avatar', { type: 'image', source: 'upload', src: photo, fill: true }],
  ['avatar-large', { type: 'image', source: 'upload', src: photo, fill: true, scale: 1.8 }],
  ['small', { type: 'lucide', name: 'Rocket', scale: 0.5 }]
]
const repos: Repo[] = icons.map(([id, repoIcon], index) => ({
  id,
  path: `/repos/${id}`,
  displayName: id,
  badgeColor: '#14b8a6',
  repoIcon,
  addedAt: index
}))

function Row({ repo }: { repo: Repo }): React.JSX.Element {
  return (
    <div className="flex items-center gap-4">
      <RepoCircleMark appearance={useRepoMarkAppearance(repo)} />
      <span className="w-24 text-xs">{repo.displayName}</span>
      <div className="flex-1">
        <RepoIconSizeControl
          repo={repo}
          onSetIcon={(repoIcon) => void appStoreActions.updateRepo(repo.id, { repoIcon })}
        />
      </div>
    </div>
  )
}

function Rows(): React.JSX.Element {
  return (
    <div className="space-y-3 bg-worktree-sidebar p-3">
      {useAppStoreKey('repos').map((repo) => (
        <Row key={repo.id} repo={repo} />
      ))}
    </div>
  )
}

const store = {
  repos,
  updateRepo: async (
    repoId: string,
    { repoIcon }: { repoIcon?: RepoIcon | null }
  ): Promise<boolean> => {
    useAppStore.setState((state) => ({
      repos: state.repos.map((repo) => (repo.id === repoId ? { ...repo, repoIcon } : repo))
    }))
    return true
  },
  settings: {
    ...getDefaultSettings('/home/me'),
    experimentalNewWorktreeCardStyle: true,
    experimentalWorktreeCardCustom: true
  }
}

/** The left circle is the sidebar's; the control beside it previews the same icon at 2x. */
export const sizes = defineFixture({ width: 480, store, render: () => <Rows /> })

/** Arrow keys save each step, so the sidebar circle follows. */
export const resized = defineFixture({
  width: 480,
  store: { ...store, repos: repos.slice(0, 1) },
  render: () => <Rows />,
  interact: async (frame) => {
    for (let step = 0; step < 16; step++) {
      const thumb = frame.querySelector<HTMLElement>('[role="slider"]')
      thumb?.focus()
      thumb?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
  }
})

export const settings = defineFixture({
  width: 560,
  store: { ...store, repos: repos.slice(0, 1) },
  render: () => <RepositoryIconPicker repo={repos[0]} updateRepo={() => undefined} />
})

export const projectCard = defineFixture({
  width: 360,
  store: { ...store, repos: repos.slice(1, 2) },
  render: () => (
    <div className="h-[560px] p-3">
      <ProjectPeekPopover repo={repos[1]}>
        <button type="button" data-testid="mark">
          mark
        </button>
      </ProjectPeekPopover>
    </div>
  ),
  interact: async (frame) => {
    frame.querySelector<HTMLElement>('[data-testid="mark"]')?.click()
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
})
