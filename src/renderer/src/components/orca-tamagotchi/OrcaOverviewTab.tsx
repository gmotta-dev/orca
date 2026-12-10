import { Flame, Heart, Sparkles, Zap } from 'lucide-react'
import { cn } from '@/lib/class-names'
import type { OrcaTamagotchiRange } from '../../../../shared/pets/orca-tamagotchi-types'
import { formatCompactTokens, type OrcaAnalyticsSummary } from './orca-tamagotchi-logic'

const RANGE_SUBTITLE: Record<OrcaTamagotchiRange, string> = {
  today: 'today',
  '7d': 'last 7 days',
  '30d': 'last 30 days',
  all: 'all time'
}

type OrcaOverviewTabProps = {
  petName: string
  range: OrcaTamagotchiRange
  analytics: OrcaAnalyticsSummary
}

export function OrcaOverviewTab({
  petName,
  range,
  analytics
}: OrcaOverviewTabProps): React.JSX.Element {
  const tokenMixTotal = Math.max(
    1,
    analytics.cacheReadTokens +
      analytics.inputTokens +
      analytics.outputTokens +
      analytics.cacheWriteTokens
  )
  const cachePct = Math.round((analytics.cacheReadTokens / tokenMixTotal) * 100)
  const inputPct = Math.round((analytics.inputTokens / tokenMixTotal) * 100)
  const outputPct = Math.round((analytics.outputTokens / tokenMixTotal) * 100)
  const writePct = Math.max(0, 100 - cachePct - inputPct - outputPct)
  const maxDailyTokens = Math.max(1, ...analytics.dailyBars.map((d) => d.tokens))

  return (
    <>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-[4px] border border-border bg-muted/40 p-2.5">
          <div className="text-[11px] text-muted-foreground">Total tokens</div>
          <div className="mt-0.5 text-lg font-bold tracking-tight">
            {formatCompactTokens(analytics.totalTokens)}
          </div>
          <div className="text-[10px] text-muted-foreground">{RANGE_SUBTITLE[range]}</div>
        </div>
        <div className="rounded-[4px] border border-border bg-muted/40 p-2.5">
          <div className="text-[11px] text-muted-foreground">Cache reuse</div>
          <div className="mt-0.5 text-lg font-bold tracking-tight text-sky-400">
            {analytics.cacheReuseRate === null
              ? 'n/a'
              : `${Math.round(analytics.cacheReuseRate * 100)}%`}
          </div>
          <div className="text-[10px] text-muted-foreground">context reused</div>
        </div>
        <div className="rounded-[4px] border border-border bg-muted/40 p-2.5">
          <div className="text-[11px] text-muted-foreground">Completed turns</div>
          <div className="mt-0.5 text-lg font-bold tracking-tight">
            {analytics.turns.toLocaleString('en-US')}
          </div>
          <div className="text-[10px] text-muted-foreground">
            across {analytics.sessionsCount} sessions
          </div>
        </div>
        <div className="rounded-[4px] border border-border bg-muted/40 p-2.5">
          <div className="text-[11px] text-muted-foreground">Estimated cost</div>
          <div className="mt-0.5 text-lg font-bold tracking-tight text-emerald-400">
            {analytics.estimatedCostUsd === null
              ? 'n/a'
              : `$${analytics.estimatedCostUsd.toFixed(2)}`}
          </div>
          <div className="text-[10px] text-muted-foreground">excluding ignored</div>
        </div>
      </div>

      <div className="space-y-2.5 rounded-[4px] border border-border bg-muted/35 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold">{petName} Analytics (XP breakdown)</span>
          <span className="font-mono text-[11px] text-sky-400">
            +{analytics.periodXp.toLocaleString('en-US')} XP ({RANGE_SUBTITLE[range]})
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-[3px] border border-border bg-background/70 p-2.5">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Zap className="size-3 text-sky-400" />
                Completed turns
              </span>
              <span className="rounded-full bg-sky-400/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                +{analytics.xpFromTurns.toLocaleString('en-US')} XP
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-base font-bold">{analytics.turns.toLocaleString('en-US')}</span>
              <span className="truncate text-[11px] text-muted-foreground">
                Claude {analytics.turnsByAgent.claude} • Codex {analytics.turnsByAgent.codex} •
                Antigravity {analytics.turnsByAgent.antigravity}
              </span>
            </div>
          </div>

          <div className="rounded-[3px] border border-border bg-background/70 p-2.5">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Sparkles className="size-3 text-indigo-400" />
                Usage volume (soft)
              </span>
              <span className="rounded-full bg-sky-400/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                +{analytics.xpFromVolume.toLocaleString('en-US')} XP
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-base font-bold">
                {formatCompactTokens(analytics.totalTokens)}
              </span>
              <span className="text-[11px] text-muted-foreground">
                ~
                {formatCompactTokens(
                  analytics.turns > 0 ? analytics.totalTokens / analytics.turns : 0
                )}
                /turn (+1 XP / 250k)
              </span>
            </div>
          </div>

          <div className="rounded-[3px] border border-border bg-background/70 p-2.5">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Flame className="size-3 text-amber-400" />
                Consistency
              </span>
              <span className="rounded-full bg-sky-400/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                +{analytics.xpFromConsistency.toLocaleString('en-US')} XP
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-1.5">
                <span className="text-base font-bold">
                  {analytics.activeDays} {analytics.activeDays === 1 ? 'day' : 'days'}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  streak: {analytics.currentStreakDays}d
                </span>
              </div>
              <div className="flex gap-1">
                {analytics.last7DaysActive.map((day, idx) => (
                  <span
                    key={`${day.label}-${idx}`}
                    className={cn(
                      'flex size-4.5 items-center justify-center rounded border text-[9px]',
                      day.active
                        ? 'border-sky-400/50 bg-sky-400/20 font-semibold text-sky-200'
                        : 'border-border bg-muted/40 text-muted-foreground'
                    )}
                  >
                    {day.label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-[3px] border border-border bg-background/70 p-2.5">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Heart className="size-3 text-rose-400" />
                Pets &amp; Treats
              </span>
              <span className="rounded-full bg-sky-400/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                +{analytics.xpFromCare.toLocaleString('en-US')} XP
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-base font-bold">
                {analytics.petCountInRange} ❤️ • {analytics.feedCountInRange} 🐟
              </span>
              <span className="text-[11px] text-muted-foreground">in selected range</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-2 rounded-[4px] border border-border bg-muted/35 p-3">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>Token composition</span>
            <span className="text-[11px] font-normal text-muted-foreground">Cache vs Input</span>
          </div>
          <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-background">
            <div className="bg-sky-400" style={{ width: `${cachePct}%` }} />
            <div className="bg-indigo-400" style={{ width: `${inputPct}%` }} />
            <div className="bg-emerald-400" style={{ width: `${outputPct}%` }} />
            <div className="bg-amber-400" style={{ width: `${writePct}%` }} />
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-xs bg-sky-400" />
              Cache ({cachePct}%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-xs bg-indigo-400" />
              Input ({inputPct}%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-xs bg-emerald-400" />
              Output ({outputPct}%)
            </span>
            {writePct > 0 ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-xs bg-amber-400" />
                Cache Write ({writePct}%)
              </span>
            ) : null}
          </div>
        </div>

        <div className="space-y-2 rounded-[4px] border border-border bg-muted/35 p-3">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>Last 7 days</span>
            <span className="text-[11px] font-normal text-muted-foreground">Tokens / day</span>
          </div>
          <div className="grid h-16 grid-cols-7 items-end gap-1.5 pt-1">
            {analytics.dailyBars.map((d) => {
              const heightPct =
                d.tokens > 0 ? Math.max(12, Math.round((d.tokens / maxDailyTokens) * 100)) : 4
              return (
                <div
                  key={d.dayKey}
                  className="flex h-full flex-col items-center justify-end gap-1"
                  title={`${d.dayKey}: ${formatCompactTokens(d.tokens)} tokens (${d.turns} turns)`}
                >
                  <div
                    className={cn(
                      'w-full max-w-6 rounded-t-sm transition-all',
                      d.tokens > 0 ? 'bg-gradient-to-t from-sky-500/40 to-sky-400' : 'bg-border/60'
                    )}
                    style={{ height: `${heightPct}%` }}
                  />
                  <span className="text-[10px] text-muted-foreground">{d.label}</span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </>
  )
}
