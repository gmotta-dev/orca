import { describe, expect, it } from 'vitest'
import type { ContextXRaySession } from '../../../../shared/pets/orca-tamagotchi-types'
import {
  computeContextXRayBreakdown,
  computeOrcaAnalytics,
  computeOrcaLevel,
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
    // 10 turns * 15 + floor(50_000 / 25_000) + 1 active day * 50 = 150 + 2 + 50 = 202 XP
    expect(lifetimeLevel.totalXp).toBe(202)
    expect(lifetimeLevel.level).toBe(2)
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
    expect(mid.level).toBeGreaterThanOrEqual(4)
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
    // 4*15 + 1 + 50 + 5 = 116 XP
    expect(lifetimeLevel.totalXp).toBe(116)
  })
})
