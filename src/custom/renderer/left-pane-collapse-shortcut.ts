import { addAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { toggleLeftPaneCollapse } from './left-pane-collapse-store'

let shortcutInstalled = false

function shouldYieldShortcutToTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false
  }
  return Boolean(target.closest('[role="dialog"]') || target.closest('[data-keybinding-recorder]'))
}

function isToggleLeftPaneShortcut(event: KeyboardEvent): boolean {
  if (!event.ctrlKey || !event.altKey || event.metaKey || event.shiftKey) {
    return false
  }
  return event.code === 'KeyB' || event.key.toLowerCase() === 'b'
}

export function ensureLeftPaneCollapseShortcutInstalled(): void {
  if (shortcutInstalled) {
    return
  }
  shortcutInstalled = true

  addAppKeyListener(
    'keydown',
    (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat) {
        return
      }
      if (!isToggleLeftPaneShortcut(event)) {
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
    },
    { first: true }
  )
}
