import { AlertTriangle, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/class-names'
import type { ContextXRayAgent } from '../../../../shared/pets/orca-tamagotchi-types'
import {
  formatCompactTokens,
  XRAY_CATEGORY_META,
  type AgentUsageRow,
  type ContextXRayBreakdown,
  type ProjectSummaryCard
} from './orca-tamagotchi-logic'
import { OrcaProjectDetailView } from './OrcaProjectDetailView'

const AGENT_SHORT: Record<ContextXRayAgent, string> = {
  claude: 'Claude',
  codex: 'Codex',
  antigravity: 'Antigravity'
}

type OrcaProjectsTabProps = {
  isScanning: boolean
  projectSummaries: readonly ProjectSummaryCard[]
  agentRows: readonly AgentUsageRow[]
  selectedProjectKey: string | null
  selectedProjectBreakdown: ContextXRayBreakdown | null
  onSelectProjectKey: (key: string | null) => void
  onToggleIgnoreProject: (key: string) => void
  onResetProjectTracking: (key: string) => void
}

export function OrcaProjectsTab({
  isScanning,
  projectSummaries,
  agentRows,
  selectedProjectKey,
  selectedProjectBreakdown,
  onSelectProjectKey,
  onToggleIgnoreProject,
  onResetProjectTracking
}: OrcaProjectsTabProps): React.JSX.Element {
  const selectedSummary = selectedProjectKey
    ? projectSummaries.find((p) => p.key === selectedProjectKey)
    : null

  if (selectedSummary && selectedProjectBreakdown) {
    return (
      <OrcaProjectDetailView
        projectKey={selectedSummary.key}
        projectLabel={selectedSummary.label}
        breakdown={selectedProjectBreakdown}
        onBack={() => onSelectProjectKey(null)}
        onIgnoreProject={onToggleIgnoreProject}
        onResetProjectTracking={onResetProjectTracking}
      />
    )
  }

  const maxAgentMetric = Math.max(1, ...agentRows.map((a) => a.tokens || a.turns))

  return (
    <>
      <div className="space-y-2 rounded-[4px] border border-border bg-muted/35 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
          <span>Active projects ({projectSummaries.length})</span>
          <span className="text-[11px] font-normal text-muted-foreground">
            Click a project for Context X-Ray &amp; diagnostics
          </span>
        </div>

        {projectSummaries.length === 0 ? (
          <div className="rounded-[3px] border border-border bg-background/50 p-5 text-center text-xs text-muted-foreground">
            {isScanning
              ? 'Scanning local transcripts (Claude, Codex, and Antigravity)...'
              : 'No active projects with sessions in this range.'}
          </div>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-[3px] border border-border bg-background/60">
            {projectSummaries.map((proj) => {
              const cachePct =
                proj.cacheReuseRate !== null ? Math.round(proj.cacheReuseRate * 100) : null
              return (
                <button
                  key={proj.key}
                  type="button"
                  onClick={() => onSelectProjectKey(proj.key)}
                  className="group flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition hover:bg-muted/50"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-foreground">
                        {proj.label}
                      </span>
                      {proj.agents.map((agent) => (
                        <span
                          key={agent}
                          className="rounded-full border border-border bg-muted/70 px-1.5 py-0.5 text-[9px] text-muted-foreground"
                        >
                          {AGENT_SHORT[agent]}
                        </span>
                      ))}
                      {proj.wasteCount > 0 ? (
                        <span
                          className="inline-flex items-center gap-0.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-medium text-amber-300"
                          title="Re-reads, edit loops, or failed commands detected"
                        >
                          <AlertTriangle className="size-2.5" />
                          {proj.wasteCount}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
                      <span>
                        {proj.sessions} session{proj.sessions === 1 ? '' : 's'} • {proj.turns}t
                      </span>
                      <span>•</span>
                      <span>{proj.docsSkillsPercent}% docs/skills</span>
                      {cachePct !== null ? (
                        <>
                          <span>•</span>
                          <span
                            className={cn(
                              cachePct >= 70
                                ? 'text-emerald-400'
                                : cachePct >= 40
                                  ? 'text-amber-300'
                                  : 'text-muted-foreground'
                            )}
                          >
                            {cachePct}% cache
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>

                  <div className="hidden w-24 shrink-0 sm:block">
                    <div className="flex h-1.5 gap-px overflow-hidden rounded-full bg-muted">
                      {XRAY_CATEGORY_META.map((cat) => {
                        const pct = proj.categoryPercents[cat.key]
                        if (pct <= 0) {
                          return null
                        }
                        return (
                          <div
                            key={cat.key}
                            className={cat.barClass}
                            style={{ width: `${pct}%` }}
                            title={`${cat.label}: ${pct}%`}
                          />
                        )
                      })}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <div className="text-right">
                      <div className="font-mono text-xs font-semibold text-sky-400">
                        {formatCompactTokens(proj.tokens)}
                      </div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {proj.costUsd !== null ? `$${proj.costUsd.toFixed(2)}` : 'local'}
                      </div>
                    </div>
                    <ChevronRight className="size-3.5 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="space-y-2.5 rounded-[4px] border border-border bg-muted/35 p-3">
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
