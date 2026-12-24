import { app, BrowserWindow, screen } from 'electron'
import { isBackgroundLaunch } from '../../window/activation/foreground-activation-policy'
import { activeNotificationsById } from './native-notification-lifecycle'
import { MINI_ORCA_TOAST_HTML } from './mini-orca-toast-html'

export type MiniOrcaToastVariant = 'splash' | 'nudge' | 'surf'

export type MiniOrcaToastPayload = {
  id: string
  meta: string
  badge?: string
  title: string
  body?: string
  variant?: MiniOrcaToastVariant
  durationMs?: number
  onClick?: () => void
}

const TOAST_WINDOW_WIDTH = 356
const TOAST_WINDOW_HEIGHT = 196
const TOAST_MARGIN_RIGHT = 12
const TOAST_MARGIN_BOTTOM = 10
const VARIANTS: readonly MiniOrcaToastVariant[] = ['splash', 'nudge', 'surf']

let toastWindow: BrowserWindow | null = null
let toastWindowReady = false
let lastVariantIndex = -1
let cleanupHookRegistered = false
const pendingQueue: Omit<MiniOrcaToastPayload, 'onClick'>[] = []
const clickHandlersById = new Map<string, () => void>()

export function isMiniOrcaToastWindow(win: BrowserWindow | null | undefined): boolean {
  return Boolean(win && toastWindow && win === toastWindow)
}

function pickRandomVariant(preferred?: MiniOrcaToastVariant): MiniOrcaToastVariant {
  if (preferred) {
    lastVariantIndex = VARIANTS.indexOf(preferred)
    return preferred
  }
  let idx = Math.floor(Math.random() * VARIANTS.length)
  if (idx === lastVariantIndex) {
    idx = (idx + 1) % VARIANTS.length
  }
  lastVariantIndex = idx
  return VARIANTS[idx] ?? 'splash'
}

function positionToastWindow(win: BrowserWindow): void {
  const { workArea } = screen.getPrimaryDisplay()
  const x = Math.round(workArea.x + workArea.width - TOAST_WINDOW_WIDTH - TOAST_MARGIN_RIGHT)
  const y = Math.round(workArea.y + workArea.height - TOAST_WINDOW_HEIGHT - TOAST_MARGIN_BOTTOM)
  win.setBounds({ x, y, width: TOAST_WINDOW_WIDTH, height: TOAST_WINDOW_HEIGHT }, false)
}

function pushToRenderer(win: BrowserWindow, payload: Omit<MiniOrcaToastPayload, 'onClick'>): void {
  if (win.isDestroyed()) {
    return
  }
  positionToastWindow(win)
  if (!win.isVisible()) {
    win.showInactive()
  }
  const serialized = JSON.stringify(payload)
  void win.webContents
    .executeJavaScript(`window.__miniOrcaPush?.(${serialized})`, true)
    .catch(() => {
      // Ignore transient reload/destruction races.
    })
}

function ensureToastWindow(): BrowserWindow | null {
  if (toastWindow && !toastWindow.isDestroyed()) {
    return toastWindow
  }
  toastWindowReady = false

  const win = new BrowserWindow({
    width: TOAST_WINDOW_WIDTH,
    height: TOAST_WINDOW_HEIGHT,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: false,
    hasShadow: false,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: true
    }
  })

  win.setAlwaysOnTop(true, 'pop-up-menu')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  positionToastWindow(win)

  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('orca-toast://')) {
      event.preventDefault()
      return
    }
    event.preventDefault()
    const path = url.slice('orca-toast://'.length)
    if (path === 'empty') {
      clickHandlersById.clear()
      if (!win.isDestroyed() && win.isVisible()) {
        win.hide()
      }
      return
    }
    if (path.startsWith('click/')) {
      const id = decodeURIComponent(path.slice('click/'.length))
      const handler = clickHandlersById.get(id)
      clickHandlersById.delete(id)
      handler?.()
      return
    }
    if (path.startsWith('close/')) {
      const id = decodeURIComponent(path.slice('close/'.length))
      clickHandlersById.delete(id)
    }
  })

  win.webContents.once('did-finish-load', () => {
    toastWindowReady = true
    if (win.isDestroyed()) {
      return
    }
    while (pendingQueue.length > 0) {
      const next = pendingQueue.shift()
      if (next) {
        pushToRenderer(win, next)
      }
    }
  })

  win.on('closed', () => {
    toastWindow = null
    toastWindowReady = false
    pendingQueue.length = 0
    clickHandlersById.clear()
  })

  if (!cleanupHookRegistered) {
    cleanupHookRegistered = true
    app.once('before-quit', () => {
      if (toastWindow && !toastWindow.isDestroyed()) {
        toastWindow.destroy()
      }
      toastWindow = null
    })
  }

  toastWindow = win
  void win
    .loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(MINI_ORCA_TOAST_HTML)}`)
    .catch(() => {
      if (!win.isDestroyed()) {
        win.destroy()
      }
    })
  return win
}

export function showMiniOrcaDesktopToast(payload: MiniOrcaToastPayload): boolean {
  if (process.platform !== 'win32' || isBackgroundLaunch()) {
    return false
  }
  const win = ensureToastWindow()
  if (!win) {
    return false
  }

  const { onClick, ...rest } = payload
  const resolved: Omit<MiniOrcaToastPayload, 'onClick'> = {
    ...rest,
    variant: pickRandomVariant(payload.variant)
  }

  if (onClick) {
    clickHandlersById.set(resolved.id, onClick)
  } else {
    clickHandlersById.delete(resolved.id)
  }

  if (!toastWindowReady) {
    if (pendingQueue.length >= 2) {
      pendingQueue.shift()
    }
    pendingQueue.push(resolved)
    return true
  }

  pushToRenderer(win, resolved)
  return true
}

/** Drops the fork's toast for an announcement and hands back the native one, if any. */
export function takeNativeNotification(id: string) {
  dismissMiniOrcaDesktopToast(id)
  return activeNotificationsById.get(id)
}

export function dismissMiniOrcaDesktopToast(id: string): void {
  clickHandlersById.delete(id)
  if (!toastWindow || toastWindow.isDestroyed() || !toastWindowReady) {
    return
  }
  void toastWindow.webContents
    .executeJavaScript(`window.__miniOrcaDismiss?.(${JSON.stringify(id)})`, true)
    .catch(() => {
      // Ignore dismissal errors when toast window is closing.
    })
}
