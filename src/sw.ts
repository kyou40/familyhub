// Service worker (spec K.8, D.8). Precaches the app shell only: API calls are never
// cached, so data is always live. Shows pushes, and routes taps back into the app.
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { showsSystemNotification } from './features/notifications/pushRouting';

declare global {
  // Replaced at build time by vite-plugin-pwa (injectManifest).
  var __WB_MANIFEST: Array<string | { url: string; revision: string | null }>;
}

type Payload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  kind?: string;
  log_id?: string;
  actions?: { action: string; title: string }[];
};

const sw = self as unknown as ServiceWorkerGlobalScope;
const BASE = new URL(sw.registration.scope).pathname; // '/familyhub/'

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

sw.addEventListener('install', () => void sw.skipWaiting());
sw.addEventListener('activate', (event) => event.waitUntil(sw.clients.claim()));

const appUrl = (path: string) => new URL(BASE + path.replace(/^\//, ''), sw.location.origin).href;

sw.addEventListener('push', (event) => {
  const payload = (event.data?.json() ?? { title: 'FamilyHub', body: '' }) as Payload;
  event.waitUntil(
    (async () => {
      const windows = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const visible = windows.find((c) => c.visibilityState === 'visible');
      // With the app on screen, a toast is enough; otherwise a system notification.
      // DEC-63: Find my device shows both, so a computer makes a sound too.
      if (visible) visible.postMessage({ type: 'push', payload });
      if (!showsSystemNotification(payload.kind, Boolean(visible))) return;
      await sw.registration.showNotification(payload.title, {
        body: payload.body,
        tag: payload.tag,
        icon: appUrl('favicon.svg'),
        badge: appUrl('favicon.svg'),
        data: payload,
        ...(payload.actions ? { actions: payload.actions } : {}),
        // DEC-29: Find my device stays until tapped and buzzes as much as the phone allows.
        ...(payload.kind === 'find_device'
          ? { requireInteraction: true, renotify: true, vibrate: [800, 200, 800, 200, 800], silent: false }
          : {}),
      } as NotificationOptions);
    })(),
  );
});

sw.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const payload = (event.notification.data ?? {}) as Payload;
  const target =
    event.action && payload.log_id
      ? appUrl(`?occurrence=${encodeURIComponent(payload.log_id)}&action=${encodeURIComponent(event.action)}`)
      : appUrl(payload.url ?? '/');
  event.waitUntil(
    (async () => {
      const windows = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = windows.find((c) => c.url.startsWith(sw.location.origin + BASE));
      if (existing) {
        await existing.focus();
        await existing.navigate(target);
        return;
      }
      await sw.clients.openWindow(target);
    })(),
  );
});
