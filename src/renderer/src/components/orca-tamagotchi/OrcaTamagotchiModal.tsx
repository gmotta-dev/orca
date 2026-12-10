import { useCallback, useEffect, useRef, useState } from 'react'
import { Activity, Filter, Layers, RefreshCw, SlidersHorizontal, Terminal } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import type { OrcaTamagotchiRange } from '../../../../shared/pets/orca-tamagotchi-types'
import { MiniOrcaSvg } from './MiniOrcaSvg'
import { isAccessoryUnlocked, ORCA_ACCESSORIES } from './orca-tamagotchi-logic'
import { OrcaOverviewTab } from './OrcaOverviewTab'
import { OrcaProjectsTab } from './OrcaProjectsTab'
import { OrcaFiltersTab, OrcaSessionsTab } from './OrcaDetailsTabs'
import type { useOrcaTamagotchiState } from './useOrcaTamagotchiState'

type ModalTab = 'overview' | 'projects' | 'sessions' | 'filters'

type OrcaTamagotchiModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  tamagotchi: ReturnType<typeof useOrcaTamagotchiState>
}

const RANGE_OPTIONS: readonly { id: OrcaTamagotchiRange; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
  { id: 'all', label: 'All' }
]

const TABS = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'projects', label: 'Projects', icon: Layers },
  { id: 'sessions', label: 'Sessions', icon: Terminal },
  { id: 'filters', label: 'Filters', icon: SlidersHorizontal }
] as const

type PopParticle = { id: number; icon: string; x: number; y: number }

