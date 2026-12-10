import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Maximize2 } from 'lucide-react'
import { usePrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'
import { cn } from '@/lib/class-names'
import {
  AQUARIUM_BACKDROP_BY_LEVEL,
  AquariumWaterEffects,
  formatAquariumStatusLabel,
  SWIM_SPEED_BY_AGITATION
} from './AquariumWaterEffects'
import { MiniOrcaSvg } from './MiniOrcaSvg'
import { useOrcaTamagotchiState } from './useOrcaTamagotchiState'

// Lazy-load the expanded dashboard modal so startup only loads the lightweight sidebar dock.
const LazyOrcaTamagotchiModal = lazy(() =>
  import('./OrcaTamagotchiModal').then((mod) => ({ default: mod.OrcaTamagotchiModal }))
)

type Particle = { id: number; icon: string; x: number; y: number }
type FishDrop = { id: number; xPct: number }

export function SidebarOrcaDock(): React.JSX.Element {
  const prefersReducedMotion = usePrefersReducedMotion()
  const [modalOpen, setModalOpen] = useState(false)
  const tamagotchi = useOrcaTamagotchiState(modalOpen)
  const [posX, setPosX] = useState(50)
  const [facingRight, setFacingRight] = useState(false)
  const [petted, setPetted] = useState(false)
  const [particles, setParticles] = useState<Particle[]>([])
  const [fishes, setFishes] = useState<FishDrop[]>([])

  const dirRef = useRef(-1)
  const posXRef = useRef(50)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const particleIdRef = useRef(0)
  const petTimerRef = useRef<number | null>(null)

  const {
    prefs,
    mood,
    activeWorkingCount,
    agitationLevel,
    lifetimeLevel,
    effectiveAccessory,
    recordPet,
    recordFeed,
    setCollapsed
  } = tamagotchi

  // Swim gently inside the aquarium; pause when sleeping, waiting, collapsed, hidden, or reduced-motion.
  useEffect(() => {
    if (prefs.collapsed || prefersReducedMotion || mood === 'sleep' || mood === 'waiting') {
      return
    }
    const timer = window.setInterval(() => {
      if (document.hidden) {
        return
      }
      const speed =
        mood === 'working' ? SWIM_SPEED_BY_AGITATION[agitationLevel] : mood === 'happy' ? 0.95 : 0.5
      let nextX = posXRef.current + dirRef.current * speed
      if (nextX <= 24) {
        nextX = 24
        dirRef.current = 1
        setFacingRight(true)
      } else if (nextX >= 76) {
        nextX = 76
        dirRef.current = -1
        setFacingRight(false)
      }
      posXRef.current = nextX
      setPosX(nextX)
    }, 55)
    return () => window.clearInterval(timer)
  }, [agitationLevel, mood, prefersReducedMotion, prefs.collapsed])

  useEffect(() => {
    return () => {
      if (petTimerRef.current !== null) {
        window.clearTimeout(petTimerRef.current)
      }
    }
  }, [])

  const triggerPetVisual = useCallback(() => {
    setPetted(true)
    if (petTimerRef.current !== null) {
      window.clearTimeout(petTimerRef.current)
    }
    petTimerRef.current = window.setTimeout(() => setPetted(false), 850)
  }, [])

  const spawnParticle = useCallback((icon: string, x: number, y: number) => {
    const id = ++particleIdRef.current
    setParticles((prev) => [...prev.slice(-6), { id, icon, x, y }])
    window.setTimeout(() => {
      setParticles((prev) => prev.filter((p) => p.id !== id))
    }, 850)
  }, [])

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    recordPet()
    triggerPetVisual()
    const rect = stageRef.current?.getBoundingClientRect()
    if (rect) {
      spawnParticle('❤️', e.clientX - rect.left - 6, e.clientY - rect.top - 6)
      spawnParticle('✨', e.clientX - rect.left + 8, e.clientY - rect.top - 10)
    }
  }

  const handleFeedClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    if (!recordFeed()) {
      return
    }
    const id = ++particleIdRef.current
    const dropX = posXRef.current
    setFishes((prev) => [...prev.slice(-3), { id, xPct: dropX }])
    window.setTimeout(() => {
      setFishes((prev) => prev.filter((f) => f.id !== id))
      triggerPetVisual()
    }, 620)
  }

  return (
    <>
      <div className="border-t border-border/60 px-2 pt-1.5 pb-1">
        {prefs.collapsed ? (
          <div className="flex items-center justify-between gap-2 rounded-[3px] border border-sky-400/20 bg-gradient-to-r from-sky-500/10 to-slate-900/30 px-2 py-1 text-[11px]">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-foreground hover:opacity-90"
              title="Expand Mini Aquarium"
            >
              <span>🐋</span>
              <span className="truncate font-semibold">
                {prefs.name} • Lv.{lifetimeLevel.level}
              </span>
              <span className="text-[10px] text-muted-foreground">
                {lifetimeLevel.progressPercent}%
              </span>
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="flex size-5 items-center justify-center rounded text-muted-foreground transition hover:bg-accent hover:text-accent-foreground"
                title="Open Analytics & X-Ray"
                aria-label="Open Mini Orca Analytics and Context X-Ray"
              >
                <Maximize2 className="size-3" />
              </button>
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="flex size-5 items-center justify-center rounded text-muted-foreground transition hover:bg-accent hover:text-accent-foreground"
                title="Expand Mini Aquarium"
                aria-label="Expand Mini Aquarium"
              >
                <ChevronUp className="size-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div
            data-agitation={agitationLevel}
            className={cn(
              'overflow-hidden rounded-[4px] border transition-colors duration-500',
              AQUARIUM_BACKDROP_BY_LEVEL[agitationLevel]
            )}
          >
            <div
              ref={stageRef}
              onClick={handleStageClick}
              title={
                activeWorkingCount > 0
                  ? `${activeWorkingCount} active chat${activeWorkingCount === 1 ? '' : 's'} • Click to pet (+3 XP)`
                  : 'Click to pet (+3 XP)'
              }
              className="relative h-[74px] cursor-pointer select-none overflow-hidden"
            >
              <AquariumWaterEffects agitationLevel={agitationLevel} />

              <div className="pointer-events-none absolute inset-x-1.5 top-1 z-10 flex items-center justify-between gap-1">
                <span className="truncate rounded-full border border-slate-400/20 bg-slate-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-sky-100 backdrop-blur-xs">
                  {prefs.name} • Lv.{lifetimeLevel.level}
                </span>
                <div className="pointer-events-auto flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={handleFeedClick}
                    className="flex size-5 items-center justify-center rounded border border-slate-400/20 bg-slate-950/65 text-[10px] text-slate-100 transition hover:bg-sky-500/30"
                    title="Feed fish (+8 XP)"
                    aria-label="Feed fish"
                  >
                    🐟
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setModalOpen(true)
                    }}
                    className="flex size-5 items-center justify-center rounded border border-slate-400/20 bg-slate-950/65 text-slate-200 transition hover:bg-sky-500/30"
                    title="Expand Analytics & X-Ray"
                    aria-label="Expand Analytics and Context X-Ray"
                  >
                    <Maximize2 className="size-2.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setCollapsed(true)
                    }}
                    className="flex size-5 items-center justify-center rounded border border-slate-400/20 bg-slate-950/65 text-slate-200 transition hover:bg-sky-500/30"
                    title="Collapse aquarium"
                    aria-label="Collapse aquarium"
                  >
                    <ChevronDown className="size-3" />
                  </button>
                </div>
              </div>

              <div
                className="pointer-events-none absolute top-[57%] z-[3] -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${posX}%` }}
              >
                <div
                  className="transition-transform duration-300"
                  style={{ transform: facingRight ? 'scaleX(-1)' : 'scaleX(1)' }}
                >
                  <div className={cn(petted && 'orca-tama-squish')}>
                    <MiniOrcaSvg
                      mood={mood}
                      accessory={effectiveAccessory}
                      agitationLevel={agitationLevel}
                      petted={petted}
                      width={74}
                      height={62}
                    />
                  </div>
                </div>
              </div>

              {fishes.map((f) => (
                <span
                  key={f.id}
                  className="orca-tama-fish-drop pointer-events-none absolute top-4 z-10 text-xs"
                  style={{ left: `${f.xPct}%` }}
                >
                  🐟
                </span>
              ))}

              {particles.map((p) => (
                <span
                  key={p.id}
                  className="orca-tama-particle pointer-events-none absolute z-10 text-xs"
                  style={{ left: p.x, top: p.y }}
                >
                  {p.icon}
                </span>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="flex w-full items-center justify-between gap-2 border-t border-sky-300/15 bg-slate-950/70 px-2 py-1 text-left text-[10px] text-slate-200 transition hover:bg-slate-900/90"
              title="Click to open AI Analytics & Context X-Ray"
            >
              <span className="shrink-0 text-sky-200/90">
                {formatAquariumStatusLabel(mood, activeWorkingCount, agitationLevel)}
              </span>
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-700/60">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400 transition-all duration-300"
                  style={{ width: `${lifetimeLevel.progressPercent}%` }}
                />
              </div>
              <span className="shrink-0 font-mono text-slate-400">
                {lifetimeLevel.progressPercent}%
              </span>
            </button>
          </div>
        )}
      </div>

      {modalOpen ? (
        <Suspense fallback={null}>
          <LazyOrcaTamagotchiModal
            open={modalOpen}
            onOpenChange={setModalOpen}
            tamagotchi={tamagotchi}
          />
        </Suspense>
      ) : null}
    </>
  )
}
