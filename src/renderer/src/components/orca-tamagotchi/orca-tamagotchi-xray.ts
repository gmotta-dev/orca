import {
  createEmptyCategoryCounts,
  type ContextCategoryCounts,
  type ContextXRayCategory,
  type ContextXRaySession
} from '../../../../shared/pets/orca-tamagotchi-types'

export type LabelCountItem = { label: string; count: number }

export type ContextXRayBreakdown = {
  totalChars: number
  estimatedTokens: number
  sessionsAnalyzed: number
  sessionsWithDocsOrSkills: number
  categoryChars: ContextCategoryCounts
  categoryPercents: Record<ContextXRayCategory, number>
  topSkills: LabelCountItem[]
  topDocs: LabelCountItem[]
  readCount: number
  editCount: number
  commandCount: number
}

export function computeContextXRayBreakdown(
  filteredSessions: readonly ContextXRaySession[],
  selectedProjectKey: string
): ContextXRayBreakdown {
  const scoped =
    selectedProjectKey === 'all'
      ? filteredSessions
      : filteredSessions.filter((s) => s.projectKey === selectedProjectKey)

  const categoryChars = createEmptyCategoryCounts()
  const skillCounts = new Map<string, number>()
  const docCounts = new Map<string, number>()
  let sessionsWithDocsOrSkills = 0
  let readCount = 0
  let editCount = 0
  let commandCount = 0

  for (const s of scoped) {
    categoryChars.skills += s.categoryChars.skills
    categoryChars.docs += s.categoryChars.docs
    categoryChars.codeRead += s.categoryChars.codeRead
    categoryChars.codeEdit += s.categoryChars.codeEdit
    categoryChars.terminal += s.categoryChars.terminal
    categoryChars.chat += s.categoryChars.chat
    readCount += s.readCount
    editCount += s.editCount
    commandCount += s.commandCount

    if (s.skillsRead.length > 0 || s.docsRead.length > 0) {
      sessionsWithDocsOrSkills += 1
    }
    for (const sk of s.skillsRead) {
      skillCounts.set(sk, (skillCounts.get(sk) ?? 0) + 1)
    }
    for (const doc of s.docsRead) {
      docCounts.set(doc, (docCounts.get(doc) ?? 0) + 1)
    }
  }

  const totalChars =
    categoryChars.skills +
    categoryChars.docs +
    categoryChars.codeRead +
    categoryChars.codeEdit +
    categoryChars.terminal +
    categoryChars.chat

  const pct = (val: number): number => (totalChars > 0 ? Math.round((val / totalChars) * 100) : 0)

  return {
    totalChars,
    estimatedTokens: Math.round(totalChars / 4),
    sessionsAnalyzed: scoped.length,
    sessionsWithDocsOrSkills,
    categoryChars,
    categoryPercents: {
      skills: pct(categoryChars.skills),
      docs: pct(categoryChars.docs),
      codeRead: pct(categoryChars.codeRead),
      codeEdit: pct(categoryChars.codeEdit),
      terminal: pct(categoryChars.terminal),
      chat: pct(categoryChars.chat)
    },
    topSkills: [...skillCounts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
    topDocs: [...docCounts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
    readCount,
    editCount,
    commandCount
  }
}
