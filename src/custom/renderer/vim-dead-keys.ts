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

function isPlainAsciiChar(key: string): boolean {
  return key.length === 1 && key.charCodeAt(0) >= 0x21 && key.charCodeAt(0) <= 0x7e
}

export class VimDeadKeyState {
  private pending: DeadKeyInfo | null = null

  reset(): void {
    this.pending = null
  }

  handleKeyDown(event: VimDeadKeyEvent, isNormalOrVisualMode: boolean): DeadKeyAction {
    if (!isNormalOrVisualMode) {
      this.pending = null
      return { type: 'passthrough' }
    }

    if (MODIFIER_KEYS.has(event.key)) {
      return { type: 'passthrough' }
    }

    if (event.ctrlKey || event.altKey || event.metaKey) {
      this.pending = null
      return { type: 'passthrough' }
    }

    if (event.key === 'Dead') {
      if (this.pending === null) {
        this.pending = { code: event.code, shiftKey: event.shiftKey }
        return { type: 'consume' }
      }
      const resolved = resolveDeadKeyChar(this.pending)
      this.pending = null
      return resolved ? { type: 'dispatch', chars: [resolved] } : { type: 'consume' }
    }

    if (this.pending === null) {
      return { type: 'passthrough' }
    }

    const pending = this.pending
    this.pending = null

    if (event.code === 'Space') {
      if (event.key.length === 1 && event.key !== ' ') {
        return { type: 'dispatch', chars: [event.key] }
      }
      const resolved = resolveDeadKeyChar(pending)
      return resolved ? { type: 'dispatch', chars: [resolved] } : { type: 'passthrough' }
    }

    if (event.key.length !== 1) {
      return { type: 'passthrough' }
    }

    if (!isPlainAsciiChar(event.key)) {
      return { type: 'dispatch', chars: [event.key] }
    }

    const resolved = resolveDeadKeyChar(pending)
    if (resolved && event.key !== resolved) {
      return { type: 'dispatch', chars: [resolved, event.key] }
    }

    return { type: 'dispatch', chars: [event.key] }
  }
}
