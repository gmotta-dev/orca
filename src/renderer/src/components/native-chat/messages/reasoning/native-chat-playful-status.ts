import { useEffect, useState } from 'react'
import type { NativeChatActiveTurnLabel } from '../../../../../../shared/native-chat/transcript/turns/native-chat-turn-status'

export type PlayfulTurnStatusKind = 'thinking' | 'working' | 'waiting'

const INITIAL_DELAY_MS = 2200
const ROTATE_INTERVAL_MS = 4200

// 100% local, zero-token Sims-style status quips shown while a turn is actively thinking/working.
const PLAYFUL_QUIPS: Record<Exclude<PlayfulTurnStatusKind, 'waiting'>, readonly string[]> = {
  thinking: [
    'Reticulating splines…',
    'Consulting the rubber duck…',
    'Negotiating with TypeScript…',
    'Pretending to read SKILL.md…',
    'Overthinking a variable name…',
    'Bribing the typechecker…',
    'Connecting mysterious dots…',
    'Warming up the brain cells…',
    'Calculating weird edge cases…',
    'Reading between the diffs…',
    'Summoning clean abstractions…',
    'Staring intensely at the AST…',
    'Checking if it is a feature or a bug…',
    'Asking the compiler nicely…'
  ],
  working: [
    'Herding async promises…',
    'Untangling spaghetti code…',
    'Feeding the context hamsters…',
    'Polishing semicolons…',
    'Arguing with the linter…',
    'Testing if it works on my machine…',
    'Squeezing extra cache hits…',
    'Juggling hot reloads…',
    'Wrangling curly braces…',
    'Teaching electrons to behave…',
    'Refactoring reality…',
    'Sweeping technical debt under the rug…',
    'Deploying good vibes…',
    'Chasing a stray undefined…'
  ]
}

const WAITING_QUIPS: readonly ((agent: string) => string)[] = [
  (agent) => `Summoning ${agent}…`,
  (agent) => `Poking ${agent} with a stick…`,
  (agent) => `Ringing ${agent}’s doorbell…`,
  (agent) => `Waking ${agent} from a coffee break…`,
  (agent) => `Sending carrier pigeons to ${agent}…`
]

function pickNextIndex(poolLength: number, previousIndex: number): number {
  if (poolLength <= 1) {
    return 0
  }
  const offset = 1 + Math.floor(Math.random() * (poolLength - 1))
  return (
    (previousIndex < 0 ? Math.floor(Math.random() * poolLength) : previousIndex + offset) %
    poolLength
  )
}

function resolvePlayfulKind(resolved: NativeChatActiveTurnLabel): {
  kind: PlayfulTurnStatusKind | null
  agentName: string
} {
  if (resolved.source === 'status') {
    if (resolved.key === 'thinking' || resolved.key === 'working') {
      return { kind: resolved.key, agentName: '' }
    }
    return { kind: null, agentName: '' }
  }
  if (resolved.source === 'waiting' && !resolved.delivering) {
    return { kind: 'waiting', agentName: resolved.agentName }
  }
  return { kind: null, agentName: '' }
}

/**
 * Keeps the native status label on initial render (so fast turns and synchronous snapshots stay
 * crisp), then rotates through local Sims-style quips while the turn continues running.
 */
export function usePlayfulTurnStatusLabel(
  resolved: NativeChatActiveTurnLabel,
  baseLabel: string
): string {
  const { kind, agentName } = resolvePlayfulKind(resolved)
  const [quipState, setQuipState] = useState<{
    kind: PlayfulTurnStatusKind
    index: number
  } | null>(null)

  useEffect(() => {
    if (!kind) {
      return
    }
    const poolLength = kind === 'waiting' ? WAITING_QUIPS.length : PLAYFUL_QUIPS[kind].length
    let intervalId: number | null = null

    const advance = () => {
      if (document.hidden) {
        return
      }
      setQuipState((prev) => ({
        kind,
        index: pickNextIndex(poolLength, prev && prev.kind === kind ? prev.index : -1)
      }))
    }

    const timeoutId = window.setTimeout(() => {
      advance()
      intervalId = window.setInterval(advance, ROTATE_INTERVAL_MS)
    }, INITIAL_DELAY_MS)

    return () => {
      window.clearTimeout(timeoutId)
      if (intervalId !== null) {
        window.clearInterval(intervalId)
      }
    }
  }, [kind])

  if (!kind || !quipState || quipState.kind !== kind) {
    return baseLabel
  }
  if (kind === 'waiting') {
    const formatter = WAITING_QUIPS[quipState.index % WAITING_QUIPS.length]
    return formatter ? formatter(agentName) : baseLabel
  }
  return PLAYFUL_QUIPS[kind][quipState.index % PLAYFUL_QUIPS[kind].length] ?? baseLabel
}