export function OrcaTamagotchiModal({
  open,
  onOpenChange,
  tamagotchi
}: OrcaTamagotchiModalProps): React.JSX.Element {
  const [tab, setTab] = useState<ModalTab>('overview')
  const [petted, setPetted] = useState(false)
  const [particles, setParticles] = useState<PopParticle[]>([])
  const [pupilOffset, setPupilOffset] = useState({ x: 0, y: 0 })
  const stageRef = useRef<HTMLDivElement | null>(null)
  const particleIdRef = useRef(0)
  const petTimerRef = useRef<number | null>(null)

  const {
    prefs,
    mood,
    isScanning,
    range,
    setRange,
    selectedProjectKey,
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
    setAccessory,
    toggleProjectIgnored,
    setIgnoreBotsAndAutomations,
    setIgnoreInLiveSidebar,
    resetProjectTracking,
    resetAllData
  } = tamagotchi

  useEffect(() => {
    if (open) {
      void refreshSnapshot()
    }
  }, [open, refreshSnapshot])

  useEffect(() => {
    return () => {
      if (petTimerRef.current !== null) {
        window.clearTimeout(petTimerRef.current)
      }
    }
  }, [])

  const spawnParticle = useCallback((icon: string, x: number, y: number) => {
    const id = ++particleIdRef.current
    setParticles((prev) => [...prev.slice(-8), { id, icon, x, y }])
    window.setTimeout(() => {
      setParticles((prev) => prev.filter((p) => p.id !== id))
    }, 850)
  }, [])

  const triggerPetVisual = useCallback(() => {
    setPetted(true)
    if (petTimerRef.current !== null) {
      window.clearTimeout(petTimerRef.current)
    }
    petTimerRef.current = window.setTimeout(() => setPetted(false), 900)
  }, [])

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    recordPet()
    triggerPetVisual()
    const rect = stageRef.current?.getBoundingClientRect()
    if (rect) {
      spawnParticle('❤️', e.clientX - rect.left - 6, e.clientY - rect.top - 8)
      spawnParticle('✨', e.clientX - rect.left + 10, e.clientY - rect.top - 12)
    }
  }

  const handleFeedClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    if (!recordFeed()) {
      return
    }
    triggerPetVisual()
    spawnParticle('🐟', 78, 52)
    spawnParticle('❤️', 96, 36)
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect()
    if (!rect) {
      return
    }
    const cx = rect.left + rect.width * 0.42
    const cy = rect.top + rect.height * 0.5
    const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 110))
    const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 70))
    setPupilOffset({ x: dx * 1.8, y: dy * 1.3 })
  }

  const ignoredCount = prefs.ignoredProjectKeys.length
  const filterParts: string[] = []
  if (ignoredCount > 0) {
    filterParts.push(`${ignoredCount} project${ignoredCount > 1 ? 's' : ''}`)
  }
  if (prefs.ignoreBotsAndAutomations) {
    filterParts.push('bots')
  }
  const filterChipLabel =
    filterParts.length > 0 ? `${filterParts.join(' + ')} ignored` : 'No active filters'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        surface="opaque-panel"
        className="max-w-3xl overflow-hidden rounded-[4px] border-border bg-card p-0 text-card-foreground sm:max-w-3xl"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{prefs.name} — AI Analytics &amp; Context X-Ray</DialogTitle>
          <DialogDescription>
            Track your Mini Orca level, token usage, personal analytics, and context breakdown.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-4 border-b border-border bg-[radial-gradient(ellipse_65%_90%_at_14%_20%,rgba(56,189,248,0.22),transparent_65%),linear-gradient(135deg,#0d233d_0%,#111827_58%,#141418_100%)] p-4 sm:grid-cols-[164px_1fr] sm:items-center">
          <div
            ref={stageRef}
            onClick={handleStageClick}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setPupilOffset({ x: 0, y: 0 })}
            title="Click to pet (+3 XP)"
            className="relative flex h-32 cursor-pointer select-none items-center justify-center overflow-hidden rounded-[4px] border border-sky-300/25 bg-[radial-gradient(circle_at_50%_25%,rgba(56,189,248,0.25),rgba(7,16,29,0.88))]"
          >
            <div className={cn(petted && 'orca-tama-squish')}>
              <MiniOrcaSvg
                mood={mood}
                accessory={effectiveAccessory}
                petted={petted}
                width={132}
                height={110}
                pupilOffset={pupilOffset}
              />
            </div>

            {particles.map((p) => (
              <span
                key={p.id}
                className="orca-tama-particle pointer-events-none absolute z-10 text-sm"
                style={{ left: p.x, top: p.y }}
              >
                {p.icon}
              </span>
            ))}

            <button
              type="button"
              onClick={handleFeedClick}
              className="absolute right-1.5 bottom-1.5 z-10 rounded-[3px] border border-slate-400/25 bg-slate-950/75 px-1.5 py-0.5 text-[11px] font-medium text-slate-100 transition hover:bg-sky-500/30"
              title="Feed fish (+8 XP)"
            >
              🐟 +8 XP
            </button>
          </div>

          <div className="flex min-w-0 flex-col gap-2.5 pr-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold text-slate-50">{prefs.name}</span>
                  <span className="rounded-full border border-sky-400/40 bg-sky-400/15 px-2 py-0.5 text-[11px] font-semibold text-sky-200">
                    Lv. {lifetimeLevel.level} • {lifetimeLevel.rankTitle}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border border-slate-400/20 bg-slate-900/70 px-2 py-0.5 text-[10px] text-slate-200">
                    Claude
                  </span>
                  <span className="rounded-full border border-slate-400/20 bg-slate-900/70 px-2 py-0.5 text-[10px] text-slate-200">
                    Codex
                  </span>
                  <span className="rounded-full border border-slate-400/20 bg-slate-900/70 px-2 py-0.5 text-[10px] text-slate-200">
                    Antigravity
                  </span>
                  <button
                    type="button"
                    onClick={() => setTab('filters')}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-200 transition hover:bg-amber-400/20"
                  >
                    <Filter className="size-2.5" />
                    {filterChipLabel}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="flex items-center gap-0.5 rounded-[4px] border border-slate-400/20 bg-slate-950/65 p-0.5">
                  {RANGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRange(opt.id)}
                      className={cn(
                        'rounded-[3px] px-2 py-0.5 text-[11px] transition',
                        range === opt.id
                          ? 'bg-sky-400/25 font-semibold text-sky-100'
                          : 'text-slate-400 hover:text-slate-200'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-7 text-slate-300 hover:bg-slate-800/70 hover:text-white"
                  onClick={() => void refreshSnapshot()}
                  disabled={isScanning}
                  title="Refresh local transcripts"
                >
                  <RefreshCw className={cn('size-3.5', isScanning && 'animate-spin')} />
                </Button>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span>
                  Total XP:{' '}
                  <strong className="text-white">
                    {lifetimeLevel.totalXp.toLocaleString('en-US')} XP
                  </strong>
                </span>
                <span>
                  {lifetimeLevel.progressPercent}% to Lv. {lifetimeLevel.level + 1}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-700/60">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400 transition-all duration-300"
                  style={{ width: `${lifetimeLevel.progressPercent}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-400">Accessories:</span>
              {ORCA_ACCESSORIES.map((acc) => {
                const unlocked = isAccessoryUnlocked(acc.id, lifetimeLevel.level)
                const active = effectiveAccessory === acc.id
                return (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => setAccessory(acc.id, lifetimeLevel.level)}
                    className={cn(
                      'rounded-[3px] border px-2 py-0.5 text-[11px] transition',
                      active
                        ? 'border-sky-400 bg-sky-400/20 font-semibold text-sky-50'
                        : 'border-slate-400/20 bg-slate-900/70 text-slate-300 hover:border-slate-300/40',
                      !unlocked && 'cursor-not-allowed opacity-45'
                    )}
                    title={unlocked ? acc.label : `Unlocks at Lv. ${acc.unlockLevel}`}
                  >
                    {acc.emoji ? `${acc.emoji} ` : ''}
                    {acc.label}
                    {!unlocked ? ` (Lv.${acc.unlockLevel})` : ''}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 border-b border-border bg-card px-4 py-2">
          {TABS.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'projects' && tab === 'projects') {
                    setSelectedProjectKey(null)
                  }
                  setTab(item.id)
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[3px] border px-2.5 py-1 text-xs font-medium transition',
                  tab === item.id
                    ? 'border-border bg-secondary text-foreground'
                    : 'border-transparent text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                )}
              >
                <Icon className="size-3.5" />
                {item.label}
              </button>
            )
          })}
        </div>

        <div className="scrollbar-sleek max-h-[58vh] space-y-3.5 overflow-y-auto p-4">
          {tab === 'overview' ? (
            <OrcaOverviewTab petName={prefs.name} range={range} analytics={analytics} />
          ) : null}
          {tab === 'projects' ? (
            <OrcaProjectsTab
              isScanning={isScanning}
              projectSummaries={projectSummaries}
              agentRows={analytics.agentRows}
              selectedProjectKey={selectedProjectKey}
              selectedProjectBreakdown={selectedProjectBreakdown}
              onSelectProjectKey={setSelectedProjectKey}
              onToggleIgnoreProject={toggleProjectIgnored}
              onResetProjectTracking={resetProjectTracking}
            />
          ) : null}
          {tab === 'sessions' ? <OrcaSessionsTab sessions={filteredSessions} /> : null}
          {tab === 'filters' ? (
            <OrcaFiltersTab
              prefs={prefs}
              knownProjects={knownProjects}
              onToggleIgnoreProject={toggleProjectIgnored}
              onSetIgnoreBots={setIgnoreBotsAndAutomations}
              onSetIgnoreLive={setIgnoreInLiveSidebar}
              onResetAllData={resetAllData}
            />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
