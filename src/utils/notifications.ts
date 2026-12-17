import { LocalNotifications } from '@capacitor/local-notifications';
import { isNativeAndroid } from '../native/platform';
import type { NavTab, RecurringBill, TransactionsSubTab } from '../types/finance';
import { BILL_REMINDER_ID_BASE, computeBillReminderSchedule } from './billReminders';

export interface PushEnableResult {
  enabled: boolean;
  mode: 'native' | 'in_app';
  message: string;
}

const ALERT_CHANNEL = 'alerts';
const REMINDER_CHANNEL = 'bill_reminders';
const SMALL_ICON = 'ic_stat_salarypulse';
const ICON_COLOR = '#10B981';

export function triggerHapticAlert(): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([90, 45, 90]);
    } catch {
      // Ignore vibration restrictions silently
    }
  }
}

/* ------------------------------------------------------------------ */
/* Native Android (Capacitor) notifications                            */
/* ------------------------------------------------------------------ */

let channelsReady = false;

async function ensureNativeChannels(): Promise<void> {
  if (channelsReady) return;
  try {
    await LocalNotifications.createChannel({
      id: ALERT_CHANNEL,
      name: 'Budget & spending alerts',
      description: 'Salary, budget limit, savings and bank transaction alerts',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
    await LocalNotifications.createChannel({
      id: REMINDER_CHANNEL,
      name: 'Bill reminders',
      description: 'Reminders before recurring bills are due',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
    channelsReady = true;
  } catch {
    // createChannel is a no-op below Android 8
  }
}

export async function nativeNotificationsGranted(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await LocalNotifications.checkPermissions();
    return res.display === 'granted';
  } catch {
    return false;
  }
}

function nativeNotificationId(): number {
  // Stay clear of the bill reminder range and inside 32-bit int
  return 100000 + Math.floor(Math.random() * 2_000_000_000);
}

export interface NotificationTarget {
  tab?: NavTab;
  subTab?: TransactionsSubTab;
}

/** Fires when the user taps a system notification posted by the app. */
export async function onNotificationTapped(cb: (target: NotificationTarget) => void): Promise<() => void> {
  if (!isNativeAndroid()) return () => undefined;
  const handle = await LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
    const extra = (event.notification?.extra || {}) as NotificationTarget;
    cb(extra);
  });
  return () => {
    void handle.remove();
  };
}

/* ------------------------------------------------------------------ */
/* Shared API used by App.tsx                                          */
/* ------------------------------------------------------------------ */

/**
 * Shows a real status-bar notification.
 * - Android app: native notification through @capacitor/local-notifications
 * - Browser / PWA: ServiceWorkerRegistration.showNotification(), then window.Notification
 * Returns true if an OS notification was delivered.
 */
export async function deliverDeviceNotification(
  title: string,
  body: string,
  tag = 'salarypulse-alert',
  target?: NotificationTarget
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  if (isNativeAndroid()) {
    if (!(await nativeNotificationsGranted())) return false;
    await ensureNativeChannels();
    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: nativeNotificationId(),
            title,
            body,
            largeBody: body,
            channelId: ALERT_CHANNEL,
            smallIcon: SMALL_ICON,
            iconColor: ICON_COLOR,
            group: 'salarypulse',
            extra: { tag, ...(target || {}) },
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  const canUseNotificationApi =
    'Notification' in window && Notification.permission === 'granted';

  if (canUseNotificationApi && 'serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.ready;
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
        });
        return true;
      }
    } catch {
      // Fall through to standard Notification constructor
    }
  }

  if (canUseNotificationApi) {
    try {
      new Notification(title, {
        body,
        icon: '/pwa-192x192.png',
        tag,
      });
      return true;
    } catch {
      // Some browsers block direct new Notification() without a service worker
    }
  }

  return false;
}

/** Asks for notification permission (Android 13+ shows the system dialog). */
export async function enableSmartDevicePush(): Promise<PushEnableResult> {
  if (typeof window === 'undefined') {
    return { enabled: true, mode: 'in_app', message: 'Smart push alerts enabled.' };
  }

  if (isNativeAndroid()) {
    let display: string = 'denied';
    try {
      const current = await LocalNotifications.checkPermissions();
      display = current.display;
      if (display !== 'granted') {
        const asked = await LocalNotifications.requestPermissions();
        display = asked.display;
      }
    } catch {
      display = 'denied';
    }

    if (display === 'granted') {
      await ensureNativeChannels();
      triggerHapticAlert();
      await deliverDeviceNotification(
        'SalaryPulse alerts are on',
        'You will get alerts for salary, budget limits, bills, savings and bank SMS.',
        'salarypulse-welcome'
      );
      return { enabled: true, mode: 'native', message: 'Phone notifications enabled.' };
    }
    return {
      enabled: false,
      mode: 'in_app',
      message: 'Notifications are blocked. Turn them on in Android Settings → Apps → SalaryPulse → Notifications.',
    };
  }

  if ('Notification' in window) {
    let permission: NotificationPermission = Notification.permission;
    if (permission === 'default') {
      try {
        permission = await Notification.requestPermission();
      } catch {
        permission = 'denied';
      }
    }

    if (permission === 'granted') {
      triggerHapticAlert();
      await deliverDeviceNotification(
        'SalaryPulse Alerts Enabled',
        'You will receive real-time alerts for salary, budgets, bills, savings, and bank SMS.',
        'salarypulse-welcome'
      );
      return { enabled: true, mode: 'native', message: 'Device push notifications enabled.' };
    }

    if (permission === 'denied') {
      triggerHapticAlert();
      return {
        enabled: true,
        mode: 'in_app',
        message:
          'In-app heads-up alerts enabled. Allow notifications in app/browser settings for status-bar push.',
      };
    }
  }

  triggerHapticAlert();
  return { enabled: true, mode: 'in_app', message: 'Smart push alerts enabled on this device.' };
}

/**
 * Re-schedules bill reminders as real OS alarms, so they fire even when the app is closed.
 * Safe to call often: previous bill reminders are cancelled first.
 */
export async function syncBillReminders(bills: RecurringBill[], enabled: boolean): Promise<number> {
  if (!isNativeAndroid()) return 0;
  try {
    const pending = await LocalNotifications.getPending();
    const ours = pending.notifications.filter(
      (n) => n.id >= BILL_REMINDER_ID_BASE && n.id < BILL_REMINDER_ID_BASE + 1000
    );
    if (ours.length > 0) {
      await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
    }
    if (!enabled || !(await nativeNotificationsGranted())) return 0;

    await ensureNativeChannels();
    const schedule = computeBillReminderSchedule(bills, new Date());
    if (schedule.length === 0) return 0;

    await LocalNotifications.schedule({
      notifications: schedule.map((r) => ({
        id: r.id,
        title: r.title,
        body: r.body,
        channelId: REMINDER_CHANNEL,
        smallIcon: SMALL_ICON,
        iconColor: ICON_COLOR,
        schedule: { at: r.at, allowWhileIdle: true },
        extra: { tab: 'transactions', subTab: 'bills', billId: r.billId },
      })),
    });
    return schedule.length;
  } catch {
    return 0;
  }
}
