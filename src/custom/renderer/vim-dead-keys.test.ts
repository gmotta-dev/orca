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
  it('dispatches US-International dead keys immediately in Normal/Visual mode and swallows trailing Space', () => {
    const cases: { dead: VimDeadKeyEvent; expected: string }[] = [
      { dead: keyEvent({ key: 'Dead', code: 'Quote', shiftKey: true }), expected: '"' },
      { dead: keyEvent({ key: 'Dead', code: 'Quote', shiftKey: false }), expected: "'" },
      { dead: keyEvent({ key: 'Dead', code: 'Backquote', shiftKey: false }), expected: '`' },
      { dead: keyEvent({ key: 'Dead', code: 'Backquote', shiftKey: true }), expected: '~' },
      { dead: keyEvent({ key: 'Dead', code: 'Digit6', shiftKey: true }), expected: '^' }
    ]

    for (const { dead, expected } of cases) {
      const state = new VimDeadKeyState()
      expect(state.handleKeyDown(dead, true)).toEqual({
        type: 'dispatch',
        chars: [expected]
      })
      expect(state.handleKeyDown(keyEvent({ key: ' ', code: 'Space' }), true)).toEqual({
        type: 'consume'
      })
      expect(state.handleKeyDown(keyEvent({ key: 'j', code: 'KeyJ' }), true)).toEqual({
        type: 'passthrough'
      })
    }
  })

  it('uncomposes accented tail when typing immediately after ct-quote enters Insert mode', () => {
    const state = new VimDeadKeyState()
    expect(state.handleKeyDown(keyEvent({ key: 'Dead', code: 'Quote' }), true)).toEqual({
      type: 'dispatch',
      chars: ["'"]
    })
    // Now in Insert mode (isNormalOrVisualMode = false): Windows emits 'á' for KeyA due to OS dead-key buffer.
    expect(state.handleKeyDown(keyEvent({ key: 'á', code: 'KeyA' }), false)).toEqual({
      type: 'dispatch',
      chars: ['a']
    })
    // Subsequent keystrokes pass through normally in Insert mode.
    expect(state.handleKeyDown(keyEvent({ key: 'b', code: 'KeyB' }), false)).toEqual({
      type: 'passthrough'
    })
  })

  it('consumes OS-emitted duplicate quote on Space after entering Insert mode', () => {
    const state = new VimDeadKeyState()
    expect(
      state.handleKeyDown(keyEvent({ key: 'Dead', code: 'Quote', shiftKey: true }), true)
    ).toEqual({
      type: 'dispatch',
      chars: ['"']
    })
    expect(state.handleKeyDown(keyEvent({ key: '"', code: 'Space' }), false)).toEqual({
      type: 'consume'
    })
  })

  it('dispatches plain ASCII tail cleanly without OS dead-key bleed (e.g. "+y or ct\'h)', () => {
    const state = new VimDeadKeyState()
    expect(
      state.handleKeyDown(keyEvent({ key: 'Dead', code: 'Quote', shiftKey: true }), true)
    ).toEqual({
      type: 'dispatch',
      chars: ['"']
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
      chars: ['+']
    })
  })

  it('passes through dead keys in Insert mode when no Normal-mode tail is pending', () => {
    const state = new VimDeadKeyState()
    expect(
      state.handleKeyDown(keyEvent({ key: 'Dead', code: 'Quote', shiftKey: true }), false)
    ).toEqual({
      type: 'passthrough'
    })
  })

  it('hands the armed OS buffer to the next editor without losing the leader or leaking accents', () => {
    const previous = new VimDeadKeyState()
    previous.handleKeyDown(keyEvent({ key: 'Dead', code: 'Backquote' }), true)
    const tail = previous.takePendingTail()
    expect(tail).toBe('`')

    const leader = new VimDeadKeyState(tail)
    expect(leader.handleKeyDown(keyEvent({ key: '`', code: 'Space' }), true)).toEqual({
      type: 'passthrough'
    })
    expect(leader.handleKeyDown(keyEvent({ key: 'Dead', code: 'Backquote' }), true)).toEqual({
      type: 'dispatch',
      chars: ['`']
    })

    const insert = new VimDeadKeyState(tail)
    expect(insert.handleKeyDown(keyEvent({ key: 'ì', code: 'KeyI' }), true)).toEqual({
      type: 'dispatch',
      chars: ['i']
    })
  })
})
