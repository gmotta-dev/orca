import type {
  ContextConsumerEntry,
  ContextConsumerKind
} from '../../../../shared/pets/orca-tamagotchi-types'
import {
  formatCompactTokens,
  formatDurationMs,
  XRAY_CATEGORY_META,
  type ContextXRayBreakdown
} from './orca-tamagotchi-logic'

const KIND_TAG: Record<ContextConsumerKind, string> = {
  skill: 'SKILL',
  doc: 'DOC',
  code: 'CODE',
  terminal: 'TERM'
}

function formatConsumerLine(item: ContextConsumerEntry, countFirst: boolean): string {
  const estTok = formatCompactTokens(Math.round(item.chars / 4))
  const failedSuffix = item.failedCount ? `, ${item.failedCount} failed` : ''
  const metrics = countFirst
    ? `${item.count}x (~${estTok} tok${failedSuffix})`
    : `~${estTok} tok (${item.count}x${failedSuffix})`
  return `- [${KIND_TAG[item.kind]}] \`${item.label}\` — ${metrics}`
}

export type ContextXRayAiPromptInput = {
  scopeTitle: string
  scopeMeta: string
  breakdown: ContextXRayBreakdown
  promptPreview?: string | null
  extraContextLines?: readonly string[]
}

export function buildContextXRayAiPrompt({
  scopeTitle,
  scopeMeta,
  breakdown,
  promptPreview,
  extraContextLines
}: ContextXRayAiPromptInput): string {
  const cachePct =
    breakdown.cacheReuseRate !== null ? `${Math.round(breakdown.cacheReuseRate * 100)}%` : 'n/a'
  const costText =
    breakdown.estimatedCostUsd !== null ? ` (~$${breakdown.estimatedCostUsd.toFixed(2)} est.)` : ''
  const totalMeasuredMs = breakdown.thinkingDurationMs + breakdown.toolsDurationMs
  const thinkingPct =
    totalMeasuredMs > 0 ? Math.round((breakdown.thinkingDurationMs / totalMeasuredMs) * 100) : 0
  const toolsPct = totalMeasuredMs > 0 ? 100 - thinkingPct : 0
  const timeSplit =
    totalMeasuredMs > 0
      ? `LLM Thinking ${formatDurationMs(breakdown.thinkingDurationMs)} (${thinkingPct}%) vs Tools & Terminal ${formatDurationMs(breakdown.toolsDurationMs)} (${toolsPct}%) | Avg ${formatDurationMs(breakdown.avgTurnDurationMs)} / turn`
      : 'No step timestamps recorded'

  const mixParts = XRAY_CATEGORY_META.filter((cat) => breakdown.categoryPercents[cat.key] > 0).map(
    (cat) => `${cat.label} ${breakdown.categoryPercents[cat.key]}%`
  )

  const lines: string[] = [
    '# Mini Orca — Context X-Ray Audit Request',
    '',
    'Analyze the local AI workflow telemetry below (collected by Orca Context X-Ray) and diagnose concrete causes of token waste, slow loops, or excessive repeated tool/command calls. Inspect relevant project files (`AGENTS.md`, skills, scripts, hooks, tests) if available in this workspace, then suggest prioritized, actionable fixes.',
    '',
    '## Scope',
    `- **Target:** ${scopeTitle}`,
    `- **Details:** ${scopeMeta}`
  ]

  if (promptPreview) {
    lines.push(`- **User prompt:** "${promptPreview}"`)
  }
  if (extraContextLines) {
    for (const extra of extraContextLines) {
      lines.push(`- ${extra}`)
    }
  }

  lines.push(
    '',
    '## Context Health & Time',
    `- **Tokens:** ${formatCompactTokens(breakdown.totalTokens)} total${costText} | ${breakdown.turns} turns | avg ${formatCompactTokens(breakdown.avgTurnTokens)}/turn | peak ${formatCompactTokens(breakdown.peakTurnTokens)}`,
    `- **Cache reuse:** ${cachePct}`,
    `- **Time split:** ${timeSplit}`,
    `- **Activity counts:** ${breakdown.readCount} reads · ${breakdown.editCount} edits · ${breakdown.commandCount} commands`,
    '',
    '## Waste & Thrashing Signals',
    `- File re-reads (3x+): ${breakdown.reReadFileCount}`,
    `- Edit loops (5x+): ${breakdown.editLoopCount}`,
    `- Failed commands: ${breakdown.failedCommandCount}`
  )

  if (breakdown.topRepeatedConsumers.length > 0) {
    lines.push('', '## Most Repeated Commands & Files (2x+)')
    for (const item of breakdown.topRepeatedConsumers) {
      lines.push(formatConsumerLine(item, true))
    }
  }

  if (breakdown.topConsumers.length > 0) {
    lines.push('', '## Top Context Consumers (by size)')
    for (const item of breakdown.topConsumers) {
      lines.push(formatConsumerLine(item, false))
    }
  }

  lines.push(
    '',
    '## Context Mix & Docs/Skills Read',
    `- **Mix (~${formatCompactTokens(breakdown.estimatedTokens)} est. tokens):** ${mixParts.length > 0 ? mixParts.join(', ') : 'n/a'}`
  )

  if (breakdown.topSkills.length > 0) {
    lines.push(
      `- **Skills read:** ${breakdown.topSkills.map((s) => `\`${s.label}\` (${s.count}x)`).join(', ')}`
    )
  }
  if (breakdown.topDocs.length > 0) {
    lines.push(
      `- **Docs/rules read:** ${breakdown.topDocs.map((d) => `\`${d.label}\` (${d.count}x)`).join(', ')}`
    )
  }

  lines.push(
    '',
    '## What to answer',
    '1. **Anomalies:** Which repeated commands, file re-reads, edit loops, or heavy outputs look abnormal or avoidable?',
    '2. **Root causes:** Why are they happening (missing instructions in `AGENTS.md`/skills, noisy command output, unfiltered test/lint runs, large monolithic files, low cache hit rate)?',
    '3. **Concrete fixes:** Ranked list of exact edits (to `AGENTS.md`, `SKILL.md`, scripts, hooks, or prompt workflow) ordered by expected token/time savings.'
  )

  return lines.join('\n')
}
