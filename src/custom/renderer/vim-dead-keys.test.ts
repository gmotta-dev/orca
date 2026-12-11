import { describe, expect, it } from 'vitest'
import { VimDeadKeyState, type VimDeadKeyEvent } from './vim-dead-keys'

function keyEvent(
  overrides: Partial<VimDeadKeyEvent> & { key: string; code: string }
): VimDeadKeyEvent {
  return {
    shiftKey: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    ...overrides
  }
}

describe('VimDeadKeyState', () => {
  it('resolves US-International dead keys followed by Space', () => {
    const cases: { dead: VimDeadKeyEvent; expected: string }[] = [
      { dead: keyEvent({ key: 'Dead', code: 'Quote', shiftKey: true }), expected: '"' },
      { dead: keyEvent({ key: 'Dead', code: 'Quote', shiftKey: false }), expected: "'" },
      { dead: keyEvent({ key: 'Dead', code: 'Backquote', shiftKey: false }), expected: '`' },
      { dead: keyEvent({ key: 'Dead', code: 'Backquote', shiftKey: true }), expected: '~' },
      { dead: keyEvent({ key: 'Dead', code: 'Digit6', shiftKey: true }), expected: '^' }
    ]

    for (const { dead, expected } of cases) {
      const state = new VimDeadKeyState()
      expect(state.handleKeyDown(dead, true)).toEqual({ type: 'consume' })
      expect(state.handleKeyDown(keyEvent({ key: ' ', code: 'Space' }), true)).toEqual({
        type: 'dispatch',
        chars: [expected]
      })
    }
  })

  it('uses browser-composed key when Space already reports the dead-key character', () => {
    const state = new VimDeadKeyState()
    expect(
      state.handleKeyDown(keyEvent({ key: 'Dead', code: 'Quote', shiftKey: true }), true)
    ).toEqual({
      type: 'consume'
    })
    expect(state.handleKeyDown(keyEvent({ key: '"', code: 'Space' }), true)).toEqual({
      type: 'dispatch',
      chars: ['"']
    })
  })

  it('dispatches composed accented characters (e.g. f + dead acute + a -> á)', () => {
    const state = new VimDeadKeyState()
    expect(state.handleKeyDown(keyEvent({ key: 'Dead', code: 'Quote' }), true)).toEqual({
      type: 'consume'
    })
    expect(state.handleKeyDown(keyEvent({ key: 'á', code: 'KeyA' }), true)).toEqual({
      type: 'dispatch',
      chars: ['á']
    })
  })

  it('dispatches dead char followed by non-combining ASCII key (e.g. "+y or ct"f)', () => {
    const state = new VimDeadKeyState()
    expect(
      state.handleKeyDown(keyEvent({ key: 'Dead', code: 'Quote', shiftKey: true }), true)
    ).toEqual({
      type: 'consume'
    })
    expect(
      state.handleKeyDown(keyEvent({ key: 'Shift', code: 'ShiftLeft', shiftKey: true }), true)
    ).toEqual({
      type: 'passthrough'
    })
    expect(
      state.handleKeyDown(keyEvent({ key: '+', code: 'Equal', shiftKey: true }), true)
    ).toEqual({
      type: 'dispatch',
      chars: ['"', '+']
    })
  })

  it('passes through in insert mode and resets pending state on Escape or mode change', () => {
    const state = new VimDeadKeyState()
    expect(
      state.handleKeyDown(keyEvent({ key: 'Dead', code: 'Quote', shiftKey: true }), false)
    ).toEqual({
      type: 'passthrough'
    })

    expect(
      state.handleKeyDown(keyEvent({ key: 'Dead', code: 'Quote', shiftKey: true }), true)
    ).toEqual({
      type: 'consume'
    })
    expect(state.handleKeyDown(keyEvent({ key: 'Escape', code: 'Escape' }), true)).toEqual({
      type: 'passthrough'
    })
    expect(state.handleKeyDown(keyEvent({ key: ' ', code: 'Space' }), true)).toEqual({
      type: 'passthrough'
    })
  })
})
