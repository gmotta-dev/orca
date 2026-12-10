import { useState } from 'react'
import { EyeOff, RotateCcw } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/class-names'
import type {
  ContextXRayAgent,
  ContextXRayProjectOption,
  ContextXRaySession
} from '../../../../shared/pets/orca-tamagotchi-types'
import {
  formatCompactTokens,
  type AgentUsageRow,
  type OrcaTamagotchiPrefs,
  type ProjectUsageRow
} from './orca-tamagotchi-logic'

const AGENT_LABELS: Record<ContextXRayAgent, string> = {
  claude: 'Claude',
  codex: 'Codex',
  antigravity: 'Antigravity'
}

export function OrcaProjectsTab({
  projectRows,
  agentRows,
  onToggleIgnoreProject
}: {
  projectRows: readonly ProjectUsageRow[]
  agentRows: readonly AgentUsageRow[]
  onToggleIgnoreProject: (key: string) => void
}): React.JSX.Element {
  const maxProjectMetric = Math.max(1, ...projectRows.map((p) => p.tokens || p.turns))
  const maxAgentMetric = Math.max(1, ...agentRows.map((a) => a.tokens || a.turns))

  return (
    <>
      <div className="space-y-2.5 rounded-lg border border-border bg-muted/35 p-3">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span>Top projects by token usage</span>
          <span className="text-[11px] font-normal text-muted-foreground">
            Click Ignore to exclude from stats and XP
          </span>
        </div>
        {projectRows.length === 0 ? (
          <div className="text-xs text-muted-foreground">
            No active projects with sessions in this range.
          </div>
        ) : (
          <div className="space-y-2.5">
            {projectRows.map((proj) => {
              const metric = proj.tokens || proj.turns
              const widthPct = Math.max(4, Math.round((metric / maxProjectMetric) * 100))
              return (
                <div key={proj.key} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold">{proj.label}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {formatCompactTokens(proj.tokens)} tok • {proj.turns}t
                        {proj.costUsd !== null ? ` • $${proj.costUsd.toFixed(2)}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleIgnoreProject(proj.key)}
                        className="inline-flex items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground transition hover:border-destructive/50 hover:text-destructive"
                      >
                        <EyeOff className="size-2.5" />
                        Ignore
                      </button>
                    </div>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-background">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="space-y-2.5 rounded-lg border border-border bg-muted/35 p-3">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span>By Agent</span>
          <span className="text-[11px] font-normal text-muted-foreground">
            Claude + Codex + Antigravity
          </span>
        </div>
        <div className="space-y-2">
          {agentRows.map((row) => {
            const metric = row.tokens || row.turns
            const widthPct =
              metric > 0 ? Math.max(4, Math.round((metric / maxAgentMetric) * 100)) : 0
            const barColor =
              row.agent === 'claude'
                ? 'bg-sky-400'
                : row.agent === 'codex'
                  ? 'bg-indigo-400'
                  : 'bg-emerald-400'
            return (
              <div key={row.agent} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">{row.label}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {formatCompactTokens(row.tokens)} tok • {row.turns} turns • {row.sessions}{' '}
                    sessions
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-background">
                  <div
                    className={cn('h-full rounded-full', barColor)}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}

export function OrcaSessionsTab({
  sessions
}: {
  sessions: readonly ContextXRaySession[]
}): React.JSX.Element {
  return (
    <div className="space-y-2 rounded-lg border border-border bg-muted/35 p-3">
      <div className="flex items-center justify-between text-xs font-semibold">
        <span>Recent sessions</span>
        <span className="text-[11px] font-normal text-muted-foreground">
          {sessions.length} visible sessions
        </span>
      </div>
      {sessions.length === 0 ? (
        <div className="text-xs text-muted-foreground">No sessions found in this range.</div>
      ) : (
        <div className="space-y-1.5">
          {sessions.slice(0, 25).map((s) => (
            <div
              key={s.sessionId}
              className="grid grid-cols-[1.3fr_1fr_auto] items-center gap-2 rounded-md border border-border bg-background/70 px-2.5 py-2 text-[11px]"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold text-foreground">{s.projectLabel}</div>
                <div className="truncate font-mono text-[10px] text-muted-foreground">
                  {s.branch ?? 'no branch'} • {s.durationMinutes}m
                </div>
              </div>
              <div className="truncate text-muted-foreground">
                {AGENT_LABELS[s.agent]} • {s.turns}t • {s.skillsRead.length}sk / {s.docsRead.length}
                doc
              </div>
              <div className="font-mono font-semibold text-sky-400">
                {formatCompactTokens(s.totalTokens)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function OrcaFiltersTab({
  prefs,
  knownProjects,
  onToggleIgnoreProject,
  onSetIgnoreBots,
  onSetIgnoreLive,
  onResetAllData
}: {
  prefs: OrcaTamagotchiPrefs
  knownProjects: readonly ContextXRayProjectOption[]
  onToggleIgnoreProject: (key: string) => void
  onSetIgnoreBots: (value: boolean) => void
  onSetIgnoreLive: (value: boolean) => void
  onResetAllData: () => void
}): React.JSX.Element {
  const [confirmingReset, setConfirmingReset] = useState(false)

  return (
    <>
      <div className="space-y-2 rounded-lg border border-border bg-muted/35 p-3">
        <div className="text-xs font-semibold">Orca Bots &amp; Automations</div>
        <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-background/70 px-3 py-2">
          <div>
            <div className="text-xs font-medium">Ignore bots and automations</div>
            <div className="text-[11px] text-muted-foreground">
              Excludes automated sessions from charts, tokens, Context X-Ray, and XP.
            </div>
          </div>
          <Switch
            aria-label="Ignore bots and automations"
            checked={prefs.ignoreBotsAndAutomations}
            onCheckedChange={onSetIgnoreBots}
          />
        </div>
        <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-background/70 px-3 py-2">
          <div>
            <div className="text-xs font-medium">Also ignore in live sidebar reactions</div>
            <div className="text-[11px] text-muted-foreground">
              {prefs.name} stays chill when only bots or ignored projects are running.
            </div>
          </div>
          <Switch
            aria-label="Also ignore in live sidebar reactions"
            checked={prefs.ignoreInLiveSidebar}
            onCheckedChange={onSetIgnoreLive}
          />
        </div>
      </div>

      <div className="space-y-2 rounded-lg border border-border bg-muted/35 p-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold">Tracked projects</span>
          <span className="text-[11px] text-muted-foreground">Saved locally on this machine</span>
        </div>
        {knownProjects.length === 0 ? (
          <div className="text-xs text-muted-foreground">No projects detected yet.</div>
        ) : (
          <div className="space-y-1.5">
            {knownProjects.map((proj) => {
              const ignored = prefs.ignoredProjectKeys.includes(proj.key)
              return (
                <div
                  key={proj.key}
                  className="flex items-center justify-between gap-3 rounded-md border border-border bg-background/70 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{proj.label}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {ignored
                        ? 'Excluded from dashboard, Context X-Ray, and XP'
                        : 'Counted normally in analytics and XP'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleIgnoreProject(proj.key)}
                    className={cn(
                      'min-w-[82px] rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition',
                      ignored
                        ? 'border-rose-500/45 bg-rose-500/15 text-rose-300'
                        : 'border-sky-400/50 bg-sky-400/15 text-sky-200'
                    )}
                  >
                    {ignored ? 'Ignored' : 'Active'}
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-foreground">Reset Mini Orca data</div>
            <div className="text-[11px] text-muted-foreground">
              Clears XP, level, pets, treats, accessories, and starts tracking fresh from right now.
            </div>
          </div>
          {confirmingReset ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition hover:text-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetAllData()
                  setConfirmingReset(false)
                }}
                className="rounded-md border border-destructive bg-destructive px-2.5 py-1 text-[11px] font-semibold text-destructive-foreground transition hover:opacity-90"
              >
                Confirm reset
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-destructive/45 bg-background px-2.5 py-1 text-[11px] font-semibold text-destructive transition hover:bg-destructive/10"
            >
              <RotateCcw className="size-3" />
              Reset progress
            </button>
          )}
        </div>
      </div>
    </>
  )
}
