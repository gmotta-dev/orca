import type { CSSProperties } from 'react'
import { cn } from '@/lib/class-names'
import type { AquariumAgitationLevel } from './orca-tamagotchi-live-mood'
import type { MiniOrcaMood } from './MiniOrcaSvg'

type BubbleSpec = {
  leftPct: number
  bottomPx: number
  sizePx: number
  durationSec: number
  delaySec: number
  dxPx: number
  minLevel: AquariumAgitationLevel
}

type CurrentSpec = {
  topPct: number
  widthPct: number
  durationSec: number
  delaySec: number
  opacity: number
  minLevel: AquariumAgitationLevel
}

const AQUARIUM_BUBBLES: readonly BubbleSpec[] = [
  { leftPct: 16, bottomPx: 6, sizePx: 6, durationSec: 4.6, delaySec: 0, dxPx: 0, minLevel: 0 },
  { leftPct: 76, bottomPx: 4, sizePx: 6, durationSec: 5.3, delaySec: 1.4, dxPx: 0, minLevel: 0 },
  { leftPct: 42, bottomPx: 4, sizePx: 5, durationSec: 3.4, delaySec: 0.6, dxPx: 10, minLevel: 1 },
  { leftPct: 62, bottomPx: 6, sizePx: 4, durationSec: 3.8, delaySec: 2.1, dxPx: 12, minLevel: 1 },
  { leftPct: 26, bottomPx: 3, sizePx: 7, durationSec: 2.5, delaySec: 0.3, dxPx: 22, minLevel: 2 },
  { leftPct: 86, bottomPx: 5, sizePx: 5, durationSec: 2.7, delaySec: 1.2, dxPx: 20, minLevel: 2 },
  { leftPct: 10, bottomPx: 4, sizePx: 5, durationSec: 1.9, delaySec: 0.2, dxPx: 30, minLevel: 3 },
  { leftPct: 52, bottomPx: 3, sizePx: 8, durationSec: 2.1, delaySec: 0.9, dxPx: 34, minLevel: 3 },
  { leftPct: 70, bottomPx: 6, sizePx: 4, durationSec: 1.8, delaySec: 1.5, dxPx: 28, minLevel: 3 },
  { leftPct: 33, bottomPx: 2, sizePx: 6, durationSec: 1.35, delaySec: 0.1, dxPx: 42, minLevel: 4 },
  { leftPct: 58, bottomPx: 4, sizePx: 7, durationSec: 1.45, delaySec: 0.65, dxPx: 46, minLevel: 4 },
  { leftPct: 82, bottomPx: 2, sizePx: 5, durationSec: 1.25, delaySec: 1.05, dxPx: 40, minLevel: 4 }
]

const AQUARIUM_CURRENTS: readonly CurrentSpec[] = [
  { topPct: 34, widthPct: 36, durationSec: 2.4, delaySec: 0, opacity: 0.3, minLevel: 2 },
  { topPct: 62, widthPct: 44, durationSec: 2.8, delaySec: 1.1, opacity: 0.28, minLevel: 2 },
  { topPct: 80, widthPct: 30, durationSec: 2.2, delaySec: 0.5, opacity: 0.26, minLevel: 2 },
  { topPct: 24, widthPct: 48, durationSec: 1.65, delaySec: 0.3, opacity: 0.42, minLevel: 3 },
  { topPct: 50, widthPct: 42, durationSec: 1.5, delaySec: 0.85, opacity: 0.45, minLevel: 3 },
  { topPct: 42, widthPct: 56, durationSec: 1.05, delaySec: 0.2, opacity: 0.6, minLevel: 4 }
]

export const AQUARIUM_BACKDROP_BY_LEVEL: Record<AquariumAgitationLevel, string> = {
  0: 'border-sky-300/20 bg-[radial-gradient(ellipse_80%_60%_at_50%_10%,rgba(56,189,248,0.22),transparent_72%),linear-gradient(180deg,#0d2440_0%,#091628_75%,#07101d_100%)]',
  1: 'border-sky-300/25 bg-[radial-gradient(ellipse_85%_62%_at_50%_10%,rgba(56,189,248,0.28),transparent_72%),linear-gradient(180deg,#0f2a4a_0%,#0a192e_75%,#071120_100%)]',
  2: 'border-cyan-300/35 bg-[radial-gradient(ellipse_90%_65%_at_50%_8%,rgba(34,211,238,0.32),transparent_72%),linear-gradient(180deg,#0f3254_0%,#0a1e36_75%,#071324_100%)]',
  3: 'border-cyan-300/45 bg-[radial-gradient(ellipse_95%_70%_at_50%_6%,rgba(34,211,238,0.40),transparent_72%),linear-gradient(180deg,#113b60_0%,#0b2340_75%,#08162b_100%)]',
  4: 'border-cyan-200/60 bg-[radial-gradient(ellipse_100%_75%_at_50%_5%,rgba(56,189,248,0.52),transparent_70%),linear-gradient(180deg,#134670_0%,#0d284b_72%,#081833_100%)]'
}

