import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import { useAgentStatus } from '@/runtime/agent-status/use-agent-status'
import { chatPaneKey } from '../../../../../../shared/agent-session/view/structured-agent-session-projection'
import type {
  ContextXRayAgent,
  ContextXRaySession,
  ContextXRayTurnSnapshot
} from '../../../../../../shared/pets/orca-tamagotchi-types'
import {
  computeContextXRayBreakdown,
  formatCompactTokens,
  formatDurationMs
} from '../../../orca-tamagotchi/orca-tamagotchi-logic'
import { OrcaDiagnosticsSections } from '../../../orca-tamagotchi/OrcaDiagnosticsSections'
import { buildContextXRayAiPrompt } from '../../../orca-tamagotchi/orca-tamagotchi-ai-report'
import { CopyXRayAiPromptButton } from '../../../orca-tamagotchi/CopyXRayAiPromptButton'

const AGENT_LABELS: Record<ContextXRayAgent, string> = {
  claude: 'Claude',
  codex: 'Codex',
  antigravity: 'Antigravity'
}

function toSyntheticSession(turn: ContextXRayTurnSnapshot): ContextXRaySession {
  return {
    sessionId: turn.sessionId,
    agent: turn.agent,
    projectKey: 'round',
    projectLabel: 'Round',
    branch: null,
    model: null,
    lastActiveAt: new Date(turn.endedAtMs).toISOString(),
    lastActiveMs: turn.endedAtMs,
    durationMinutes: Math.max(1, Math.round(turn.durationMs / 60_000)),
    turns: turn.internalTurns,
    inputTokens: turn.inputTokens,
    outputTokens: turn.outputTokens,
    cacheReadTokens: turn.cacheReadTokens,
    cacheWriteTokens: turn.cacheWriteTokens,
    totalTokens: turn.totalTokens,
    peakTurnTokens: turn.peakTurnTokens,
    thinkingDurationMs: turn.thinkingDurationMs,
    toolsDurationMs: turn.toolsDurationMs,
    estimatedCostUsd: turn.estimatedCostUsd,
    isBotOrAutomation: false,
    categoryChars: turn.categoryChars,
    skillsRead: turn.skillsRead,
    docsRead: turn.docsRead,
    readCount: turn.readCount,
    editCount: turn.editCount,
    commandCount: turn.commandCount,
    reReadFileCount: turn.reReadFileCount,
    editLoopCount: turn.editLoopCount,
    failedCommandCount: turn.failedCommandCount,
    topConsumers: turn.topConsumers,
    topRepeatedConsumers: turn.topRepeatedConsumers
  }
}

type NativeChatTurnOrcaModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessionId: string
  messageTimestampMs?: number
}

