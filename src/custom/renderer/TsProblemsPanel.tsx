import React, { useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  RefreshCw,
  X
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FileTypeIcon } from '@/components/icons/FileTypeIcon'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { openTsLocationInOrca } from './ts-references-store'
import {
  ensureSidebarFocusShortcutInstalled,
  TS_PROBLEMS_PANEL_ATTR
} from './sidebar-focus-navigation'
import { useTsProblemsStore, type TsProblemFileGroup } from './ts-problems-store'

export function TsProjectCheckToolbarButton({
  workspaceId,
  worktreePath
}: {
  workspaceId?: string | null
  worktreePath: string
}): React.JSX.Element | null {
  const loading = useTsProblemsStore((s) => s.loading)
  const runProjectCheck = useTsProblemsStore((s) => s.runProjectCheck)

  if (!workspaceId || !worktreePath) {
    return null
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          disabled={loading}
          aria-label="Run TypeScript check (tsc --noEmit)"
          className="text-muted-foreground hover:text-foreground"
          onClick={() => void runProjectCheck(workspaceId, worktreePath)}
        >
          {loading ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <AlertCircle className="size-3" />
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        Run TypeScript check (tsc --noEmit)
      </TooltipContent>
    </Tooltip>
  )
}

function ProblemFileGroup({
  group,
  worktreeId,
  worktreePath
}: {
  group: TsProblemFileGroup
  worktreeId: string
  worktreePath: string
}): React.JSX.Element {
  const [expanded, setExpanded] = useState(true)
  const fileName = group.relativePath.split('/').at(-1) ?? group.relativePath
  const dirPart = group.relativePath.includes('/')
    ? group.relativePath.slice(0, group.relativePath.lastIndexOf('/'))
    : ''

  return (
    <div className="pt-1 first:pt-0">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex h-6 w-full cursor-default items-center gap-1.5 rounded-sm px-2 text-left text-xs transition-colors hover:bg-foreground/5 dark:hover:bg-accent/50"
        title={group.relativePath}
      >
        {expanded ? (
          <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="size-3 shrink-0 text-muted-foreground" />
        )}
        <FileTypeIcon
          filePath={group.relativePath}
          className="size-3.5 shrink-0 text-muted-foreground"
        />
        <span className="min-w-0 shrink truncate text-destructive">{fileName}</span>
        {dirPart ? (
          <span className="min-w-0 flex-1 basis-0 truncate text-2xs text-muted-foreground">
            {dirPart}
          </span>
        ) : (
          <span className="flex-1" />
        )}
        <span className="shrink-0 pl-1.5 text-2xs tabular-nums text-destructive">
          {group.items.length}
        </span>
      </button>
      {expanded && (
        <div>
          {group.items.map((item, idx) => (
            <button
              key={`${item.filePath}:${item.line}:${item.column}:${item.code}:${idx}`}
              type="button"
              onClick={() =>
                openTsLocationInOrca({
                  filePath: item.filePath,
                  worktreeId,
                  worktreePath,
                  runtimeEnvironmentId: null,
                  line: item.line,
                  column: item.column
                })
              }
              className="flex w-full cursor-default items-start gap-1.5 rounded-sm py-0.5 pl-7 pr-2 text-left text-xs transition-colors hover:bg-foreground/5 dark:hover:bg-accent/50"
              title={`${group.relativePath}:${item.line}:${item.column} (${item.code})`}
            >
              <span className="w-7 shrink-0 text-right text-2xs tabular-nums text-muted-foreground">
                {item.line}
              </span>
              <span className="min-w-0 flex-1 text-foreground/90">
                <span>{item.message}</span>{' '}
                <span className="font-mono text-2xs text-muted-foreground">{item.code}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function TsProblemsPanel(): React.JSX.Element | null {
  const active = useTsProblemsStore((s) => s.active)
  const loading = useTsProblemsStore((s) => s.loading)
  const worktreeId = useTsProblemsStore((s) => s.worktreeId)
  const worktreePath = useTsProblemsStore((s) => s.worktreePath)
  const groups = useTsProblemsStore((s) => s.groups)
  const totalCount = useTsProblemsStore((s) => s.totalCount)
  const truncated = useTsProblemsStore((s) => s.truncated)
  const durationMs = useTsProblemsStore((s) => s.durationMs)
  const statusMessage = useTsProblemsStore((s) => s.statusMessage)
  const runProjectCheck = useTsProblemsStore((s) => s.runProjectCheck)
  const close = useTsProblemsStore((s) => s.close)

  useEffect(() => {
    ensureSidebarFocusShortcutInstalled()
  }, [])

  if (!active) {
    return null
  }

  return (
    <div
      tabIndex={0}
      data-ignore-file-explorer-keys="true"
      {...{ [TS_PROBLEMS_PANEL_ATTR]: 'true' }}
      className="absolute inset-0 z-10 flex min-h-0 flex-col bg-sidebar outline-none"
    >
      <div className="flex h-7 shrink-0 items-center justify-between gap-1 border-b border-border/50 px-2.5">
        <div className="min-w-0 flex-1 truncate text-2xs font-medium text-muted-foreground">
          Problems
          {!loading && !statusMessage && (
            <span className="ml-1.5 tabular-nums font-normal text-muted-foreground">
              · {totalCount}
              {truncated ? '+' : ''} in {groups.length} {groups.length === 1 ? 'file' : 'files'} ·{' '}
              {(durationMs / 1000).toFixed(1)}s
            </span>
          )}
        </div>
        {worktreeId && worktreePath && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={loading}
            onClick={() => void runProjectCheck(worktreeId, worktreePath)}
            aria-label="Re-run TypeScript check"
            className="size-5 text-muted-foreground hover:text-foreground"
          >
            {loading ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              <RefreshCw className="size-3" />
            )}
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={close}
          aria-label="Close problems"
          className="size-5 text-muted-foreground hover:text-foreground"
        >
          <X className="size-3" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek px-2 py-1">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Running tsc --noEmit...</span>
          </div>
        ) : statusMessage ? (
          <div className="px-4 py-8 text-center text-xs text-muted-foreground">{statusMessage}</div>
        ) : groups.length === 0 || !worktreeId || !worktreePath ? (
          <div className="flex items-center justify-center gap-1.5 px-4 py-8 text-xs text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>No TypeScript errors found.</span>
          </div>
        ) : (
          groups.map((group) => (
            <ProblemFileGroup
              key={group.filePath}
              group={group}
              worktreeId={worktreeId}
              worktreePath={worktreePath}
            />
          ))
        )}
      </div>
    </div>
  )
}
