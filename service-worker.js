/* ==========================================================================
   Vaishali's 2027 Planner — Offline-First Service Worker (GitHub Pages Safe)
   ========================================================================== */

const CACHE_VERSION = 'vaishali-2027-v2.2.0';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/variables.css',
  './css/main.css',
  './css/layout.css',
  './css/components.css',
  './css/responsive.css',
  './js/app.js',
  './js/router.js',
  './js/database.js',
  './js/storage.js',
  './js/utils.js',
  './js/icons.js',
  './js/charts.js',
  './js/holidays2027.js',
  './js/dashboard.js',
  './js/calendar.js',
  './js/planner.js',
  './js/tasks.js',
  './js/habits.js',
  './js/journal.js',
  './js/finance.js',
  './js/goals.js',
  './js/collections.js',
  './js/selfcare.js',
  './js/photos.js',
  './js/backup.js',
  './js/settings.js',
  './js/notifications.js',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/illustrations/hero-floral-frame.jpg',
  './assets/illustrations/rose-corner.jpg',
  './assets/illustrations/peony-sprig.svg',
  './assets/illustrations/blossom-branch.svg',
  './assets/illustrations/empty-bloom.svg',
  './assets/illustrations/gothic-hero.svg',
  './assets/illustrations/gothic-rose.svg',
  './assets/illustrations/gothic2-hero.svg',
  './assets/illustrations/gothic2-skull.svg',
  './assets/illustrations/garden-hero.svg',
  './assets/illustrations/garden-fern.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  // Only cache same-origin requests and optional Google Fonts stylesheets
  const isSameOrigin = url.origin === self.location.origin;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => cached || fetch(event.request))
    );
    return;
  }

  if (isSameOrigin) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy));
          }
          return response;
        });
      })
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow('./');
    })
  );
});
