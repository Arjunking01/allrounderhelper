/**
 * Centralized 100% client-side native OS notification service for ALLROUNDER HELPER PWA.
 *
 * Zero external databases, zero VAPID keys, zero backend cost.
 *
 * Key design choices:
 *  - Always delivers through `ServiceWorkerRegistration.showNotification(...)` first so
 *    notifications work natively in the OS notification tray on Android Chrome, desktop
 *    browsers, and installed iOS 16.4+ PWAs (unlike bare `new Notification()`, which throws
 *    `TypeError: Illegal constructor` on Android Chrome).
 *  - Uses a two-stage Service Worker delivery fallback (rich options with actions/vibrate
 *    first, then minimal options if a browser rejects extended fields) so notifications
 *    never silently fail on strict mobile browsers.
 *  - Enriches notifications with app icon, badge, subtle vibration, action buttons, and
 *    deep-link URLs handled by `public/sw-notifications.js`.
 */

import type { RichNotificationAction, RichNotificationOptions } from '@/types/pwa';

export type NotificationPermissionState = NotificationPermission | 'unsupported';

export type NotificationCategory = 'exams' | 'calendar' | 'focus' | 'general';

export interface NotificationPreferences {
  enabled: boolean;
  promptDismissedAt: number | null;
  categories: Record<NotificationCategory, boolean>;
}

export interface AppNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  category?: NotificationCategory;
  image?: string;
  icon?: string;
  badge?: string;
  renotify?: boolean;
  requireInteraction?: boolean;
  silent?: boolean;
  actions?: RichNotificationAction[];
  actionUrls?: Record<string, string>;
  data?: Record<string, unknown>;
}

const PREFS_KEY = 'ar-notification-prefs-v1';
const PROMPT_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const SW_READY_TIMEOUT_MS = 3500;

const DEFAULT_PREFS: NotificationPreferences = {
  enabled: true,
  promptDismissedAt: null,
  categories: {
    exams: true,
    calendar: true,
    focus: true,
    general: true,
  },
};

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermissionState {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export function loadNotificationPrefs(): NotificationPreferences {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_PREFS, categories: { ...DEFAULT_PREFS.categories } };
  }
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS, categories: { ...DEFAULT_PREFS.categories } };
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_PREFS.enabled,
      promptDismissedAt: typeof parsed.promptDismissedAt === 'number' ? parsed.promptDismissedAt : null,
      categories: {
        ...DEFAULT_PREFS.categories,
        ...(parsed.categories && typeof parsed.categories === 'object' ? parsed.categories : {}),
      },
    };
  } catch {
    return { ...DEFAULT_PREFS, categories: { ...DEFAULT_PREFS.categories } };
  }
}

export function saveNotificationPrefs(next: NotificationPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Storage quota or private browsing — non-fatal.
  }
}

export function updateNotificationPrefs(
  updater: (prev: NotificationPreferences) => NotificationPreferences
): NotificationPreferences {
  const updated = updater(loadNotificationPrefs());
  saveNotificationPrefs(updated);
  return updated;
}

export function dismissNotificationPrompt(): void {
  updateNotificationPrefs((prev) => ({
    ...prev,
    promptDismissedAt: Date.now(),
  }));
}

export function shouldShowNotificationPrompt(): boolean {
  if (!isNotificationSupported()) return false;
  if (Notification.permission !== 'default') return false;
  const prefs = loadNotificationPrefs();
  if (prefs.promptDismissedAt !== null && Date.now() - prefs.promptDismissedAt < PROMPT_COOLDOWN_MS) {
    return false;
  }
  return true;
}

async function getActiveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    // Fast path: use an already-active registration immediately if present.
    if (typeof navigator.serviceWorker.getRegistration === 'function') {
      const existing = await navigator.serviceWorker.getRegistration();
      if (existing && typeof existing.showNotification === 'function') {
        return existing;
      }
    }
    const registration = await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), SW_READY_TIMEOUT_MS)),
    ]);
    return registration;
  } catch {
    return null;
  }
}

/**
 * Requests browser/OS notification permission cleanly (100% client-side, zero network calls).
 */
export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      updateNotificationPrefs((prev) => ({ ...prev, enabled: true, promptDismissedAt: null }));
    }
    return result;
  } catch {
    return getNotificationPermission();
  }
}

/**
 * Displays a native OS tray notification via the PWA Service Worker, with a two-stage
 * minimal-options retry for strict mobile browsers and a desktop `new Notification()` fallback.
 */
