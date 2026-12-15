import { addAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import type {
  AgentPickerDraft,
  AgentPickerModel
} from '../../shared/agent-launch/picker/agent-launch-picker'

export const CHAT_MODEL_PICKER_TRIGGER_ATTR = 'data-native-chat-model-picker-trigger'

/** Keeps the active effort on a switcher model change when the target model supports it. */
export function preserveSwitcherEffortDraft(
  current: AgentPickerDraft | undefined,
  next: AgentPickerDraft,
  models: readonly AgentPickerModel[]
): AgentPickerDraft {
  const prevEffort = current?.choices.options?.effort
  if (
    !prevEffort ||
    next.choices.model === current?.choices.model ||
    next.choices.options?.effort !== undefined
  ) {
    return next
  }
  const nextModel = models.find((candidate) => candidate.id === next.choices.model)
  if (
    nextModel &&
    nextModel.efforts.length > 0 &&
    !nextModel.efforts.some((choice) => choice.value === prevEffort)
  ) {
    return next
  }
  return {
    ...next,
    choices: { ...next.choices, options: { ...next.choices.options, effort: prevEffort } }
  }
}

let shortcutInstalled = false

function isVisibleTrigger(el: HTMLButtonElement): boolean {
  if (el.disabled || el.getAttribute('aria-disabled') === 'true') {
    return false
  }
  if (el.closest('[inert]') || el.closest('[aria-hidden="true"]')) {
    return false
  }
  const rect = el.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

function findActiveModelPickerTrigger(): HTMLButtonElement | null {
  const active = document.activeElement
  if (active instanceof Element) {
    // Prefer the model picker inside the currently focused pane/tab group.
    const pane = active.closest('[data-tab-group-id], [data-native-chat-pane], [data-pane-id]')
    if (pane) {
      const scoped = pane.querySelector<HTMLButtonElement>(
        `button[${CHAT_MODEL_PICKER_TRIGGER_ATTR}="true"]`
      )
      if (scoped && isVisibleTrigger(scoped)) {
        return scoped
      }
    }
  }
  const all = [
    ...document.querySelectorAll<HTMLButtonElement>(
      `button[${CHAT_MODEL_PICKER_TRIGGER_ATTR}="true"]`
    )
  ]
  return all.find(isVisibleTrigger) ?? null
}

/** Installs Shift+Alt+M to open/toggle the active native chat's model & effort picker. */
export function ensureChatModelPickerShortcutInstalled(): void {
  if (shortcutInstalled) {
    return
  }
  shortcutInstalled = true

  addAppKeyListener(
    'keydown',
    (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        !event.shiftKey ||
        !event.altKey ||
        event.ctrlKey ||
        event.metaKey
      ) {
        return
      }
      if (event.code !== 'KeyM' && event.key.toLowerCase() !== 'm') {
        return
      }
      const target = event.target instanceof Element ? event.target : document.activeElement
      if (
        target instanceof Element &&
        (target.closest('[data-keybinding-recorder]') ||
          target.closest('[role="dialog"]') ||
          target.closest('.xterm') ||
          target.closest('webview'))
      ) {
        return
      }
      const trigger = findActiveModelPickerTrigger()
      if (!trigger) {
        return
      }
      event.preventDefault()
      event.stopImmediatePropagation()
      trigger.click()
    },
    { first: true }
  )
}
