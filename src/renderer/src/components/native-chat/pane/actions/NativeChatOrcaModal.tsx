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
  ContextXRaySnapshot
} from '../../../../../../shared/pets/orca-tamagotchi-types'
import {
  computeContextXRayBreakdown,
  filterTamagotchiSessions,
  formatCompactTokens,
  loadOrcaTamagotchiPrefs
} from '../../../orca-tamagotchi/orca-tamagotchi-logic'
import { OrcaDiagnosticsSections } from '../../../orca-tamagotchi/OrcaDiagnosticsSections'
import { buildContextXRayAiPrompt } from '../../../orca-tamagotchi/orca-tamagotchi-ai-report'
import { CopyXRayAiPromptButton } from '../../../orca-tamagotchi/CopyXRayAiPromptButton'

const AGENT_LABELS: Record<ContextXRayAgent, string> = {
  claude: 'Claude',
  codex: 'Codex',
  antigravity: 'Antigravity'
}

function rawSessionIdOf(prefixedId: string): string {
  const idx = prefixedId.indexOf(':')
  return idx === -1 ? prefixedId : prefixedId.slice(idx + 1)
}

export function findMatchingChatSession(
  sessions: readonly ContextXRaySession[],
  providerSessionId: string | undefined,
  nativeSessionId: string
): ContextXRaySession | null {
  if (providerSessionId) {
    const exact = sessions.find((s) => rawSessionIdOf(s.sessionId) === providerSessionId)
    if (exact) {
      return exact
    }
  }
  return sessions.find((s) => rawSessionIdOf(s.sessionId) === nativeSessionId) ?? null
}

type NativeChatOrcaModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessionId: string
}

