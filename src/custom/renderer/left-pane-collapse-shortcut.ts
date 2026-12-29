import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { matchesForkKeybinding } from './fork-keybinding-match'
import { toggleLeftPaneCollapse } from './left-pane-collapse-store'

let shortcutInstalled = false

function shouldYieldShortcutToTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false
  }
  return Boolean(target.closest('[role="dialog"]') || target.closest('[data-keybinding-recorder]'))
}

function handleToggleLeftPaneKeyDown(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.isComposing || event.repeat) {
    return
  }
  if (!matchesForkKeybinding('pane.left.toggle', event)) {
    return
  }
  const target = event.target ?? document.activeElement
  if (shouldYieldShortcutToTarget(target)) {
    return
  }
  if (toggleLeftPaneCollapse()) {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
}

export function ensureLeftPaneCollapseShortcutInstalled(): void {
  if (shortcutInstalled) {
    return
  }
  shortcutInstalled = true
  addAppKeyListener('keydown', handleToggleLeftPaneKeyDown, { first: true })
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    removeAppKeyListener('keydown', handleToggleLeftPaneKeyDown)
    shortcutInstalled = false
  })
}
