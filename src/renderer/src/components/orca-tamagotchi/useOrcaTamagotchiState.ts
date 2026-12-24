import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { getAgentStatusEpochNow } from '@/lib/agent-status/evidence/agent-status-epoch-clock'
import type {
  ContextXRaySession,
  ContextXRaySnapshot,
  OrcaAccessoryId,
  OrcaTamagotchiRange
} from '../../../../shared/pets/orca-tamagotchi-types'
import type { MiniOrcaMood } from './MiniOrcaSvg'
import {
  computeContextXRayBreakdown,
  computeOrcaAnalytics,
  computeProjectSummaries,
  createFreshOrcaTamagotchiPrefs,
  filterTamagotchiSessions,
  isAccessoryUnlocked,
  loadOrcaTamagotchiPrefs,
  mergeKnownProjects,
  saveOrcaTamagotchiPrefs,
  type OrcaTamagotchiPrefs
} from './orca-tamagotchi-logic'
import {
  buildWorktreeMetaIndex,
  deriveLiveOrcaStatus,
  shouldIgnoreLiveEntry
} from './orca-tamagotchi-live-mood'

const SLEEP_AFTER_IDLE_MS = 3 * 60 * 1000
const FEED_COOLDOWN_MS = 1200
const EMPTY_SESSIONS: readonly ContextXRaySession[] = []