export const SWIM_SPEED_BY_AGITATION: Record<AquariumAgitationLevel, number> = {
  0: 1.45,
  1: 1.45,
  2: 1.9,
  3: 2.45,
  4: 3.1
}

const MOOD_STATUS_LABEL: Record<MiniOrcaMood, string> = {
  idle: 'Chilling',
  working: 'Coding ⚡',
  waiting: 'Needs you!',
  happy: 'Nice! +XP 🎉',
  sleep: 'Napping 💤'
}

export function formatAquariumStatusLabel(
  mood: MiniOrcaMood,
  activeWorkingCount: number,
  agitationLevel: AquariumAgitationLevel
): string {
  if (mood === 'working' && activeWorkingCount >= 2) {
    if (agitationLevel >= 4) {
      return `Turbo ×${activeWorkingCount} 🌀`
    }
    if (agitationLevel === 3) {
      return `Choppy ×${activeWorkingCount} 🌊`
    }
    return `Current ×${activeWorkingCount} 🌊`
  }
  return MOOD_STATUS_LABEL[mood]
}

export function AquariumWaterEffects({
  agitationLevel
}: {
  agitationLevel: AquariumAgitationLevel
}): React.JSX.Element {
  return (
    <>
      {agitationLevel >= 4 ? (
        <div className="orca-tama-vortex-glow pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_60%,rgba(56,189,248,0.22),transparent_62%)]" />
      ) : null}

      {agitationLevel >= 2 ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-4 overflow-hidden opacity-60">
          <svg
            className="orca-tama-wave-strip h-full w-[200%]"
            style={{
              animationDuration:
                agitationLevel >= 4 ? '1.35s' : agitationLevel === 3 ? '2.1s' : '3.4s'
            }}
            viewBox="0 0 240 16"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d={
                agitationLevel >= 3
                  ? 'M0 7 Q15 1 30 7 T60 7 T90 7 T120 7 T150 7 T180 7 T210 7 T240 7 L240 0 L0 0 Z'
                  : 'M0 6 Q20 2 40 6 T80 6 T120 6 T160 6 T200 6 T240 6 L240 0 L0 0 Z'
              }
              fill={agitationLevel >= 4 ? 'rgba(186,230,253,0.28)' : 'rgba(125,211,252,0.20)'}
            />
          </svg>
        </div>
      ) : null}

      {AQUARIUM_CURRENTS.filter((c) => agitationLevel >= c.minLevel).map((c, idx) => {
        const speedScale = agitationLevel >= 4 ? 0.65 : agitationLevel === 3 ? 0.8 : 1
        return (
          <div
            key={`current-${idx}`}
            className="orca-tama-current-line pointer-events-none absolute left-0 h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-cyan-200 to-transparent"
            style={
              {
                top: `${c.topPct}%`,
                width: `${c.widthPct}%`,
                animationDuration: `${(c.durationSec * speedScale).toFixed(2)}s`,
                animationDelay: `${c.delaySec}s`,
                '--orca-current-opacity': c.opacity
              } as CSSProperties
            }
          />
        )
      })}

      {AQUARIUM_BUBBLES.filter((b) => agitationLevel >= b.minLevel).map((b, idx) => {
        const speedScale =
          agitationLevel >= 4 ? 0.58 : agitationLevel === 3 ? 0.72 : agitationLevel === 2 ? 0.85 : 1
        const useDrift = agitationLevel >= 2 && b.dxPx > 0
        return (
          <div
            key={`bubble-${idx}`}
            className={cn(
              'pointer-events-none absolute rounded-full border',
              agitationLevel >= 3 ? 'border-cyan-100/55 bg-sky-200/15' : 'border-sky-200/35',
              useDrift ? 'orca-tama-bubble-drift' : 'orca-tama-bubble-bg'
            )}
            style={
              {
                left: `${b.leftPct}%`,
                bottom: `${b.bottomPx}px`,
                width: `${b.sizePx}px`,
                height: `${b.sizePx}px`,
                animationDuration: `${(b.durationSec * speedScale).toFixed(2)}s`,
                animationDelay: `${b.delaySec}s`,
                '--orca-bubble-dx': `${b.dxPx}px`
              } as CSSProperties
            }
          />
        )
      })}
    </>
  )
}
