import type React from 'react'
import { addAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { useAppStore } from '@/store/index'

export const SOURCE_CONTROL_NAV_ROW_ATTR = 'data-source-control-nav-row'
export const SOURCE_CONTROL_PANEL_ATTR = 'data-orca-source-control-panel'

let sourceControlFocusShortcutInstalled = false

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false
  }
  const tag = target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true
  }
  return (target as HTMLElement).isContentEditable
}

function getNavRows(container: ParentNode): HTMLElement[] {
  return [
    ...container.querySelectorAll<HTMLElement>(`[${SOURCE_CONTROL_NAV_ROW_ATTR}="true"]`)
  ].filter((el) => el.getClientRects().length > 0 && !el.closest('[inert]'))
}

function focusRow(row: HTMLElement | undefined): boolean {
  if (!row) {
    return false
  }
  row.scrollIntoView({ block: 'nearest' })
  row.focus({ preventScroll: true })
  return true
}

export function focusSourceControlFileList(root?: HTMLElement | null): boolean {
  const container =
    root ?? document.querySelector<HTMLElement>(`[${SOURCE_CONTROL_PANEL_ATTR}="true"]`)
  if (!container) {
    return false
  }
  const rows = getNavRows(container)
  if (rows.length === 0) {
    return false
  }
  const current = rows.find((row) => row.getAttribute('data-current') === 'true')
  return focusRow(current ?? rows[0])
}

export function handleSourceControlListKeyDown(event: React.KeyboardEvent<HTMLDivElement>): void {
  if (
    event.defaultPrevented ||
    event.nativeEvent.isComposing ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    isEditableTarget(event.target)
  ) {
    return
  }

  const rows = getNavRows(event.currentTarget)
  if (rows.length === 0) {
    return
  }

  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const currentIndex = active ? rows.indexOf(active) : -1

  if (event.key === 'ArrowDown' || (event.key === 'j' && !event.shiftKey && currentIndex !== -1)) {
    event.preventDefault()
    const nextIdx = currentIndex === -1 ? 0 : Math.min(rows.length - 1, currentIndex + 1)
    focusRow(rows[nextIdx])
    return
  }

  if (event.key === 'ArrowUp' || (event.key === 'k' && !event.shiftKey && currentIndex !== -1)) {
    event.preventDefault()
    const prevIdx = currentIndex === -1 ? rows.length - 1 : Math.max(0, currentIndex - 1)
    focusRow(rows[prevIdx])
    return
  }

  if (event.key === 'Home' && currentIndex !== -1) {
    event.preventDefault()
    focusRow(rows[0])
    return
  }

  if (event.key === 'End' && currentIndex !== -1) {
    event.preventDefault()
    focusRow(rows.at(-1))
    return
  }

  if (currentIndex === -1 || !active) {
    return
  }

  if (
    (event.key === 'ArrowLeft' && active.getAttribute('aria-expanded') === 'true') ||
    (event.key === 'ArrowRight' && active.getAttribute('aria-expanded') === 'false')
  ) {
    event.preventDefault()
    active.click()
    return
  }

  if (
    (event.key === 'Enter' || event.key === ' ') &&
    active.tagName !== 'BUTTON' &&
    active.matches(`[${SOURCE_CONTROL_NAV_ROW_ATTR}="true"]`)
  ) {
    event.preventDefault()
    active.click()
  }
}

export function ensureSourceControlFocusShortcutInstalled(): void {
  if (sourceControlFocusShortcutInstalled) {
    return
  }
  sourceControlFocusShortcutInstalled = true

  addAppKeyListener('keydown', (event: KeyboardEvent) => {
    if (
      event.isComposing ||
      !event.shiftKey ||
      event.altKey ||
      !(event.ctrlKey || event.metaKey) ||
      event.key.toLowerCase() !== 'g'
    ) {
      return
    }
    window.requestAnimationFrame(() => {
      const state = useAppStore.getState()
      if (!state.rightSidebarOpen || state.rightSidebarTab !== 'source-control') {
        return
      }
      if (!focusSourceControlFileList()) {
        window.requestAnimationFrame(() => {
          focusSourceControlFileList()
        })
      }
    })
  })
}
