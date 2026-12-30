/* eslint-disable no-restricted-globals */
/**
 * Service Worker extension for ALLROUNDER HELPER.
 * Loaded by Workbox's generated sw.js via `importScripts('/sw-notifications.js')`.
 *
 * Handles:
 *  - Native OS notifications with app logo (`icon-192.png`) and monochrome status-bar badge
 *    (`notification-badge-96.png`), styled cleanly like WhatsApp notifications.
 *  - Interactive WhatsApp-style Per-Period Attendance actions (`✓ Present` / `✗ Absent`)
 *    directly from the notification shade — updates open app windows silently via
 *    `AR_ATTENDANCE_QUICK_MARK` OR queues offline marks into Cache API when closed, then
 *    shows a crisp confirmation notification.
 *  - Background Focus / Pomodoro / Period timer scheduling (`AR_SCHEDULE_TIMER` / `AR_CANCEL_TIMER`).
 *  - Notification clicks (`notificationclick`) that focus an existing PWA window and
 *    smoothly route via postMessage (avoiding full reload), or open a new window.
 *  - Web Share Target Level 2 (`POST /share-pdf`) for WhatsApp PDF sharing.
 */

const DEFAULT_ICON = '/icons/icon-192.png';
const DEFAULT_BADGE = '/icons/notification-badge-96.png';
const PENDING_ATTENDANCE_CACHE = 'ar-pending-attendance-marks-v1';
const PENDING_ATTENDANCE_KEY = '/_pending_attendance_marks';
const scheduledTimers = new Map();

function sanitizeSameOriginUrl(rawUrl) {
  try {
    const resolved = new URL(rawUrl || '/', self.location.origin);
    if (resolved.origin !== self.location.origin) {
      return self.location.origin + '/';
    }
    return resolved.href;
  } catch {
    return self.location.origin + '/';
  }
}

function buildNotificationOptions(payload) {
  const options = {
    body: typeof payload.body === 'string' ? payload.body : '',
    icon: payload.icon || DEFAULT_ICON,
    badge: payload.badge || DEFAULT_BADGE,
    tag: payload.tag || 'ar-notification',
    renotify: Boolean(payload.renotify),
    requireInteraction: Boolean(payload.requireInteraction),
    silent: Boolean(payload.silent),
    vibrate: Array.isArray(payload.vibrate) ? payload.vibrate : [100, 50, 100],
    timestamp: typeof payload.timestamp === 'number' ? payload.timestamp : Date.now(),
    data: {
      url: sanitizeSameOriginUrl(payload.url || '/'),
      ...(payload.data && typeof payload.data === 'object' ? payload.data : {}),
    },
    actions: Array.isArray(payload.actions) && payload.actions.length > 0
      ? payload.actions.slice(0, 2)
      : [
          { action: 'open', title: 'Open App' },
          { action: 'dismiss', title: 'Dismiss' },
        ],
  };

  if (typeof payload.image === 'string' && payload.image.trim()) {
    options.image = payload.image.trim();
  }
  return options;
}

async function queuePendingAttendanceMark(entry) {
  try {
    const cache = await caches.open(PENDING_ATTENDANCE_CACHE);
    const existingRes = await cache.match(PENDING_ATTENDANCE_KEY);
    const list = existingRes ? await existingRes.json().catch(() => []) : [];
    const next = Array.isArray(list) ? [...list.slice(-39), entry] : [entry];
    await cache.put(
      PENDING_ATTENDANCE_KEY,
      new Response(JSON.stringify(next), {
        headers: { 'Content-Type': 'application/json' },
      })
    );
  } catch {
    // Non-fatal if cache unavailable.
  }
}

