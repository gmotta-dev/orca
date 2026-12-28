import React from 'react'
import { FileDiff } from 'lucide-react'
import { DiffLineCounts } from '@/components/right-sidebar/source-control/listing/diff-line-counts'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatUiRelativeTimeFromDate } from '@/i18n/relative-time-format'
import { cn } from '@/lib/class-names'
import { basename, dirname } from '@/lib/path'
import { STATUS_COLORS } from '@/lib/source-control/paths/git-path-decoration'
import type { GitBranchChangeEntry } from '../../shared/git/diff/git-diff-compare-types'
import type { GitHistoryItem } from '../../shared/git/history/git-history-types'
import { STATUS_LABELS } from '../../shared/git/status/git-status-labels'
import { PrPanelSection } from './PrPanelSection'
import type { PrChanges } from './use-pr-changes'

const AUTO_OPEN_FILE_LIMIT = 10
const VISIBLE_FILE_LIMIT = 200

const ROW_CLASS =
  'flex w-full min-w-0 items-center gap-2 py-1 pr-3 pl-8 text-left text-xs outline-none transition-colors hover:bg-accent focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring'
const NOTE_CLASS = 'py-1 pr-3 pl-8 text-2xs text-muted-foreground'

function PrFileRow({
  entry,
  onOpen
}: {
  entry: GitBranchChangeEntry
  onOpen: (entry: GitBranchChangeEntry) => void
}): React.JSX.Element {
  const parent = dirname(entry.path)
  return (
    <button type="button" className={ROW_CLASS} title={entry.path} onClick={() => onOpen(entry)}>
      <span
        className="w-3 shrink-0 text-center text-3xs font-bold"
        style={{ color: STATUS_COLORS[entry.status] }}
      >
        {STATUS_LABELS[entry.status]}
      </span>
      <span className="min-w-0 flex-1 truncate text-foreground">
        {basename(entry.path)}
        {parent !== '.' ? (
          <span className="ml-1.5 text-2xs text-muted-foreground">{parent}</span>
        ) : null}
      </span>
      <DiffLineCounts added={entry.added} removed={entry.removed} />
    </button>
  )
}

function PrCommitRow({
  commit,
  unpushed,
  onOpen
}: {
  commit: GitHistoryItem
  unpushed: boolean
  onOpen: (commit: GitHistoryItem) => void
}): React.JSX.Element {
  const details = [commit.message || commit.subject, commit.author].filter(Boolean).join('\n\n')
  return (
    <button type="button" className={ROW_CLASS} title={details} onClick={() => onOpen(commit)}>
      <span
        aria-hidden="true"
        className={cn(
          'mx-0.5 size-1.5 shrink-0 rounded-full',
          unpushed ? 'border border-current text-status-warning-text' : 'bg-muted-foreground'
        )}
      />
      <span className="min-w-0 flex-1 truncate text-foreground">{commit.subject}</span>
      {unpushed ? (
        <span className="shrink-0 text-2xs text-status-warning-text">Not pushed</span>
      ) : (
        <>
          <span className="hidden shrink-0 font-mono text-2xs text-muted-foreground @[20rem]:inline">
            {commit.displayId ?? commit.id.slice(0, 7)}
          </span>
          {commit.timestamp ? (
            <span className="shrink-0 text-2xs text-muted-foreground">
              {formatUiRelativeTimeFromDate(new Date(commit.timestamp).toISOString())}
            </span>
          ) : null}
        </>
      )}
    </button>
  )
}

function ViewAllChanges({ onClick }: { onClick: () => void }): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="text-muted-foreground hover:text-foreground"
          aria-label="View all changes"
          onClick={onClick}
        >
          <FileDiff className="size-3.5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        View all changes
      </TooltipContent>
    </Tooltip>
  )
}

/** The Files and Commits sections of an open PR; each row opens its diff in the editor area. */
export function PrChangesSections({
  reviewKey,
  changes,
  onOpenFile,
  onOpenAllFiles,
  onOpenCommit
}: {
  reviewKey: string
  changes: PrChanges
  onOpenFile: (entry: GitBranchChangeEntry) => void
  onOpenAllFiles: () => void
  onOpenCommit: (commit: GitHistoryItem) => void
}): React.JSX.Element {
  const { read, sync } = changes
  if (!read) {
    return (
      <PrPanelSection sectionKey={`${reviewKey}:files`} title="Files" defaultOpen>
        <p className={NOTE_CLASS} role={changes.status === 'error' ? 'alert' : undefined}>
          {changes.status === 'loading'
            ? 'Loading files…'
            : changes.status === 'missing-base'
              ? `Fetch ${changes.baseRef} to see the files and commits in this PR.`
              : 'Could not read the changes from Git. Refresh to try again.'}
        </p>
      </PrPanelSection>
    )
  }
  const files = read.compare.entries
  const added = files.reduce((total, file) => total + (file.added ?? 0), 0)
  const removed = files.reduce((total, file) => total + (file.removed ?? 0), 0)
  const commits = read.commits
  return (
    <>
      <PrPanelSection
        sectionKey={`${reviewKey}:files`}
        title="Files"
        count={String(files.length)}
        defaultOpen={files.length > 0 && files.length <= AUTO_OPEN_FILE_LIMIT}
        summary={<DiffLineCounts added={added} removed={removed} />}
        action={files.length > 0 ? <ViewAllChanges onClick={onOpenAllFiles} /> : undefined}
      >
        {sync.unpushed > 0 ? (
          <p className={NOTE_CLASS}>Includes local commits that are not pushed yet.</p>
        ) : null}
        {files.length === 0 ? <p className={NOTE_CLASS}>No changed files</p> : null}
        {files.slice(0, VISIBLE_FILE_LIMIT).map((entry) => (
          <PrFileRow key={entry.path} entry={entry} onOpen={onOpenFile} />
        ))}
        {files.length > VISIBLE_FILE_LIMIT ? (
          <button
            type="button"
            className={cn(ROW_CLASS, 'text-muted-foreground')}
            onClick={onOpenAllFiles}
          >
            View all {files.length} files
          </button>
        ) : null}
      </PrPanelSection>
      {commits ? (
        <PrPanelSection
          sectionKey={`${reviewKey}:commits`}
          title="Commits"
          count={String(commits.total)}
          defaultOpen={false}
          summary={
            sync.unpushed > 0 ? (
              <span className="shrink-0 text-2xs text-status-warning-text">
                {sync.unpushed} not pushed
              </span>
            ) : undefined
          }
        >
          {commits.items.length === 0 ? <p className={NOTE_CLASS}>No commits</p> : null}
          {commits.items.map((commit) => (
            <PrCommitRow
              key={commit.id}
              commit={commit}
              unpushed={sync.unpushedIds.has(commit.id)}
              onOpen={onOpenCommit}
            />
          ))}
          {commits.hasMore ? (
            <p className={NOTE_CLASS}>Showing the latest {commits.items.length} commits</p>
          ) : null}
        </PrPanelSection>
      ) : null}
    </>
  )
}
