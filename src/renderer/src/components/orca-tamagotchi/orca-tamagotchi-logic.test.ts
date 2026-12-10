import { describe, expect, it } from 'vitest'
import type { ContextXRaySession } from '../../../../shared/pets/orca-tamagotchi-types'
import {
  computeContextXRayBreakdown,
  computeOrcaAnalytics,
  computeOrcaLevel,
  computeProjectSummaries,
  DEFAULT_ORCA_TAMAGOTCHI_PREFS,
  filterTamagotchiSessions
} from './orca-tamagotchi-logic'

function makeSession(overrides: Partial<ContextXRaySession> = {}): ContextXRaySession {
  return {
    sessionId: 's1',
    agent: 'claude',
    projectKey: 'orca',
    projectLabel: 'orca',
    branch: 'main',
    model: 'claude-sonnet-4-5',
    lastActiveAt: '2026-12-09T15:00:00Z',
    lastActiveMs: Date.parse('2026-12-09T15:00:00Z'),
    durationMinutes: 10,
    turns: 10,
    inputTokens: 10_000,
    outputTokens: 2_000,
    cacheReadTokens: 38_000,
    cacheWriteTokens: 0,
    totalTokens: 50_000,
    peakTurnTokens: 18_000,
    thinkingDurationMs: 40_000,
    toolsDurationMs: 20_000,
    estimatedCostUsd: 0.5,
    isBotOrAutomation: false,
    categoryChars: {
      skills: 400,
      docs: 600,
      codeRead: 2000,
      codeEdit: 500,
      terminal: 300,
      chat: 200
    },
    skillsRead: ['orca-cli/SKILL.md'],
    docsRead: ['orca/AGENTS.md'],
    readCount: 4,
    editCount: 2,
    commandCount: 1,
    reReadFileCount: 0,
    editLoopCount: 0,
    failedCommandCount: 0,
    topConsumers: [],
    ...overrides
  }
}