export function NativeChatTurnOrcaModal({
  open,
  onOpenChange,
  sessionId,
  messageTimestampMs
}: NativeChatTurnOrcaModalProps): React.JSX.Element {
  const paneKey = chatPaneKey(sessionId)
  const providerSessionId = useAgentStatus(paneKey)?.providerSession?.id
  const [turn, setTurn] = useState<ContextXRayTurnSnapshot | null>(null)
  const [isScanning, setIsScanning] = useState(false)

  const refresh = useCallback(async () => {
    const fetcher = window.api?.pet?.getTurnXRay
    if (!fetcher) {
      return
    }
    setIsScanning(true)
    try {
      setTurn(await fetcher({ sessionId, providerSessionId, messageTimestampMs }))
    } catch {
      // Keep previous snapshot on transient scan failure.
    } finally {
      setIsScanning(false)
    }
  }, [messageTimestampMs, providerSessionId, sessionId])

  useEffect(() => {
    if (open) {
      void refresh()
    }
  }, [open, refresh])

  const breakdown = useMemo(
    () => (turn ? computeContextXRayBreakdown([toSyntheticSession(turn)], 'all') : null),
    [turn]
  )

  const cachePct =
    breakdown && breakdown.cacheReuseRate !== null
      ? Math.round(breakdown.cacheReuseRate * 100)
      : null
  const docsSkillsPct = breakdown
    ? breakdown.categoryPercents.docs + breakdown.categoryPercents.skills
    : 0
  const chatSharePct =
    turn && turn.chatTotalTokens > 0
      ? Math.min(100, Math.round((turn.totalTokens / turn.chatTotalTokens) * 100))
      : 0

  const buildAiPrompt = useCallback(() => {
    if (!turn || !breakdown) {
      return ''
    }
    return buildContextXRayAiPrompt({
      scopeTitle: `Round ${turn.roundIndex} of ${turn.totalRounds}`,
      scopeMeta: `${AGENT_LABELS[turn.agent]} • ${turn.internalTurns} model steps • ${formatDurationMs(turn.durationMs)}`,
      breakdown,
      promptPreview: turn.promptPreview,
      extraContextLines:
        turn.chatTotalTokens > 0
          ? [
              `**Share of this chat:** ${chatSharePct}% (${formatCompactTokens(turn.totalTokens)} / ${formatCompactTokens(turn.chatTotalTokens)} tokens)`
            ]
          : undefined
    })
  }, [breakdown, chatSharePct, turn])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        surface="opaque-panel"
        className="max-w-2xl overflow-hidden rounded-[4px] border-border bg-card p-0 text-card-foreground sm:max-w-2xl"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Round X-Ray &amp; Diagnostics</DialogTitle>
          <DialogDescription>
            Local token usage, context breakdown, and workflow diagnostics for this response round.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/25 px-4 py-3 pr-10">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-[4px] border border-sky-400/35 bg-[radial-gradient(circle_at_50%_28%,rgba(56,189,248,0.28),rgba(7,16,29,0.9))]">
              <svg width="20" height="16" viewBox="0 0 40 32" fill="none" aria-hidden="true">
                <path
                  d="M17.5 8.5 C18.5 3.2 22.8 3.6 22 9.4 Z"
                  fill="#111827"
                  stroke="#38bdf8"
                  strokeWidth="1.2"
                />
                <path
                  d="M28.5 16.5 L36.5 11.2 C35.5 14.5 34.4 16 33.4 16.6 C34.4 17.3 35.5 18.8 36.5 22 L28.5 17.6 Z"
                  fill="#111827"
                  stroke="#38bdf8"
                  strokeWidth="1.2"
                />
                <ellipse
                  cx="18.2"
                  cy="16.8"
                  rx="12"
                  ry="8.8"
                  fill="#111827"
                  stroke="#38bdf8"
                  strokeWidth="1.35"
                />
                <path
                  d="M7.5 18.2 C9.5 23.4 16.8 25.2 23.8 23 C20.8 20.6 15.8 19.6 11.4 19.6 C9.6 19.6 8.3 19.1 7.5 18.2 Z"
                  fill="#f8fafc"
                />
                <ellipse
                  cx="15.2"
                  cy="13.4"
                  rx="3.1"
                  ry="1.8"
                  transform="rotate(-14 15.2 13.4)"
                  fill="#f8fafc"
                />
                <circle cx="11.4" cy="15.6" r="1.5" fill="#020617" />
                <circle cx="10.9" cy="15.1" r="0.55" fill="#ffffff" />
                <ellipse cx="12.6" cy="18.1" rx="1.6" ry="0.9" fill="#fb7185" fillOpacity="0.72" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-foreground">
                {turn
                  ? `Round ${turn.roundIndex} of ${turn.totalRounds} • X-Ray`
                  : 'Round X-Ray & Diagnostics'}
              </div>
              <div className="truncate text-2xs text-muted-foreground">
                {turn
                  ? `${AGENT_LABELS[turn.agent]} • ${turn.internalTurns} model steps • ${formatDurationMs(turn.durationMs)}`
                  : '100% local transcript scan • zero AI tokens'}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {turn && breakdown ? <CopyXRayAiPromptButton buildPrompt={buildAiPrompt} /> : null}
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7 shrink-0 text-muted-foreground hover:text-foreground"
              onClick={() => void refresh()}
              disabled={isScanning}
              title="Refresh round transcript"
            >
              <RefreshCw className={cn('size-3.5', isScanning && 'animate-spin')} />
            </Button>
          </div>
        </div>

        <div className="scrollbar-sleek max-h-[65vh] space-y-3 overflow-y-auto p-4">
          {!turn || !breakdown ? (
            <div className="rounded-[4px] border border-border bg-muted/30 p-6 text-center text-xs text-muted-foreground">
              {isScanning
                ? 'Reading this response round from the local transcript...'
                : 'No local transcript data found for this round yet.'}
            </div>
          ) : (
            <>
              {turn.promptPreview ? (
                <div className="rounded-[4px] border border-border bg-muted/30 px-3 py-2 text-2xs text-muted-foreground">
                  <span className="font-semibold text-foreground">Prompt: </span>
                  <span>{turn.promptPreview}</span>
                </div>
              ) : null}

              <div className="space-y-2 rounded-[4px] border border-sky-400/30 bg-sky-500/10 p-3">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span>Share of this chat</span>
                  <span className="font-mono text-sky-300">{chatSharePct}% of chat tokens</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-background/80">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400"
                    style={{ width: `${Math.max(3, chatSharePct)}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-muted-foreground">
                  <span>
                    <strong className="font-mono text-foreground">
                      {formatCompactTokens(turn.totalTokens)}
                    </strong>{' '}
                    of {formatCompactTokens(turn.chatTotalTokens)} total chat tokens
                  </span>
                  <span>
                    {turn.readCount} reads • {turn.editCount} edits • {turn.commandCount} commands
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-[4px] border border-border bg-muted/35 p-2.5">
                  <div className="text-3xs text-muted-foreground">Round Tokens</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-sky-400">
                    {formatCompactTokens(breakdown.totalTokens)}
                  </div>
                  <div className="text-3xs text-muted-foreground">
                    {breakdown.estimatedCostUsd !== null
                      ? `~$${breakdown.estimatedCostUsd.toFixed(2)} est.`
                      : `${turn.internalTurns} steps`}
                  </div>
                </div>

                <div className="rounded-[4px] border border-border bg-muted/35 p-2.5">
                  <div className="text-3xs text-muted-foreground">Cache Reuse</div>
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
                  <div className="text-3xs text-muted-foreground">Prompt cache hits</div>
                </div>

                <div className="rounded-[4px] border border-border bg-muted/35 p-2.5">
                  <div className="text-3xs text-muted-foreground">Peak Context</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-foreground">
                    {breakdown.peakTurnTokens > 0
                      ? formatCompactTokens(breakdown.peakTurnTokens)
                      : '—'}
                  </div>
                  <div className="text-3xs text-muted-foreground">
                    {breakdown.avgTurnTokens > 0
                      ? `avg ${formatCompactTokens(breakdown.avgTurnTokens)}/step`
                      : 'No step usage'}
                  </div>
                </div>

                <div className="rounded-[4px] border border-border bg-muted/35 p-2.5">
                  <div className="text-3xs text-muted-foreground">Docs &amp; Skills</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-purple-300">
                    {docsSkillsPct}%
                  </div>
                  <div className="text-3xs text-muted-foreground">
                    {breakdown.topSkills.length} skills • {breakdown.topDocs.length} docs
                  </div>
                </div>
              </div>

              <OrcaDiagnosticsSections
                breakdown={breakdown}
                scopeLabel="In this response round"
                consumersHeading="Top commands & files in this round"
                consumersSubheading="Heaviest items used to answer"
                showChipCounts={false}
              />
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