export async function showAppNotification(payload: AppNotificationPayload): Promise<boolean> {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const prefs = loadNotificationPrefs();
  if (!prefs.enabled) return false;
  const category = payload.category ?? 'general';
  if (prefs.categories[category] === false) return false;

  const tag = payload.tag ?? `ar-${category}-${Date.now()}`;
  const icon = payload.icon ?? '/icons/icon-192.png';
  const badge = payload.badge ?? '/icons/notification-badge-96.png';
  const data = {
    url: payload.url ?? '/',
    actionUrls: payload.actionUrls ?? {},
    ...payload.data,
  };

  const richOptions: RichNotificationOptions = {
    body: payload.body,
    icon,
    badge,
    tag,
    renotify: payload.renotify ?? false,
    requireInteraction: payload.requireInteraction ?? false,
    silent: payload.silent ?? false,
    vibrate: [100, 50, 100],
    timestamp: Date.now(),
    data,
    actions: payload.actions ?? [
      { action: 'open', title: 'Open' },
      { action: 'dismiss', title: 'Dismiss' },
    ],
  };

  if (payload.image) {
    richOptions.image = payload.image;
  }

  const minimalOptions: NotificationOptions = {
    body: payload.body,
    icon,
    badge,
    tag,
    silent: payload.silent ?? false,
    data,
  };

  const registration = await getActiveServiceWorkerRegistration();
  if (registration && typeof registration.showNotification === 'function') {
    try {
      await registration.showNotification(payload.title, richOptions);
      return true;
    } catch {
      // Retry with minimal SW options (e.g., iOS Safari / older WebViews that reject `actions`/`vibrate`).
      try {
        await registration.showNotification(payload.title, minimalOptions);
        return true;
      } catch {
        // Fall through to desktop Notification constructor below.
      }
    }
  }

  try {
    const n = new Notification(payload.title, minimalOptions);
    n.onclick = () => {
      window.focus();
      if (payload.url && payload.url.startsWith('/')) {
        window.location.assign(payload.url);
      }
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

/**
 * Fires an immediate rich test notification so the user can verify native OS tray delivery.
 */
export async function sendTestNotification(): Promise<boolean> {
  return showAppNotification({
    title: 'ALLROUNDER HELPER Notifications Active',
    body: 'Exam alerts, calendar reminders, and focus completions will arrive right here in your notification tray.',
    url: '/settings',
    tag: 'ar-test-notification',
    renotify: true,
    category: 'general',
    actions: [
      { action: 'open', title: 'Open App' },
      { action: 'dismiss', title: 'Dismiss' },
    ],
  });
}

/**
 * Hands off a timer deadline to the active Service Worker so backgrounded tabs/apps
 * can deliver the completion notification natively without any paid push server.
 */
export async function scheduleBackgroundTimerNotification(params: {
  id: string;
  fireAt: number;
  title: string;
  body: string;
  url?: string;
  tag?: string;
  actions?: RichNotificationAction[];
  data?: Record<string, unknown>;
}): Promise<void> {
  if (!isNotificationSupported() || Notification.permission !== 'granted') return;
  const registration = await getActiveServiceWorkerRegistration();
  const target = registration?.active ?? navigator.serviceWorker?.controller;
  target?.postMessage({
    type: 'AR_SCHEDULE_TIMER',
    ...params,
  });
}

export async function cancelBackgroundTimerNotification(id: string): Promise<void> {
  const registration = await getActiveServiceWorkerRegistration();
  const target = registration?.active ?? navigator.serviceWorker?.controller;
  target?.postMessage({
    type: 'AR_CANCEL_TIMER',
    id,
  });
}

/**
 * Fires an interactive WhatsApp-style period attendance notification with app logo
 * and 1-tap `✓ Present` / `✗ Absent` buttons directly inside the notification tray.
 */
export async function sendPeriodAttendanceNotification(params: {
  subjectId: string;
  subjectName: string;
  timeSlot?: string;
}): Promise<boolean> {
  const slotPrefix = params.timeSlot ? `${params.timeSlot} · ` : '';
  return showAppNotification({
    title: `${params.subjectName} — Period Check-in`,
    body: `${slotPrefix}Did you attend this class? Tap Present or Absent right here.`,
    url: '/academic-tools/attendance-calculator',
    tag: `ar-period-${params.subjectId || 'demo'}`,
    renotify: true,
    requireInteraction: true,
    category: 'calendar',
    data: {
      subjectId: params.subjectId,
      subjectName: params.subjectName,
    },
    actions: [
      { action: 'attendance-present', title: '✓ Present' },
      { action: 'attendance-absent', title: '✗ Absent' },
    ],
  });
}
