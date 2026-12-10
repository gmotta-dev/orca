import { cn } from '@/lib/class-names'
import type {
  ContextXRayCategory,
  ContextXRayProjectOption
} from '../../../../shared/pets/orca-tamagotchi-types'
import { formatCompactTokens, type ContextXRayBreakdown } from './orca-tamagotchi-logic'

const CATEGORY_META: readonly {
  key: ContextXRayCategory
  label: string
  barClass: string
}[] = [
  { key: 'skills', label: 'Skills (SKILL.md)', barClass: 'bg-purple-400' },
  { key: 'docs', label: 'Docs & Rules (*.md)', barClass: 'bg-sky-400' },
  { key: 'codeRead', label: 'Code Reads', barClass: 'bg-indigo-400' },
  { key: 'codeEdit', label: 'Code Edits / Diffs', barClass: 'bg-emerald-400' },
  { key: 'terminal', label: 'Terminal / Logs', barClass: 'bg-orange-400' },
  { key: 'chat', label: 'Conversation', barClass: 'bg-slate-400' }
]

type OrcaContextXRayTabProps = {
  isScanning: boolean
  activeProjects: readonly ContextXRayProjectOption[]
  selectedProjectKey: string
  onSelectProjectKey: (key: string) => void
  breakdown: ContextXRayBreakdown
}

export function OrcaContextXRayTab({
  isScanning,
  activeProjects,
  selectedProjectKey,
  onSelectProjectKey,
  breakdown
}: OrcaContextXRayTabProps): React.JSX.Element {
  const docsRatioPct =
    breakdown.sessionsAnalyzed > 0
      ? Math.round((breakdown.sessionsWithDocsOrSkills / breakdown.sessionsAnalyzed) * 100)
      : 0

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/35 px-3 py-2">
        <div className="text-xs font-medium">Filter X-Ray by project:</div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectProjectKey('all')}
            className={cn(
              'rounded-md border px-2 py-0.5 text-[11px] transition',
              selectedProjectKey === 'all'
                ? 'border-sky-400 bg-sky-400/15 font-semibold text-foreground'
                : 'border-border bg-background text-muted-foreground hover:text-foreground'
            )}
          >
            All active projects
          </button>
          {activeProjects.map((proj) => (
            <button
              key={proj.key}
              type="button"
              onClick={() => onSelectProjectKey(proj.key)}
              className={cn(
                'rounded-md border px-2 py-0.5 text-[11px] transition',
                selectedProjectKey === proj.key
                  ? 'border-sky-400 bg-sky-400/15 font-semibold text-foreground'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground'
              )}
            >
              {proj.label}
            </button>
          ))}
        </div>
      </div>

      {breakdown.totalChars === 0 ? (
        <div className="rounded-lg border border-border bg-muted/30 p-6 text-center text-xs text-muted-foreground">
          {isScanning
            ? 'Scanning local transcripts (Claude, Codex, and Antigravity)...'
            : 'No transcripts found for this filter and range.'}
        </div>
      ) : (
        <>
          <div className="space-y-2.5 rounded-lg border border-border bg-muted/35 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold">
                Proportional context distribution (~{formatCompactTokens(breakdown.estimatedTokens)}{' '}
                est. tokens)
              </span>
              <span className="text-[11px] text-muted-foreground">
                {breakdown.sessionsAnalyzed} sessions analyzed
              </span>
            </div>

            <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-background">
              {CATEGORY_META.map((cat) => {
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
              {CATEGORY_META.map((cat) => (
                <span key={cat.key} className="inline-flex items-center gap-1.5">
                  <span className={cn('size-2 rounded-xs', cat.barClass)} />
                  {cat.label} ({breakdown.categoryPercents[cat.key]}%)
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-border bg-muted/35 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold">Skills &amp; Docs read</span>
              <span className="text-[11px] text-muted-foreground">
                {breakdown.sessionsWithDocsOrSkills} of {breakdown.sessionsAnalyzed} sessions read
                docs/skills ({docsRatioPct}%)
              </span>
            </div>

            {breakdown.topSkills.length === 0 && breakdown.topDocs.length === 0 ? (
              <div className="text-xs text-muted-foreground">
                No skills (SKILL.md) or documentation (*.md) were read in these sessions.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {breakdown.topSkills.map((sk) => (
                  <span
                    key={`sk:${sk.label}`}
                    className="rounded-md border border-purple-400/40 bg-purple-500/10 px-2 py-0.5 font-mono text-[11px] text-purple-200"
                  >
                    ⚡ {sk.label} ({sk.count}×)
                  </span>
                ))}
                {breakdown.topDocs.map((doc) => (
                  <span
                    key={`doc:${doc.label}`}
                    className="rounded-md border border-sky-400/35 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] text-sky-200"
                  >
                    📘 {doc.label} ({doc.count}×)
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2.5 rounded-lg border border-border bg-muted/35 p-3">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Breakdown by category</span>
              <span className="text-[11px] font-normal text-muted-foreground">
                {breakdown.readCount} reads • {breakdown.editCount} edits • {breakdown.commandCount}{' '}
                commands
              </span>
            </div>
            <div className="space-y-2">
              {CATEGORY_META.map((cat) => {
                const pct = breakdown.categoryPercents[cat.key]
                const estTok = Math.round(breakdown.categoryChars[cat.key] / 4)
                return (
                  <div key={cat.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{cat.label}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {pct}% • ~{formatCompactTokens(estTok)} tok
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-background">
                      <div
                        className={cn('h-full rounded-full', cat.barClass)}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </>
      )}
    </>
  )
}
