import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { addAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import type {
  AgentPickerDraft,
  AgentPickerEntry,
  AgentPickerModel
} from '../../shared/agent-launch/picker/agent-launch-picker'

export const CHAT_MODEL_PICKER_TRIGGER_ATTR = 'data-native-chat-model-picker-trigger'

/** Cycles Tab/Shift+Tab between the switcher's Model search, Effort slider, and AI brand rail. */
export function cycleSwitcherZones(
  event: ReactKeyboardEvent<HTMLElement>,
  onClose: () => void,
  onCommitToEffort?: () => void
): boolean {
  const target = event.target instanceof HTMLElement ? event.target : null
  if (!target) {
    return false
  }
  if (
    event.key === 'Enter' &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !event.shiftKey &&
    target.matches('[role="slider"]')
  ) {
    event.preventDefault()
    event.stopPropagation()
    onClose()
    return true
  }
  if (event.key !== 'Tab' || event.ctrlKey || event.metaKey || event.altKey) {
    return false
  }
  const picker = event.currentTarget
  const isVisible = (el: HTMLElement | null): el is HTMLElement =>
    Boolean(el && el.getClientRects().length > 0 && !el.closest('[inert]'))
  const findSearch = () =>
    picker.querySelector<HTMLElement>(
      '[cmdk-input]:not(:disabled), [data-agent-picker-blank-terminal]'
    )
  const findRailTab = () => {
    const tablist = picker.querySelector<HTMLElement>('[role="tablist"]')
    return {
      tablist,
      railTab:
        tablist?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ??
        tablist?.querySelector<HTMLElement>('[role="tab"]') ??
        null
    }
  }
  const findEffort = () =>
    picker.querySelector<HTMLElement>('[role="slider"]:not([aria-disabled="true"])')
  const search = findSearch()
  const { tablist, railTab } = findRailTab()
  const effort = findEffort()

  // Tab forward from Models commits any highlighted non-current model before moving to Effort.
  if (!event.shiftKey && isVisible(search) && search.contains(target)) {
    const highlightedModel = picker.querySelector<HTMLElement>(
      '[cmdk-item][data-selected="true"][data-current="false"]:not([data-disabled="true"])'
    )
    if (highlightedModel) {
      event.preventDefault()
      event.stopPropagation()
      onCommitToEffort?.()
      highlightedModel.click()
      if (isVisible(effort)) {
        effort.focus({ preventScroll: true })
      }
      requestAnimationFrame(() => {
        if (!picker.isConnected) {
          return
        }
        const nextEffort = findEffort()
        if (isVisible(nextEffort)) {
          if (document.activeElement !== nextEffort) {
            nextEffort.focus({ preventScroll: true })
          }
          return
        }
        const nextRailTab = findRailTab().railTab
        if (isVisible(nextRailTab) && document.activeElement !== nextRailTab) {
          nextRailTab.focus({ preventScroll: true })
        }
      })
      return true
    }
  }

  const zones: { kind: 'search' | 'effort' | 'rail'; el: HTMLElement }[] = []
  if (isVisible(search)) {
    zones.push({ kind: 'search', el: search })
  }
  if (isVisible(effort)) {
    zones.push({ kind: 'effort', el: effort })
  }
  if (isVisible(railTab)) {
    zones.push({ kind: 'rail', el: railTab })
  }
  if (zones.length < 2) {
    return false
  }
  let currentIdx = zones.findIndex((zone) =>
    zone.kind === 'rail' ? Boolean(tablist?.contains(target)) : zone.el.contains(target)
  )
  if (currentIdx === -1) {
    currentIdx = 0
  }
  const nextIdx = (currentIdx + (event.shiftKey ? -1 : 1) + zones.length) % zones.length
  event.preventDefault()
  event.stopPropagation()
  zones[nextIdx].el.focus({ preventScroll: true })
  return true
}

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

/** Carries the running effort into a switch, unless the target model is known not to offer it. */
export function preserveSwitchEffort(
  picked: Record<string, string> | undefined,
  entry: AgentPickerEntry | undefined,
  effort: string | undefined
): Record<string, string> | undefined {
  if (!picked?.model || !effort) {
    return picked
  }
  const listed =
    entry && entry.catalog.origin !== 'unknown'
      ? entry.catalog.models.find((item) => item.id === picked.model)
      : undefined
  if (listed && listed.efforts.length > 0 && !listed.efforts.some((c) => c.value === effort)) {
    return picked
  }
  return { ...picked, effort }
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
