import type {
  ContextXRayProjectOption,
  OrcaAccessoryId,
  OrcaTamagotchiRange
} from '../../../../shared/pets/orca-tamagotchi-types'

export type OrcaTamagotchiPrefs = {
  name: string
  collapsed: boolean
  accessory: OrcaAccessoryId
  ignoredProjectKeys: string[]
  ignoreBotsAndAutomations: boolean
  ignoreInLiveSidebar: boolean
  petTimestamps: number[]
  feedTimestamps: number[]
  liveBonusTurns: number
  /** Only sessions and activity after this timestamp count toward progress and analytics. */
  startedAtMs: number
  /** Per-project reset cutoffs so a single project can start fresh without wiping others. */
  projectResetAtMs: Record<string, number>
}

export const DEFAULT_ORCA_TAMAGOTCHI_PREFS: OrcaTamagotchiPrefs = {
  name: 'Mini Orca',
  collapsed: false,
  accessory: 'none',
  ignoredProjectKeys: [],
  ignoreBotsAndAutomations: true,
  ignoreInLiveSidebar: true,
  petTimestamps: [],
  feedTimestamps: [],
  liveBonusTurns: 0,
  startedAtMs: 0,
  projectResetAtMs: {}
}

export function createFreshOrcaTamagotchiPrefs(nowMs = Date.now()): OrcaTamagotchiPrefs {
  return {
    ...DEFAULT_ORCA_TAMAGOTCHI_PREFS,
    startedAtMs: nowMs,
    projectResetAtMs: {}
  }
}

const STORAGE_KEY = 'orca.tamagotchi.prefs.v1'
const MAX_INTERACTION_TIMESTAMPS = 500

export type OrcaAccessoryDef = {
  id: OrcaAccessoryId
  label: string
  emoji: string
  unlockLevel: number
}

export const ORCA_ACCESSORIES: readonly OrcaAccessoryDef[] = [
  { id: 'none', label: 'None', emoji: '', unlockLevel: 1 },
  { id: 'headphones', label: 'Headphones', emoji: '🎧', unlockLevel: 3 },
  { id: 'shades', label: 'Shades', emoji: '😎', unlockLevel: 5 },
  { id: 'crown', label: 'Crown', emoji: '👑', unlockLevel: 8 }
] as const

export type OrcaLevelInfo = {
  level: number
  rankTitle: string
  totalXp: number
  currentLevelFloorXp: number
  nextLevelXp: number
  progressPercent: number
}

const RANK_TITLES: readonly { minLevel: number; title: string }[] = [
  { minLevel: 12, title: 'Leviathan' },
  { minLevel: 8, title: 'Guardian' },
  { minLevel: 5, title: 'Navigator' },
  { minLevel: 3, title: 'Explorer' },
  { minLevel: 2, title: 'Swimmer' },
  { minLevel: 1, title: 'Calf' }
]

export function xpRequiredForLevel(level: number): number {
  if (level <= 1) {
    return 0
  }
  let total = 0
  for (let lvl = 1; lvl < level; lvl += 1) {
    total += Math.round(250 * lvl ** 1.55)
  }
  return total
}

export function computeOrcaLevel(totalXp: number): OrcaLevelInfo {
  const safeXp = Math.max(0, Math.floor(totalXp))
  let level = 1
  while (level < 99 && safeXp >= xpRequiredForLevel(level + 1)) {
    level += 1
  }
  const currentLevelFloorXp = xpRequiredForLevel(level)
  const nextLevelXp = xpRequiredForLevel(level + 1)
  const span = Math.max(1, nextLevelXp - currentLevelFloorXp)
  const progressPercent = Math.max(
    0,
    Math.min(100, Math.round(((safeXp - currentLevelFloorXp) / span) * 100))
  )
  const rankTitle = RANK_TITLES.find((entry) => level >= entry.minLevel)?.title ?? 'Calf'

  return {
    level,
    rankTitle,
    totalXp: safeXp,
    currentLevelFloorXp,
    nextLevelXp,
    progressPercent
  }
}

export function isAccessoryUnlocked(accessory: OrcaAccessoryId, level: number): boolean {
  const def = ORCA_ACCESSORIES.find((item) => item.id === accessory)
  return def ? level >= def.unlockLevel : true
}