export function NativeChatOrcaModal({
  open,
  onOpenChange,
  sessionId
}: NativeChatOrcaModalProps): React.JSX.Element {
  const paneKey = chatPaneKey(sessionId)
  const providerSessionId = useAgentStatus(paneKey)?.providerSession?.id
  const [snapshot, setSnapshot] = useState<ContextXRaySnapshot | null>(null)
  const [isScanning, setIsScanning] = useState(false)

  const refresh = useCallback(async () => {
    const fetcher = window.api?.pet?.getContextXRay
    if (!fetcher) {
      return
    }
    setIsScanning(true)
    try {
      setSnapshot(await fetcher())
    } catch {
      // Keep previous snapshot on transient scan failure.
    } finally {
      setIsScanning(false)
    }
  }, [])

  useEffect(() => {
    if (open) {
      void refresh()
    }
  }, [open, refresh])

  const chatSession = useMemo(
    () =>
      snapshot ? findMatchingChatSession(snapshot.sessions, providerSessionId, sessionId) : null,
    [providerSessionId, sessionId, snapshot]
  )

  const breakdown = useMemo(
    () => (chatSession ? computeContextXRayBreakdown([chatSession], 'all') : null),
    [chatSession]
  )

  const projectImpact = useMemo(() => {
    if (!chatSession || !snapshot) {
      return null
    }
    const prefs = loadOrcaTamagotchiPrefs()
    const recent = filterTamagotchiSessions(snapshot.sessions, {
      range: '7d',
      ignoredProjectKeys: [],
      ignoreBotsAndAutomations: prefs.ignoreBotsAndAutomations,
      startedAtMs: prefs.startedAtMs,
      projectResetAtMs: prefs.projectResetAtMs
    }).filter((s) => s.projectKey === chatSession.projectKey)

    const projTokens = Math.max(
      chatSession.totalTokens,
      recent.reduce((sum, s) => sum + s.totalTokens, 0)
    )
    const projTurns = Math.max(
      chatSession.turns,
      recent.reduce((sum, s) => sum + s.turns, 0)
    )
    return {
      projectTokens: projTokens,
      projectTurns: projTurns,
      tokenSharePct:
        projTokens > 0
          ? Math.min(100, Math.round((chatSession.totalTokens / projTokens) * 100))
          : 0,
      turnSharePct:
        projTurns > 0 ? Math.min(100, Math.round((chatSession.turns / projTurns) * 100)) : 0
    }
  }, [chatSession, snapshot])

  const cachePct =
    breakdown && breakdown.cacheReuseRate !== null
      ? Math.round(breakdown.cacheReuseRate * 100)
      : null
  const docsSkillsPct = breakdown
    ? breakdown.categoryPercents.docs + breakdown.categoryPercents.skills
    : 0

  const buildAiPrompt = useCallback(() => {
    if (!chatSession || !breakdown) {
      return ''
    }
    return buildContextXRayAiPrompt({
      scopeTitle: `Chat in ${chatSession.projectLabel}`,
      scopeMeta: `${AGENT_LABELS[chatSession.agent]} • branch: ${chatSession.branch ?? 'none'} • ${chatSession.turns} turns • ${chatSession.durationMinutes}m`,
      breakdown,
      extraContextLines: projectImpact
        ? [
            `**Project 7d share:** ${projectImpact.tokenSharePct}% of tokens (${formatCompactTokens(chatSession.totalTokens)} / ${formatCompactTokens(projectImpact.projectTokens)}), ${projectImpact.turnSharePct}% of turns`
          ]
        : undefined
    })
  }, [breakdown, chatSession, projectImpact])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        surface="opaque-panel"
        className="max-w-2xl overflow-hidden rounded-[4px] border-border bg-card p-0 text-card-foreground sm:max-w-2xl"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Chat X-Ray &amp; Diagnostics</DialogTitle>
          <DialogDescription>
            Local token usage, context breakdown, and workflow diagnostics for this conversation.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/25 px-4 py-3 pr-10">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-[4px] border border-sky-400/35 bg-[radial-gradient(circle_at_50%_28%,rgba(56,189,248,0.28),rgba(7,16,29,0.9))]">
              <svg width="20" height="16" viewBox="0 0 36 28" fill="none" aria-hidden="true">
                <ellipse
                  cx="17"
                  cy="15"
                  rx="11"
                  ry="8"
                  fill="#0f172a"
                  stroke="#7dd3fc"
                  strokeWidth="1.6"
                />
                <path
                  d="M16 7 C17 2 21 3 20 8 Z"
                  fill="#0f172a"
                  stroke="#7dd3fc"
                  strokeWidth="1.4"
                />
                <path
                  d="M27 15 L34 10 L32 15 L34 20 Z"
                  fill="#0f172a"
                  stroke="#7dd3fc"
                  strokeWidth="1.4"
                />
                <ellipse cx="14" cy="19" rx="6" ry="3.2" fill="#f8fafc" />
                <ellipse cx="13" cy="12.5" rx="2.6" ry="1.6" fill="#f8fafc" />
                <circle cx="10.2" cy="14" r="1.2" fill="#f8fafc" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-foreground">
                This Chat • X-Ray &amp; Diagnostics
              </div>
              <div className="truncate text-2xs text-muted-foreground">
                {chatSession
                  ? `${chatSession.projectLabel} • ${chatSession.branch ?? 'no branch'} • ${AGENT_LABELS[chatSession.agent]} • ${chatSession.turns} turns • ${chatSession.durationMinutes}m`
                  : '100% local transcript scan • zero AI tokens'}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {chatSession && breakdown ? (
              <CopyXRayAiPromptButton buildPrompt={buildAiPrompt} />
            ) : null}
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7 shrink-0 text-muted-foreground hover:text-foreground"
              onClick={() => void refresh()}
              disabled={isScanning}
              title="Refresh local transcript"
            >
              <RefreshCw className={cn('size-3.5', isScanning && 'animate-spin')} />
            </Button>
          </div>
        </div>

        <div className="scrollbar-sleek max-h-[65vh] space-y-3 overflow-y-auto p-4">
          {!chatSession || !breakdown ? (
            <div className="rounded-[4px] border border-border bg-muted/30 p-6 text-center text-xs text-muted-foreground">
              {isScanning
                ? 'Scanning local transcript for this chat...'
                : 'No local transcript found for this chat yet. Send a message and click refresh once the first turn completes.'}
            </div>
          ) : (
            <>
              {projectImpact ? (
                <div className="space-y-2 rounded-[4px] border border-sky-400/30 bg-sky-500/10 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span>Impact on {chatSession.projectLabel} (7d)</span>
                    <span className="font-mono text-sky-300">
                      {projectImpact.tokenSharePct}% of project tokens
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-background/80">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400"
                      style={{ width: `${Math.max(3, projectImpact.tokenSharePct)}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-muted-foreground">
                    <span>
                      <strong className="font-mono text-foreground">
                        {formatCompactTokens(chatSession.totalTokens)}
                      </strong>{' '}
                      of {formatCompactTokens(projectImpact.projectTokens)} project tokens
                    </span>
                    <span>
                      {chatSession.turns} of {projectImpact.projectTurns} project turns (
                      {projectImpact.turnSharePct}%)
                    </span>
                  </div>
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-[4px] border border-border bg-muted/35 p-2.5">
                  <div className="text-3xs text-muted-foreground">Chat Tokens</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-sky-400">
                    {formatCompactTokens(breakdown.totalTokens)}
                  </div>
                  <div className="text-3xs text-muted-foreground">
                    {breakdown.estimatedCostUsd !== null
                      ? `~$${breakdown.estimatedCostUsd.toFixed(2)} est.`
                      : `${breakdown.turns} turns`}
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
                      ? `avg ${formatCompactTokens(breakdown.avgTurnTokens)}/turn`
                      : 'No turn usage'}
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
                scopeLabel="In this conversation"
                consumersHeading="Top commands & context consumers"
                consumersSubheading="Heaviest items in this chat"
                showChipCounts={false}
              />
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
