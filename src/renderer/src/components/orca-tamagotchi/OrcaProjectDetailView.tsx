import { useCallback, useState } from 'react'
import { ArrowLeft, EyeOff, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/class-names'
import type { ContextXRayAgent } from '../../../../shared/pets/orca-tamagotchi-types'
import { formatCompactTokens, type ContextXRayBreakdown } from './orca-tamagotchi-logic'
import { buildContextXRayAiPrompt } from './orca-tamagotchi-ai-report'
import { CopyXRayAiPromptButton } from './CopyXRayAiPromptButton'
import { OrcaDiagnosticsSections } from './OrcaDiagnosticsSections'

const AGENT_LABELS: Record<ContextXRayAgent, string> = {
  claude: 'Claude',
  codex: 'Codex',
  antigravity: 'Antigravity'
}

type OrcaProjectDetailViewProps = {
  projectKey: string
  projectLabel: string
  breakdown: ContextXRayBreakdown
  onBack: () => void
  onIgnoreProject: (key: string) => void
  onResetProjectTracking: (key: string) => void
}

export function OrcaProjectDetailView({
  projectKey,
  projectLabel,
  breakdown,
  onBack,
  onIgnoreProject,
  onResetProjectTracking
}: OrcaProjectDetailViewProps): React.JSX.Element {
  const [confirmingReset, setConfirmingReset] = useState(false)
  const docsRatioPct =
    breakdown.sessionsAnalyzed > 0
      ? Math.round((breakdown.sessionsWithDocsOrSkills / breakdown.sessionsAnalyzed) * 100)
      : 0
  const docsSkillsPct = breakdown.categoryPercents.docs + breakdown.categoryPercents.skills
  const cachePct =
    breakdown.cacheReuseRate !== null ? Math.round(breakdown.cacheReuseRate * 100) : null

  const buildAiPrompt = useCallback(
    () =>
      buildContextXRayAiPrompt({
        scopeTitle: `Project: ${projectLabel}`,
        scopeMeta: `${breakdown.sessionsAnalyzed} sessions • ${breakdown.turns} turns • Agents: ${breakdown.agentsUsed.map((a) => AGENT_LABELS[a]).join(', ') || 'n/a'}`,
        breakdown
      }),
    [breakdown, projectLabel]
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border bg-muted/35 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded-[3px] border border-border bg-background px-2 py-1 text-[11px] font-medium text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="size-3" />
            All Projects
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-xs font-semibold text-foreground">{projectLabel}</span>
              {breakdown.agentsUsed.map((agent) => (
                <span
                  key={agent}
                  className="rounded-full border border-border bg-background/80 px-1.5 py-0.5 text-[10px] text-muted-foreground"
                >
                  {AGENT_LABELS[agent]}
                </span>
              ))}
            </div>
            <div className="text-[10px] text-muted-foreground">
              {breakdown.sessionsAnalyzed} sessions • {breakdown.turns} turns
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <CopyXRayAiPromptButton buildPrompt={buildAiPrompt} />
          <button
            type="button"
            onClick={() => {
              onIgnoreProject(projectKey)
              onBack()
            }}
            className="inline-flex items-center gap-1 rounded-[3px] border border-border bg-background px-2 py-1 text-[11px] text-muted-foreground transition hover:border-destructive/50 hover:text-destructive"
          >
            <EyeOff className="size-3" />
            Ignore project
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-[4px] border border-border bg-muted/35 p-2.5">
          <div className="text-[10px] text-muted-foreground">Total Tokens</div>
          <div className="mt-0.5 font-mono text-sm font-bold text-sky-400">
            {formatCompactTokens(breakdown.totalTokens)}
          </div>
          <div className="text-[10px] text-muted-foreground">
            {breakdown.estimatedCostUsd !== null
              ? `~$${breakdown.estimatedCostUsd.toFixed(2)} est.`
              : `${breakdown.turns} turns`}
          </div>
        </div>

        <div className="rounded-[4px] border border-border bg-muted/35 p-2.5">
          <div className="text-[10px] text-muted-foreground">Cache Reuse</div>
          <div
            className={cn(
              'mt-0.5 font-mono text-sm font-bold',
              cachePct !== null && cachePct >= 70
                ? 'text-emerald-400'
                : cachePct !== null && cachePct >= 40
                  ? 'text-amber-300'
                  : 'text-foreground'
            )}
          >
            {cachePct !== null ? `${cachePct}%` : '—'}
          </div>
          <div className="text-[10px] text-muted-foreground">Prompt cache hit rate</div>
        </div>

        <div className="rounded-[4px] border border-border bg-muted/35 p-2.5">
          <div className="text-[10px] text-muted-foreground">Peak Context</div>
          <div className="mt-0.5 font-mono text-sm font-bold text-foreground">
            {breakdown.peakTurnTokens > 0 ? formatCompactTokens(breakdown.peakTurnTokens) : '—'}
          </div>
          <div className="text-[10px] text-muted-foreground">
            {breakdown.avgTurnTokens > 0
              ? `avg ${formatCompactTokens(breakdown.avgTurnTokens)}/turn`
              : 'No turn usage'}
          </div>
        </div>

        <div className="rounded-[4px] border border-border bg-muted/35 p-2.5">
          <div className="text-[10px] text-muted-foreground">Docs &amp; Skills</div>
          <div className="mt-0.5 font-mono text-sm font-bold text-purple-300">{docsSkillsPct}%</div>
          <div className="text-[10px] text-muted-foreground">
            {breakdown.sessionsWithDocsOrSkills}/{breakdown.sessionsAnalyzed} sessions (
            {docsRatioPct}%)
          </div>
        </div>
      </div>

      <OrcaDiagnosticsSections
        breakdown={breakdown}
        scopeLabel="Friction patterns across sessions"
        consumersHeading="Top context consumers"
        consumersSubheading="Heaviest files & terminal outputs"
      />

      <div className="rounded-[4px] border border-destructive/30 bg-destructive/5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-foreground">
              Reset tracking for {projectLabel}
            </div>
            <div className="text-[11px] text-muted-foreground">
              Clears tokens, diagnostics, and X-Ray for this project from right now. Other projects
              and local transcript files are untouched.
            </div>
          </div>
          {confirmingReset ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="rounded-[3px] border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition hover:text-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetProjectTracking(projectKey)
                  setConfirmingReset(false)
                }}
                className="rounded-[3px] border border-destructive bg-destructive px-2.5 py-1 text-[11px] font-semibold text-destructive-foreground transition hover:opacity-90"
              >
                Confirm reset
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              className="inline-flex items-center gap-1.5 rounded-[3px] border border-destructive/45 bg-background px-2.5 py-1 text-[11px] font-semibold text-destructive transition hover:bg-destructive/10"
            >
              <RotateCcw className="size-3" />
              Reset tracking
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