describe('orca-tamagotchi-logic', () => {
  const nowMs = Date.parse('2026-12-09T20:00:00Z')

  it('excludes ignored projects and bots/automations from analytics and XP', () => {
    const sessions: ContextXRaySession[] = [
      makeSession({ sessionId: 'a', projectKey: 'orca', projectLabel: 'orca', turns: 10 }),
      makeSession({
        sessionId: 'b',
        projectKey: 'varus',
        projectLabel: 'varus',
        turns: 50,
        totalTokens: 500_000
      }),
      makeSession({
        sessionId: 'c',
        projectKey: 'orca',
        isBotOrAutomation: true,
        turns: 40,
        totalTokens: 400_000
      })
    ]

    const prefs = {
      ...DEFAULT_ORCA_TAMAGOTCHI_PREFS,
      ignoredProjectKeys: ['varus'],
      ignoreBotsAndAutomations: true
    }

    const { period, lifetimeLevel } = computeOrcaAnalytics(sessions, prefs, '7d', nowMs)
    expect(period.turns).toBe(10)
    expect(period.sessionsCount).toBe(1)
    expect(period.projectRows.map((p) => p.key)).toEqual(['orca'])
    // 10 turns * 3 + floor(50_000 / 250_000) + 1 active day * 40 = 30 + 0 + 40 = 70 XP
    expect(lifetimeLevel.totalXp).toBe(70)
    expect(lifetimeLevel.level).toBe(1)
  })

  it('filters Context X-Ray breakdown by a specific project', () => {
    const sessions: ContextXRaySession[] = [
      makeSession({
        sessionId: 'a',
        projectKey: 'orca',
        categoryChars: { skills: 1000, docs: 0, codeRead: 1000, codeEdit: 0, terminal: 0, chat: 0 },
        skillsRead: ['orca-cli/SKILL.md'],
        docsRead: []
      }),
      makeSession({
        sessionId: 'b',
        projectKey: 'design',
        projectLabel: 'design',
        categoryChars: { skills: 0, docs: 1000, codeRead: 0, codeEdit: 0, terminal: 1000, chat: 0 },
        skillsRead: [],
        docsRead: ['docs/STYLEGUIDE.md']
      })
    ]

    const filtered = filterTamagotchiSessions(sessions, {
      range: '7d',
      ignoredProjectKeys: [],
      ignoreBotsAndAutomations: true,
      nowMs
    })

    const onlyOrca = computeContextXRayBreakdown(filtered, 'orca')
    expect(onlyOrca.sessionsAnalyzed).toBe(1)
    expect(onlyOrca.categoryPercents.skills).toBe(50)
    expect(onlyOrca.categoryPercents.docs).toBe(0)
    expect(onlyOrca.topSkills).toEqual([{ label: 'orca-cli/SKILL.md', count: 1 }])

    const onlyDesign = computeContextXRayBreakdown(filtered, 'design')
    expect(onlyDesign.sessionsAnalyzed).toBe(1)
    expect(onlyDesign.categoryPercents.docs).toBe(50)
    expect(onlyDesign.categoryPercents.terminal).toBe(50)
    expect(onlyDesign.topDocs).toEqual([{ label: 'docs/STYLEGUIDE.md', count: 1 }])
  })

  it('computes monotonically increasing level curve and rank titles', () => {
    expect(computeOrcaLevel(0)).toMatchObject({
      level: 1,
      rankTitle: 'Calf',
      progressPercent: 0
    })
    const mid = computeOrcaLevel(1500)
    expect(mid.level).toBe(3)
    expect(mid.progressPercent).toBeGreaterThanOrEqual(0)
    expect(mid.progressPercent).toBeLessThanOrEqual(100)
  })

  it('ignores sessions and interactions recorded before startedAtMs', () => {
    const oldSession = makeSession({
      sessionId: 'old',
      lastActiveMs: Date.parse('2026-12-08T10:00:00Z'),
      turns: 20,
      totalTokens: 250_000
    })
    const freshSession = makeSession({
      sessionId: 'new',
      lastActiveMs: Date.parse('2026-12-09T18:00:00Z'),
      turns: 4,
      inputTokens: 25_000,
      outputTokens: 0,
      cacheReadTokens: 0,
      totalTokens: 25_000
    })
    const prefs = {
      ...DEFAULT_ORCA_TAMAGOTCHI_PREFS,
      startedAtMs: Date.parse('2026-12-09T12:00:00Z'),
      petTimestamps: [Date.parse('2026-12-08T12:00:00Z'), Date.parse('2026-12-09T19:00:00Z')]
    }

    const { period, lifetimeLevel } = computeOrcaAnalytics(
      [oldSession, freshSession],
      prefs,
      'all',
      nowMs
    )
    expect(period.sessionsCount).toBe(1)
    expect(period.turns).toBe(4)
    expect(period.petCountInRange).toBe(1)
    // 4*3 + floor(25_000 / 250_000) + 40 + 3 = 55 XP
    expect(lifetimeLevel.totalXp).toBe(55)
  })

  it('aggregates per-project summaries and expanded diagnostic metrics', () => {
    const sessions: ContextXRaySession[] = [
      makeSession({
        sessionId: 'a',
        agent: 'claude',
        projectKey: 'orca',
        projectLabel: 'Orca',
        peakTurnTokens: 60_000,
        thinkingDurationMs: 30_000,
        toolsDurationMs: 10_000,
        reReadFileCount: 1,
        failedCommandCount: 2,
        topConsumers: [
          { label: 'docs/STYLEGUIDE.md', kind: 'doc', chars: 4000, count: 2 },
          { label: 'pnpm test', kind: 'terminal', chars: 2000, count: 2, failedCount: 2 }
        ]
      }),
      makeSession({
        sessionId: 'b',
        agent: 'antigravity',
        projectKey: 'orca',
        projectLabel: 'Orca',
        peakTurnTokens: 90_000,
        thinkingDurationMs: 20_000,
        toolsDurationMs: 40_000,
        editLoopCount: 1,
        topConsumers: [{ label: 'docs/STYLEGUIDE.md', kind: 'doc', chars: 3000, count: 1 }]
      })
    ]

    const summaries = computeProjectSummaries(sessions)
    expect(summaries).toHaveLength(1)
    expect(summaries[0]).toMatchObject({
      key: 'orca',
      sessions: 2,
      wasteCount: 4
    })
    expect(summaries[0].agents).toEqual(['claude', 'antigravity'])

    const detail = computeContextXRayBreakdown(sessions, 'orca')
    expect(detail.peakTurnTokens).toBe(90_000)
    expect(detail.thinkingDurationMs).toBe(50_000)
    expect(detail.toolsDurationMs).toBe(50_000)
    expect(detail.reReadFileCount).toBe(1)
    expect(detail.editLoopCount).toBe(1)
    expect(detail.failedCommandCount).toBe(2)
    expect(detail.topConsumers[0]).toEqual({
      label: 'docs/STYLEGUIDE.md',
      kind: 'doc',
      chars: 7000,
      count: 3
    })
  })

  it('resets tracking for a single project via projectResetAtMs without affecting other projects', () => {
    const resetAt = Date.parse('2026-12-09T16:00:00Z')
    const sessions: ContextXRaySession[] = [
      makeSession({
        sessionId: 'orca-old',
        projectKey: 'orca',
        projectLabel: 'Orca',
        lastActiveMs: Date.parse('2026-12-09T14:00:00Z'),
        turns: 20
      }),
      makeSession({
        sessionId: 'orca-new',
        projectKey: 'orca',
        projectLabel: 'Orca',
        lastActiveMs: Date.parse('2026-12-09T18:00:00Z'),
        turns: 5
      }),
      makeSession({
        sessionId: 'other-old',
        projectKey: 'kit',
        projectLabel: 'Engineering Kit',
        lastActiveMs: Date.parse('2026-12-09T12:00:00Z'),
        turns: 8
      })
    ]

    const prefs = {
      ...DEFAULT_ORCA_TAMAGOTCHI_PREFS,
      projectResetAtMs: { orca: resetAt }
    }
    const { period } = computeOrcaAnalytics(sessions, prefs, '7d', nowMs)
    expect(period.sessionsCount).toBe(2)
    expect(period.turns).toBe(13)
    expect(period.projectRows.find((p) => p.key === 'orca')?.turns).toBe(5)
    expect(period.projectRows.find((p) => p.key === 'kit')?.turns).toBe(8)
  })
})
