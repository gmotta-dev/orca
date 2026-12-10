import { useState } from 'react'
import { ArrowLeft, EyeOff, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/class-names'
import type {
  ContextConsumerKind,
  ContextXRayAgent
} from '../../../../shared/pets/orca-tamagotchi-types'
import {
  formatCompactTokens,
  formatDurationMs,
  XRAY_CATEGORY_META,
  type ContextXRayBreakdown
} from './orca-tamagotchi-logic'

const AGENT_LABELS: Record<ContextXRayAgent, string> = {
  claude: 'Claude',
  codex: 'Codex',
  antigravity: 'Antigravity'
}

const CONSUMER_BADGE: Record<ContextConsumerKind, { label: string; className: string }> = {
  skill: { label: 'SKILL', className: 'border-purple-400/40 bg-purple-500/10 text-purple-200' },
  doc: { label: 'DOC', className: 'border-sky-400/35 bg-sky-500/10 text-sky-200' },
  code: { label: 'CODE', className: 'border-indigo-400/35 bg-indigo-500/10 text-indigo-200' },
  terminal: { label: 'TERM', className: 'border-orange-400/35 bg-orange-500/10 text-orange-200' }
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
  const totalMeasuredMs = breakdown.thinkingDurationMs + breakdown.toolsDurationMs
  const thinkingPct =
    totalMeasuredMs > 0 ? Math.round((breakdown.thinkingDurationMs / totalMeasuredMs) * 100) : 0
  const toolsPct = totalMeasuredMs > 0 ? 100 - thinkingPct : 0
  const maxConsumerChars = Math.max(1, ...breakdown.topConsumers.map((c) => c.chars))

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

      <div className="space-y-2 rounded-[4px] border border-border bg-muted/35 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold">Where time went</span>
          <span className="font-mono text-[11px] text-muted-foreground">
            {breakdown.avgTurnDurationMs > 0
              ? `Avg ${formatDurationMs(breakdown.avgTurnDurationMs)} / turn`
              : 'No step timestamps'}
          </span>
        </div>
        {totalMeasuredMs === 0 ? (
          <div className="text-xs text-muted-foreground">
            Not enough step timestamps recorded in these sessions yet.
          </div>
        ) : (
          <>
            <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-background">
              {thinkingPct > 0 ? (
                <div
                  className="bg-indigo-400"
                  style={{ width: `${thinkingPct}%` }}
                  title={`LLM Thinking: ${thinkingPct}%`}
                />
              ) : null}
              {toolsPct > 0 ? (
                <div
                  className="bg-amber-400"
                  style={{ width: `${toolsPct}%` }}
                  title={`Tools & Terminal: ${toolsPct}%`}
                />
              ) : null}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-xs bg-indigo-400" />
                LLM Thinking: {formatDurationMs(breakdown.thinkingDurationMs)} ({thinkingPct}%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-xs bg-amber-400" />
                Tools &amp; Terminal: {formatDurationMs(breakdown.toolsDurationMs)} ({toolsPct}%)
              </span>
            </div>
          </>
        )}
      </div>

      <div className="space-y-2 rounded-[4px] border border-border bg-muted/35 p-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold">Waste &amp; thrashing signals</span>
          <span className="text-[11px] text-muted-foreground">
            Friction patterns across sessions
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            {
              label: 'File re-reads (3×+)',
              value: breakdown.reReadFileCount,
              activeCard: 'border-amber-400/35 bg-amber-500/10',
              activeText: 'text-amber-300'
            },
            {
              label: 'Edit loops (5×+)',
              value: breakdown.editLoopCount,
              activeCard: 'border-amber-400/35 bg-amber-500/10',
              activeText: 'text-amber-300'
            },
            {
              label: 'Failed commands',
              value: breakdown.failedCommandCount,
              activeCard: 'border-rose-400/35 bg-rose-500/10',
              activeText: 'text-rose-300'
            }
          ].map((tile) => (
            <div
              key={tile.label}
              className={cn(
                'rounded-[3px] border px-2.5 py-2',
                tile.value > 0 ? tile.activeCard : 'border-border bg-background/70'
              )}
            >
              <div className="text-[10px] text-muted-foreground">{tile.label}</div>
              <div
                className={cn(
                  'mt-0.5 font-mono text-sm font-bold',
                  tile.value > 0 ? tile.activeText : 'text-emerald-400'
                )}
              >
                {tile.value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {breakdown.topConsumers.length > 0 ? (
        <div className="space-y-2 rounded-[4px] border border-border bg-muted/35 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Top context consumers</span>
            <span className="text-[11px] text-muted-foreground">
              Heaviest files &amp; terminal outputs
            </span>
          </div>
          <div className="space-y-1.5">
            {breakdown.topConsumers.map((item) => {
              const badge = CONSUMER_BADGE[item.kind]
              const widthPct = Math.max(6, Math.round((item.chars / maxConsumerChars) * 100))
              const estTok = Math.round(item.chars / 4)
              return (
                <div
                  key={`${item.kind}:${item.label}`}
                  className="space-y-1 rounded-[3px] border border-border bg-background/70 px-2.5 py-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={cn(
                          'shrink-0 rounded border px-1 py-0.5 font-mono text-[9px] font-semibold',
                          badge.className
                        )}
                      >
                        {badge.label}
                      </span>
                      <span className="truncate font-mono text-foreground">{item.label}</span>
                      {item.failedCount ? (
                        <span className="shrink-0 rounded border border-rose-400/35 bg-rose-500/10 px-1 text-[9px] text-rose-300">
                          {item.failedCount} failed
                        </span>
                      ) : null}
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                      {item.count}× • ~{formatCompactTokens(estTok)} tok
                    </span>
                  </div>
                  <div className="h-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-sky-400/80"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : null}

      <div className="space-y-2.5 rounded-[4px] border border-border bg-muted/35 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold">
            Context X-Ray (~{formatCompactTokens(breakdown.estimatedTokens)} est. tokens)
          </span>
          <span className="text-[11px] text-muted-foreground">
            {breakdown.readCount} reads • {breakdown.editCount} edits • {breakdown.commandCount}{' '}
            commands
          </span>
        </div>

        <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-background">
          {XRAY_CATEGORY_META.map((cat) => {
            const pct = breakdown.categoryPercents[cat.key]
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

        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          {XRAY_CATEGORY_META.map((cat) => (
            <span key={cat.key} className="inline-flex items-center gap-1.5">
              <span className={cn('size-2 rounded-xs', cat.barClass)} />
              {cat.label} ({breakdown.categoryPercents[cat.key]}%)
            </span>
          ))}
        </div>

        {breakdown.topSkills.length > 0 || breakdown.topDocs.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 border-t border-border pt-2">
            {breakdown.topSkills.map((sk) => (
              <span
                key={`sk:${sk.label}`}
                className="rounded-[3px] border border-purple-400/40 bg-purple-500/10 px-2 py-0.5 font-mono text-[11px] text-purple-200"
              >
                ⚡ {sk.label} ({sk.count}×)
              </span>
            ))}
            {breakdown.topDocs.map((doc) => (
              <span
                key={`doc:${doc.label}`}
                className="rounded-[3px] border border-sky-400/35 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] text-sky-200"
              >
                📘 {doc.label} ({doc.count}×)
              </span>
            ))}
          </div>
        ) : null}
      </div>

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
