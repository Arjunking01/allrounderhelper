/* eslint-disable no-restricted-globals */
/**
 * Service Worker extension for ALLROUNDER HELPER.
 * Loaded by Workbox's generated sw.js via `importScripts('/sw-notifications.js')`.
 *
 * Handles:
 *  - Native Web Push (`push`) with rich Pinterest-style notification payloads
 *    (icon, monochrome badge, optional hero image, vibration, action buttons, deep-link URL).
 *  - Notification clicks (`notificationclick`) that focus an existing PWA window and
 *    smoothly route via postMessage (avoiding full reload), or open a new window.
 *  - Client-triggered local notifications (`SHOW_NOTIFICATION`) for reliable mobile delivery.
 */

const DEFAULT_ICON = '/icons/icon-192.png';
const DEFAULT_BADGE = '/icons/favicon-48.png';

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

  const options = {
    body: typeof payload.body === 'string' ? payload.body : '',
    icon: payload.icon || DEFAULT_ICON,
    badge: payload.badge || DEFAULT_BADGE,
    tag: payload.tag || 'ar-push-notification',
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
          { action: 'open', title: 'Open' },
          { action: 'dismiss', title: 'Dismiss' },
        ],
  };

  if (typeof payload.image === 'string' && payload.image.trim()) {
    options.image = payload.image.trim();
  }

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'dismiss') {
    return;
  }

  const data = event.notification.data || {};
  const actionUrls = data.actionUrls || {};
  const rawTarget = (event.action && actionUrls[event.action]) || data.url || '/';
  const targetUrl = sanitizeSameOriginUrl(rawTarget);

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (clientList) => {
        // Prefer an already-visible or existing same-origin PWA window.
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