export function rangeCutoffMs(range: OrcaTamagotchiRange, nowMs: number): number {
  if (range === 'all') {
    return 0
  }
  if (range === 'today') {
    const startOfToday = new Date(nowMs)
    startOfToday.setHours(0, 0, 0, 0)
    return startOfToday.getTime()
  }
  const days = range === '7d' ? 7 : 30
  return nowMs - days * 24 * 60 * 60 * 1000
}

export function mergeKnownProjects(
  snapshotProjects: readonly ContextXRayProjectOption[],
  storeRepoLabels: readonly string[]
): ContextXRayProjectOption[] {
  const map = new Map<string, ContextXRayProjectOption>()
  for (const p of snapshotProjects) {
    map.set(p.key, p)
  }
  for (const label of storeRepoLabels) {
    const clean = label.trim()
    if (!clean) {
      continue
    }
    const key = clean.toLowerCase()
    if (!map.has(key)) {
      map.set(key, { key, label: clean })
    }
  }
  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label))
}

export function formatCompactTokens(value: number): string {
  if (value >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(1)}B`
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1)}k`
  }
  return String(Math.round(value))
}

export function loadOrcaTamagotchiPrefs(): OrcaTamagotchiPrefs {
  const nowMs = Date.now()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const fresh = createFreshOrcaTamagotchiPrefs(nowMs)
      saveOrcaTamagotchiPrefs(fresh)
      return fresh
    }
    const parsed = JSON.parse(raw) as Partial<OrcaTamagotchiPrefs>
    const hasStartedAt =
      typeof parsed.startedAtMs === 'number' &&
      Number.isFinite(parsed.startedAtMs) &&
      parsed.startedAtMs > 0
    const loaded: OrcaTamagotchiPrefs = {
      name:
        typeof parsed.name === 'string' && parsed.name.trim() && parsed.name.trim() !== 'Orquinha'
          ? parsed.name.slice(0, 24)
          : 'Mini Orca',
      collapsed: Boolean(parsed.collapsed),
      accessory:
        parsed.accessory === 'headphones' ||
        parsed.accessory === 'shades' ||
        parsed.accessory === 'crown'
          ? parsed.accessory
          : 'none',
      ignoredProjectKeys: Array.isArray(parsed.ignoredProjectKeys)
        ? parsed.ignoredProjectKeys.filter((k): k is string => typeof k === 'string')
        : [],
      ignoreBotsAndAutomations:
        typeof parsed.ignoreBotsAndAutomations === 'boolean'
          ? parsed.ignoreBotsAndAutomations
          : true,
      ignoreInLiveSidebar:
        typeof parsed.ignoreInLiveSidebar === 'boolean' ? parsed.ignoreInLiveSidebar : true,
      petTimestamps: Array.isArray(parsed.petTimestamps)
        ? parsed.petTimestamps
            .filter((n): n is number => typeof n === 'number')
            .slice(-MAX_INTERACTION_TIMESTAMPS)
        : [],
      feedTimestamps: Array.isArray(parsed.feedTimestamps)
        ? parsed.feedTimestamps
            .filter((n): n is number => typeof n === 'number')
            .slice(-MAX_INTERACTION_TIMESTAMPS)
        : [],
      liveBonusTurns:
        typeof parsed.liveBonusTurns === 'number' && parsed.liveBonusTurns >= 0
          ? Math.floor(parsed.liveBonusTurns)
          : 0,
      startedAtMs: hasStartedAt ? parsed.startedAtMs! : nowMs,
      projectResetAtMs:
        parsed.projectResetAtMs && typeof parsed.projectResetAtMs === 'object'
          ? Object.fromEntries(
              Object.entries(parsed.projectResetAtMs).filter(
                (entry): entry is [string, number] =>
                  typeof entry[0] === 'string' &&
                  typeof entry[1] === 'number' &&
                  Number.isFinite(entry[1]) &&
                  entry[1] > 0
              )
            )
          : {}
    }
    if (!hasStartedAt) {
      saveOrcaTamagotchiPrefs(loaded)
    }
    return loaded
  } catch {
    return createFreshOrcaTamagotchiPrefs(nowMs)
  }
}

export function saveOrcaTamagotchiPrefs(prefs: OrcaTamagotchiPrefs): void {
  try {
    const trimmed: OrcaTamagotchiPrefs = {
      ...prefs,
      petTimestamps: prefs.petTimestamps.slice(-MAX_INTERACTION_TIMESTAMPS),
      feedTimestamps: prefs.feedTimestamps.slice(-MAX_INTERACTION_TIMESTAMPS)
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed))
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}