export function useOrcaTamagotchiState(analyticsEnabled = true) {
  const [prefs, setPrefs] = useState<OrcaTamagotchiPrefs>(() => loadOrcaTamagotchiPrefs())
  const [snapshot, setSnapshot] = useState<ContextXRaySnapshot | null>(null)
  const [isScanning, setIsScanning] = useState(false)
  const [range, setRange] = useState<OrcaTamagotchiRange>('7d')
  const [selectedProjectKey, setSelectedProjectKey] = useState<string | null>(null)
  const [sleeping, setSleeping] = useState(false)
  const lastActivityAtRef = useRef<number>(0)
  const lastFeedAtRef = useRef<number>(0)
  const seenDoneTurnsRef = useRef<Set<string>>(new Set())

  const repos = useAppStoreKey('repos')
  const worktreesByRepo = useAppStoreKey('worktreesByRepo')
  const agentStatusByPaneKey = useAppStoreKey('agentStatusByPaneKey')
  const acknowledgedAgentsByPaneKey = useAppStoreKey('acknowledgedAgentsByPaneKey')
  const agentStatusEpoch = useAppStoreKey('agentStatusEpoch')

  const updatePrefs = useCallback((updater: (prev: OrcaTamagotchiPrefs) => OrcaTamagotchiPrefs) => {
    setPrefs((prev) => {
      const next = updater(prev)
      saveOrcaTamagotchiPrefs(next)
      return next
    })
  }, [])

  const refreshSnapshot = useCallback(async () => {
    const fetcher = window.api?.pet?.getContextXRay
    if (!fetcher) {
      return
    }
    setIsScanning(true)
    try {
      const next = await fetcher()
      setSnapshot(next)
    } catch {
      // Keep previous snapshot if a scan fails transiently.
    } finally {
      setIsScanning(false)
    }
  }, [])

  useEffect(() => {
    lastActivityAtRef.current = Date.now()
    const timer = window.setTimeout(() => {
      void refreshSnapshot()
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [refreshSnapshot])

  const worktreeMetaIndex = useMemo(
    () => buildWorktreeMetaIndex(repos, worktreesByRepo),
    [repos, worktreesByRepo]
  )

  const liveStatus = useMemo(
    () =>
      deriveLiveOrcaStatus({
        entries: agentStatusByPaneKey.values(),
        acknowledgedAgentsByPaneKey,
        now: getAgentStatusEpochNow(agentStatusEpoch),
        worktreeMetaMap: worktreeMetaIndex.map,
        ignoredProjectKeys: prefs.ignoredProjectKeys,
        ignoreBotsAndAutomations: prefs.ignoreBotsAndAutomations,
        ignoreInLiveSidebar: prefs.ignoreInLiveSidebar
      }),
    [
      acknowledgedAgentsByPaneKey,
      agentStatusByPaneKey,
      agentStatusEpoch,
      prefs.ignoreBotsAndAutomations,
      prefs.ignoreInLiveSidebar,
      prefs.ignoredProjectKeys,
      worktreeMetaIndex.map
    ]
  )
  const liveAgentMood = liveStatus.mood

  useEffect(() => {
    const ignored = new Set(prefs.ignoredProjectKeys)
    let newlyCompleted = 0
    for (const entry of agentStatusByPaneKey.values()) {
      if (entry.state !== 'done' || !entry.turnEndedAt || entry.turnEndedAt < prefs.startedAtMs) {
        continue
      }
      if (
        shouldIgnoreLiveEntry(entry, worktreeMetaIndex.map, ignored, prefs.ignoreBotsAndAutomations)
      ) {
        continue
      }
      const key = `${entry.paneKey}:${entry.turnEndedAt}`
      if (!seenDoneTurnsRef.current.has(key)) {
        seenDoneTurnsRef.current.add(key)
        newlyCompleted += 1
      }
    }
    if (newlyCompleted > 0) {
      lastActivityAtRef.current = Date.now()
      setSleeping(false)
      updatePrefs((prev) => ({
        ...prev,
        liveBonusTurns: prev.liveBonusTurns + newlyCompleted
      }))
    }
  }, [
    agentStatusByPaneKey,
    prefs.ignoreBotsAndAutomations,
    prefs.ignoredProjectKeys,
    prefs.startedAtMs,
    updatePrefs,
    worktreeMetaIndex.map
  ])

  useEffect(() => {
    if (liveAgentMood !== 'idle') {
      lastActivityAtRef.current = Date.now()
      setSleeping(false)
      return
    }
    const timer = window.setInterval(() => {
      if (Date.now() - lastActivityAtRef.current >= SLEEP_AFTER_IDLE_MS) {
        setSleeping(true)
      }
    }, 15_000)
    return () => window.clearInterval(timer)
  }, [liveAgentMood])

  const mood: MiniOrcaMood = liveAgentMood === 'idle' && sleeping ? 'sleep' : liveAgentMood

  const wakeUp = useCallback(() => {
    lastActivityAtRef.current = Date.now()
    setSleeping(false)
  }, [])

  const recordPet = useCallback(() => {
    wakeUp()
    const now = Date.now()
    updatePrefs((prev) => ({ ...prev, petTimestamps: [...prev.petTimestamps, now] }))
  }, [updatePrefs, wakeUp])

  const recordFeed = useCallback((): boolean => {
    const now = Date.now()
    if (now - lastFeedAtRef.current < FEED_COOLDOWN_MS) {
      return false
    }
    lastFeedAtRef.current = now
    wakeUp()
    updatePrefs((prev) => ({ ...prev, feedTimestamps: [...prev.feedTimestamps, now] }))
    return true
  }, [updatePrefs, wakeUp])

  const setCollapsed = useCallback(
    (collapsed: boolean) => updatePrefs((prev) => ({ ...prev, collapsed })),
    [updatePrefs]
  )
  const setAccessory = useCallback(
    (accessory: OrcaAccessoryId, currentLevel: number) => {
      if (isAccessoryUnlocked(accessory, currentLevel)) {
        updatePrefs((prev) => ({ ...prev, accessory }))
      }
    },
    [updatePrefs]
  )
  const toggleProjectIgnored = useCallback(
    (projectKey: string) =>
      updatePrefs((prev) => ({
        ...prev,
        ignoredProjectKeys: prev.ignoredProjectKeys.includes(projectKey)
          ? prev.ignoredProjectKeys.filter((k) => k !== projectKey)
          : [...prev.ignoredProjectKeys, projectKey]
      })),
    [updatePrefs]
  )
  const setIgnoreBotsAndAutomations = useCallback(
    (value: boolean) => updatePrefs((prev) => ({ ...prev, ignoreBotsAndAutomations: value })),
    [updatePrefs]
  )
  const setIgnoreInLiveSidebar = useCallback(
    (value: boolean) => updatePrefs((prev) => ({ ...prev, ignoreInLiveSidebar: value })),
    [updatePrefs]
  )
  const resetProjectTracking = useCallback(
    (projectKey: string) => {
      const now = Date.now()
      setSelectedProjectKey(null)
      updatePrefs((prev) => ({
        ...prev,
        projectResetAtMs: { ...prev.projectResetAtMs, [projectKey]: now }
      }))
    },
    [updatePrefs]
  )
  const resetAllData = useCallback(() => {
    const now = Date.now()
    lastActivityAtRef.current = now
    setSleeping(false)
    setSelectedProjectKey(null)
    seenDoneTurnsRef.current.clear()
    updatePrefs((prev) => ({ ...createFreshOrcaTamagotchiPrefs(now), collapsed: prev.collapsed }))
  }, [updatePrefs])

  const sessions = snapshot?.sessions ?? EMPTY_SESSIONS
  const knownProjects = useMemo(() => {
    if (!analyticsEnabled) {
      return []
    }
    const active = sessions
      .filter((s) => s.lastActiveMs >= prefs.startedAtMs)
      .map((s) => ({ key: s.projectKey, label: s.projectLabel }))
    const ignored = prefs.ignoredProjectKeys.map((key) => ({ key, label: key }))
    return mergeKnownProjects([...active, ...ignored], worktreeMetaIndex.repoLabels)
  }, [
    analyticsEnabled,
    prefs.ignoredProjectKeys,
    prefs.startedAtMs,
    sessions,
    worktreeMetaIndex.repoLabels
  ])

  const { period: analytics, lifetimeLevel } = useMemo(
    () => computeOrcaAnalytics(sessions, prefs, range),
    [prefs, range, sessions]
  )

  const filteredSessions = useMemo(
    () =>
      analyticsEnabled
        ? filterTamagotchiSessions(sessions, {
            range,
            ignoredProjectKeys: prefs.ignoredProjectKeys,
            ignoreBotsAndAutomations: prefs.ignoreBotsAndAutomations,
            startedAtMs: prefs.startedAtMs,
            projectResetAtMs: prefs.projectResetAtMs
          })
        : EMPTY_SESSIONS,
    [analyticsEnabled, prefs, range, sessions]
  )

  const effectiveSelectedProjectKey =
    selectedProjectKey && !prefs.ignoredProjectKeys.includes(selectedProjectKey)
      ? selectedProjectKey
      : null

  const projectSummaries = useMemo(
    () => (analyticsEnabled ? computeProjectSummaries(filteredSessions) : []),
    [analyticsEnabled, filteredSessions]
  )

  const selectedProjectBreakdown = useMemo(
    () =>
      analyticsEnabled && effectiveSelectedProjectKey
        ? computeContextXRayBreakdown(filteredSessions, effectiveSelectedProjectKey)
        : null,
    [analyticsEnabled, effectiveSelectedProjectKey, filteredSessions]
  )

  const effectiveAccessory: OrcaAccessoryId = isAccessoryUnlocked(
    prefs.accessory,
    lifetimeLevel.level
  )
    ? prefs.accessory
    : 'none'

  return {
    prefs,
    mood,
    activeWorkingCount: liveStatus.activeWorkingCount,
    agitationLevel: liveStatus.agitationLevel,
    isScanning,
    range,
    setRange,
    selectedProjectKey: effectiveSelectedProjectKey,
    setSelectedProjectKey,
    knownProjects,
    filteredSessions,
    projectSummaries,
    selectedProjectBreakdown,
    analytics,
    lifetimeLevel,
    effectiveAccessory,
    refreshSnapshot,
    recordPet,
    recordFeed,
    setCollapsed,
    setAccessory,
    toggleProjectIgnored,
    setIgnoreBotsAndAutomations,
    setIgnoreInLiveSidebar,
    resetProjectTracking,
    resetAllData
  }
}
