import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { useAppStore } from '@/store'
import { keybindingMatchesAction } from '../../shared/keybindings/matching'
import type { KeybindingActionId } from '../../shared/keybindings/types'

/** Whether a key press is the action's chord as set in Settings. */
export function matchesForkKeybinding(actionId: KeybindingActionId, event: KeyboardEvent): boolean {
  return keybindingMatchesAction(
    actionId,
    event,
    getShortcutPlatform(),
    useAppStore.getState().keybindings
  )
}
