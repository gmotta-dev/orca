import { Notification } from 'electron'
import {
  getEffectiveNotificationSoundId,
  type NotificationDispatchRequest,
  type NotificationDispatchResult,
  type NotificationSettings
} from '../../../shared/notifications/notification-settings-types'
import {
  scopeSharedFolderWorkspaceKey,
  shareIdOfSharedHostId
} from '../../../shared/workspace/identity/shared-folder-workspace-id'
import type { buildNotificationOptions } from './notification-options'
import { macosNotificationIdentity } from './macos-notification-center'
import {
  activeNotificationsById,
  logNativeNotificationFailure,
  retainNotificationUntilRelease,
  trackNotificationDisplay
} from './native-notification-lifecycle'
import { recordNotificationDeliveryOutcome } from './notification-permission-probe'
import {
  resolveNotificationWorkspace,
  type NotificationWorkspaceRuntime
} from './notification-owner-routing'
import {
  openNotificationClickRoute,
  resolveNotificationClickRoute
} from './notification-click-route'
import {
  cancelPendingDesktopNotification,
  closeDesktopNotification,
  showDesktopNotification
} from '../../notifications/desktop-notification'
import { isBackgroundLaunch } from '../../window/activation/foreground-activation-policy'
import { mainWindow } from '../../window/app-window-registry'
import { showMiniOrcaDesktopToast } from './mini-orca-toast-window'

export function deliverNativeNotification(
  args: NotificationDispatchRequest,
  notificationOptions: ReturnType<typeof buildNotificationOptions>,
  settings: NotificationSettings,
  runtime?: NotificationWorkspaceRuntime
): NotificationDispatchResult | Promise<NotificationDispatchResult> {
  const sharedNotificationShareId = shareIdOfSharedHostId(
    args.workspaceExecutionHostId ?? args.executionHost
  )
  // Main-raised notifications for a shared agent may carry raw folder:<id>; route clicks to the share row.
  const worktreeId =
    args.worktreeId && sharedNotificationShareId
      ? scopeSharedFolderWorkspaceKey(sharedNotificationShareId, args.worktreeId)
      : args.worktreeId
  const workspaceIdentity = resolveNotificationWorkspace(args, runtime)
  const clickRoute = resolveNotificationClickRoute(
    worktreeId,
    args.paneKey,
    args.surface === 'agent-session'
  )

  if (process.platform === 'win32' && !isBackgroundLaunch()) {
    const toastId =
      args.notificationId ?? `mini-orca-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const needsInput = args.agentState === 'waiting' || args.agentState === 'blocked'
    const shown = showMiniOrcaDesktopToast({
      id: toastId,
      meta: needsInput ? 'Mini Orca • Needs you!' : 'Mini Orca',
      badge: args.worktreeLabel || (needsInput ? 'waiting' : 'done'),
      title: notificationOptions.title,
      body: notificationOptions.body,
      onClick: () => {
        if (clickRoute && workspaceIdentity) {
          openNotificationClickRoute(clickRoute, workspaceIdentity)
        }
      }
    })
    if (shown) {
      const mainWin = mainWindow()
      if (mainWin && !mainWin.isDestroyed() && !mainWin.isFocused()) {
        mainWin.flashFrame(true)
        mainWin.once('focus', () => {
          if (!mainWin.isDestroyed()) {
            mainWin.flashFrame(false)
          }
        })
      }
      recordNotificationDeliveryOutcome('delivered')
      return { delivered: true }
    }
  }

  if (getEffectiveNotificationSoundId(settings) !== 'system') {
    notificationOptions.silent = true
  }
  const notification = new Notification({
    ...notificationOptions,
    ...macosNotificationIdentity(args)
  })
  if (args.notificationId) {
    const previous = activeNotificationsById.get(args.notificationId)
    if (previous) {
      closeDesktopNotification(previous.notification)
      previous.release()
    }
  }

  // Retain the notification and click handler through display lifetime.
  let clickHandler: (() => void) | null = null
  let failedHandler: ((_event: unknown, error?: string) => void) | null = null
  const displayConfirmation = args.requireDisplayConfirmation
    ? trackNotificationDisplay(notification)
    : undefined
  const entryForId: { notification: Notification; release: () => void } | null = args.notificationId
    ? { notification, release: () => {} }
    : null
  const release = retainNotificationUntilRelease(notification, () => {
    cancelPendingDesktopNotification(notification)
    displayConfirmation?.cancel()
    if (clickHandler) {
      notification.removeListener('click', clickHandler)
      clickHandler = null
    }
    if (failedHandler) {
      notification.removeListener('failed', failedHandler)
      failedHandler = null
    }
    if (args.notificationId && activeNotificationsById.get(args.notificationId) === entryForId) {
      activeNotificationsById.delete(args.notificationId)
    }
  })
  if (entryForId && args.notificationId) {
    entryForId.release = release
    activeNotificationsById.set(args.notificationId, entryForId)
  }

  failedHandler = (_event, error) => {
    // Release immediately on macOS delivery/signing failure instead of waiting for retention expiry.
    logNativeNotificationFailure(args.source, error)
    // Feed permission-card fallback evidence.
    recordNotificationDeliveryOutcome('failed')
    release()
  }
  notification.on('failed', failedHandler)

  if (clickRoute && workspaceIdentity) {
    clickHandler = () => {
      release()
      openNotificationClickRoute(clickRoute, workspaceIdentity)
    }
    notification.on('click', clickHandler)
  }

  const submitted = showDesktopNotification(notification, displayConfirmation?.start)

  if (displayConfirmation) {
    return displayConfirmation.result.then((displayed) => {
      if (!displayed) {
        release()
        return { delivered: false, reason: 'not-displayed' }
      }
      recordNotificationDeliveryOutcome('delivered')
      return { delivered: true }
    })
  }

  if (submitted instanceof Promise) {
    // Why: a stalled Linux service never receives the banner, so it is not announced.
    return submitted.then((shown) =>
      shown ? { delivered: true } : { delivered: false, reason: 'not-displayed' }
    )
  }
  return { delivered: true }
}