self.addEventListener('push', (event) => {
  let payload = {
    title: 'ALLROUNDER HELPER',
    body: 'You have a new study reminder.',
    url: '/',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = { ...payload, ...parsed };
      }
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const title = typeof payload.title === 'string' && payload.title.trim()
    ? payload.title.trim()
    : 'ALLROUNDER HELPER';

  event.waitUntil(self.registration.showNotification(title, buildNotificationOptions(payload)));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'dismiss') {
    return;
  }

  const data = event.notification.data || {};

  // WhatsApp-style inline attendance marking directly from the notification tray!
  if (event.action === 'attendance-present' || event.action === 'attendance-absent') {
    const status = event.action === 'attendance-present' ? 'present' : 'absent';
    const subjectId = typeof data.subjectId === 'string' ? data.subjectId : '';
    const subjectName = typeof data.subjectName === 'string' && data.subjectName.trim()
      ? data.subjectName.trim()
      : 'Class';

    event.waitUntil(
      (async () => {
        const entry = { subjectId, subjectName, status, timestamp: Date.now() };
        const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        let deliveredToClient = false;

        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin)) {
            client.postMessage({
              type: 'AR_ATTENDANCE_QUICK_MARK',
              ...entry,
            });
            deliveredToClient = true;
            break;
          }
        }

        if (!deliveredToClient && subjectId) {
          await queuePendingAttendanceMark(entry);
        }

        const label = status === 'present' ? 'Present' : 'Absent';
        const symbol = status === 'present' ? '✓' : '✗';
        await self.registration.showNotification(`${symbol} ${subjectName} marked ${label}`, {
          body: 'Attendance updated in ALLROUNDER HELPER. Tap to view your percentages.',
          icon: DEFAULT_ICON,
          badge: DEFAULT_BADGE,
          tag: `ar-attendance-confirm-${subjectId || 'demo'}`,
          silent: true,
          data: {
            url: sanitizeSameOriginUrl('/academic-tools/attendance-calculator'),
          },
        }).catch(() => {});
      })()
    );
    return;
  }

  const actionUrls = data.actionUrls || {};
  const rawTarget = (event.action && actionUrls[event.action]) || data.url || '/';
  const targetUrl = sanitizeSameOriginUrl(rawTarget);

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin)) {
            if ('focus' in client) {
              await client.focus();
            }
            const parsed = new URL(targetUrl);
            const routePath = parsed.pathname + parsed.search + parsed.hash;
            client.postMessage({
              type: 'AR_NOTIFICATION_NAVIGATE',
              url: routePath,
            });
            return;
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});

self.addEventListener('message', (event) => {
  if (!event.data || typeof event.data !== 'object') return;

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (event.data.type === 'AR_CANCEL_TIMER') {
    const id = String(event.data.id || 'focus-session');
    const existing = scheduledTimers.get(id);
    if (existing) {
      clearTimeout(existing);
      scheduledTimers.delete(id);
    }
    return;
  }

  if (event.data.type === 'AR_SCHEDULE_TIMER') {
    const id = String(event.data.id || 'focus-session');
    const existing = scheduledTimers.get(id);
    if (existing) {
      clearTimeout(existing);
      scheduledTimers.delete(id);
    }

    const fireAt = Number(event.data.fireAt || 0);
    const delayMs = Math.max(0, fireAt - Date.now());
    if (!Number.isFinite(fireAt) || delayMs > 12 * 60 * 60 * 1000) return;

    const title = typeof event.data.title === 'string' && event.data.title.trim()
      ? event.data.title.trim()
      : 'Focus session complete!';
    const options = buildNotificationOptions({
      body: event.data.body || 'Great work — your focus timer has finished.',
      tag: event.data.tag || `ar-timer-${id}`,
      url: event.data.url || '/productivity/focus-mode',
      actions: Array.isArray(event.data.actions) ? event.data.actions : undefined,
      data: event.data.data && typeof event.data.data === 'object' ? event.data.data : undefined,
      renotify: true,
      requireInteraction: true,
    });

    // Prefer native Notification Triggers API if available in Chrome/Android.
    if (typeof self.TimestampTrigger === 'function' && delayMs > 1000) {
      try {
        self.registration.showNotification(title, {
          ...options,
          showTrigger: new self.TimestampTrigger(fireAt),
        });
        return;
      } catch {
        // Fall back to Service Worker timeout below.
      }
    }

    const timerId = setTimeout(() => {
      scheduledTimers.delete(id);
      self.registration.showNotification(title, options).catch(() => {});
    }, delayMs);
    scheduledTimers.set(id, timerId);
  }
});

const SHARED_PDF_CACHE = 'ar-shared-pdf-v1';
const SHARED_PDF_KEY = '/_shared_pdf';

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'POST' || url.pathname !== '/share-pdf') {
    return;
  }

  event.respondWith(
    (async () => {
      try {
        const formData = await event.request.formData();
        const shared = formData.get('pdf');
        if (shared && typeof shared === 'object' && 'arrayBuffer' in shared) {
          const cache = await caches.open(SHARED_PDF_CACHE);
          const safeName = typeof shared.name === 'string' && shared.name.trim()
            ? shared.name.trim()
            : 'shared-document.pdf';
          const headers = new Headers({
            'Content-Type': shared.type || 'application/pdf',
            'X-Shared-Filename': encodeURIComponent(safeName),
          });
          await cache.put(SHARED_PDF_KEY, new Response(shared, { headers }));
          return Response.redirect('/document-tools/pdf-reader?shared=1', 303);
        }
      } catch {
        // Fall through to reader library cleanly.
      }
      return Response.redirect('/document-tools/pdf-reader', 303);
    })()
  );
});
