export type DeadKeyInfo = {
  code: string
  shiftKey: boolean
}

export type VimDeadKeyEvent = {
  key: string
  code: string
  shiftKey: boolean
  ctrlKey: boolean
  altKey: boolean
  metaKey: boolean
}

export type DeadKeyAction =
  | { type: 'passthrough' }
  | { type: 'consume' }
  | { type: 'dispatch'; chars: string[] }

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock'])

const US_INTL_DEAD_KEYS: Record<string, { normal?: string; shift?: string }> = {
  Quote: { normal: "'", shift: '"' },
  Backquote: { normal: '`', shift: '~' },
  Digit6: { shift: '^' }
}

export function resolveDeadKeyChar(deadKey: DeadKeyInfo): string | null {
  const entry = US_INTL_DEAD_KEYS[deadKey.code]
  if (!entry) {
    return null
  }
  return (deadKey.shiftKey ? entry.shift : entry.normal) ?? null
}

/** Strips the combining accent Windows/US-Intl attaches to the keystroke after a dead key. */
function uncomposeDeadTail(key: string): string {
  const decomposed = key.normalize('NFD')
  const base = decomposed.charAt(0)
  return base.length === 1 && base.charCodeAt(0) >= 0x20 && base.charCodeAt(0) <= 0x7e ? base : key
}

export class VimDeadKeyState {
  /** Tracks the OS dead-key buffer armed by an immediately-dispatched Normal-mode dead key. */
  private pendingTailChar: string | null
  /** A tail inherited from the previous tab's editor: Space there starts a new leader sequence. */
  private keepsSpace: boolean

  constructor(inheritedTailChar: string | null = null) {
    this.pendingTailChar = inheritedTailChar
    this.keepsSpace = inheritedTailChar !== null
  }

  reset(): void {
    this.pendingTailChar = null
  }

  takePendingTail(): string | null {
    const tailChar = this.pendingTailChar
    this.pendingTailChar = null
    return tailChar
  }

  handleKeyDown(event: VimDeadKeyEvent, isNormalOrVisualMode: boolean): DeadKeyAction {
    if (MODIFIER_KEYS.has(event.key)) {
      return { type: 'passthrough' }
    }

    if (event.ctrlKey || event.altKey || event.metaKey) {
      this.pendingTailChar = null
      return { type: 'passthrough' }
    }

    if (event.key === 'Dead') {
      if (!isNormalOrVisualMode) {
        this.pendingTailChar = null
        return { type: 'passthrough' }
      }
      const resolved = resolveDeadKeyChar({ code: event.code, shiftKey: event.shiftKey })
      if (!resolved) {
        this.pendingTailChar = null
        return { type: 'consume' }
      }
      // If the OS dead-key buffer was already armed from a prior dead key, this second press disarms it.
      this.pendingTailChar = this.pendingTailChar === null ? resolved : null
      this.keepsSpace = false
      return { type: 'dispatch', chars: [resolved] }
    }

    if (this.pendingTailChar === null) {
      return { type: 'passthrough' }
    }

    const tailChar = this.pendingTailChar
    const keepsSpace = this.keepsSpace
    this.pendingTailChar = null
    this.keepsSpace = false

    if (keepsSpace && event.code === 'Space') {
      return { type: 'passthrough' }
    }

    // US-Intl muscle memory: pressing Space right after a dead key (e.g. `ct'` + Space) must not double-fire or insert a stray quote.
    if (event.code === 'Space' || event.key === tailChar) {
      return { type: 'consume' }
    }

    if (event.key.length !== 1) {
      return { type: 'passthrough' }
    }

    // Prevent the OS dead-key buffer from injecting the dead char or accent into the next key (e.g. `ct'` then `a` -> `a`, not `á`).
    return { type: 'dispatch', chars: [uncomposeDeadTail(event.key)] }
  }
}
