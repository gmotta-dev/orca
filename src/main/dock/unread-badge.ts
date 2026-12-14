import { app } from 'electron'
import { mainWindow } from '../window/app-window-registry'
import { createDefaultLinuxLauncherBadge, type LinuxLauncherBadge } from './linux-launcher-badge'
import { getWindowsTaskbarBadgeImage } from './windows-taskbar-badge'

let unreadCount = 0
let lastAppliedWinLabel = ''
let linuxLauncherBadge: LinuxLauncherBadge | null = null

function supportsDockBadge(): boolean {
  return (
    process.platform === 'darwin' || process.platform === 'linux' || process.platform === 'win32'
  )
}

function applyDockBadge(): void {
  if (process.platform === 'darwin') {
    const label = unreadCount === 0 ? '' : unreadCount > 99 ? '99+' : String(unreadCount)
    app.dock?.setBadge(label)
    return
  }
  if (process.platform === 'win32') {
    const label = unreadCount === 0 ? '' : unreadCount > 9 ? '9+' : String(unreadCount)
    if (label === lastAppliedWinLabel) {
      return
    }
    const win = mainWindow()
    if (!win || win.isDestroyed()) {
      return
    }
    lastAppliedWinLabel = label
    const icon = getWindowsTaskbarBadgeImage(unreadCount)
    win.setOverlayIcon(
      icon,
      unreadCount > 0 ? `${unreadCount} unread chat${unreadCount === 1 ? '' : 's'}` : ''
    )
    return
  }
  if (process.platform === 'linux') {
    linuxLauncherBadge ??= createDefaultLinuxLauncherBadge()
    linuxLauncherBadge.setCount(unreadCount)
  }
}

export function setUnreadDockBadgeCount(count: number): void {
  if (!supportsDockBadge()) {
    return
  }

  unreadCount = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0

  applyDockBadge()
}

/** Quit path: lets the Linux helper hide the badge and exit instead of being orphaned. */
export function disposeUnreadDockBadge(): void {
  linuxLauncherBadge?.dispose()
  linuxLauncherBadge = null
}
