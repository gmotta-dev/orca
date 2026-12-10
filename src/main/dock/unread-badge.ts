import { app } from 'electron'
import { getTrustedUIRendererWindow } from '../ipc/ui'
import { getWindowsTaskbarBadgeImage } from './windows-taskbar-badge'

let unreadCount = 0
let lastAppliedWinLabel = ''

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
    const win = getTrustedUIRendererWindow()
    if (!win || win.isDestroyed()) {
      return
    }
    lastAppliedWinLabel = label
    const icon = getWindowsTaskbarBadgeImage(unreadCount)
    win.setOverlayIcon(
      icon,
      unreadCount > 0 ? `${unreadCount} unread chat${unreadCount === 1 ? '' : 's'}` : ''
    )
  }
}

export function setUnreadDockBadgeCount(count: number): void {
  if (process.platform !== 'darwin' && process.platform !== 'win32') {
    return
  }

  unreadCount = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0

  applyDockBadge()
}
