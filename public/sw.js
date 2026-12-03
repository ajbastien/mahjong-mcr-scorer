// Service Worker for offline PWA support (network-first, cache fallback)
const CACHE = 'mcr-scorer-v45';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/app.css',
  '/js/ui.js',
  '/js/game-tracker-ui.js',
  '/js/game-data.js',
  '/js/game-rules.js',
  '/js/scorer.js',
  '/js/complex_hands.js',
];
const OPTIONAL_ASSETS = [
  '/rules-coverage.html',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon.ico',
  '/tiles/tile_Bamboo (1).png',
  '/tiles/tile_Bamboo (2).png',
  '/tiles/tile_Bamboo (3).png',
  '/tiles/tile_Bamboo (4).png',
  '/tiles/tile_Bamboo (5).png',
  '/tiles/tile_Bamboo (6).png',
  '/tiles/tile_Bamboo (7).png',
  '/tiles/tile_Bamboo (8).png',
  '/tiles/tile_Bamboo (9).png',
  '/tiles/tile_Bamboo (Dragon).png',
  '/tiles/tile_cracks (1).png',
  '/tiles/tile_cracks (2).png',
  '/tiles/tile_cracks (3).png',
  '/tiles/tile_cracks (4).png',
  '/tiles/tile_cracks (5).png',
  '/tiles/tile_cracks (6).png',
  '/tiles/tile_cracks (7).png',
  '/tiles/tile_cracks (8).png',
  '/tiles/tile_cracks (9).png',
  '/tiles/tile_cracks (Dragon).png',
  '/tiles/tile_dots (1).png',
  '/tiles/tile_dots (2).png',
  '/tiles/tile_dots (3).png',
  '/tiles/tile_dots (4).png',
  '/tiles/tile_dots (5).png',
  '/tiles/tile_dots (6).png',
  '/tiles/tile_dots (7).png',
  '/tiles/tile_dots (8).png',
  '/tiles/tile_dots (9).png',
  '/tiles/tile_dots (Dragon).png',
  '/tiles/tile_flowers (1).png',
  '/tiles/tile_flowers (2).png',
  '/tiles/tile_flowers (3).png',
  '/tiles/tile_flowers (4).png',
  '/tiles/tile_flowers (5).png',
  '/tiles/tile_flowers (6).png',
  '/tiles/tile_flowers (7).png',
  '/tiles/tile_flowers (8).png',
  '/tiles/tile_winds (E).png',
  '/tiles/tile_winds (N).png',
  '/tiles/tile_winds (S).png',
  '/tiles/tile_winds (W).png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(APP_SHELL);

      const results = await Promise.allSettled(
        OPTIONAL_ASSETS.map((asset) => cache.add(asset))
      );
      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          console.warn(`Optional offline asset could not be cached: ${OPTIONAL_ASSETS[index]}`, result.reason);
        }
      });

      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      clients.forEach((client) => client.postMessage({ type: 'OFFLINE_CACHE_READY' }));

      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith(
    (async () => {
      try {
        const response = await fetch(e.request);
        if (response.ok) {
          try {
            const cache = await caches.open(CACHE);
            await cache.put(e.request, response.clone());
          } catch (error) {
            console.warn(`Could not cache response for ${e.request.url}`, error);
          }
        }
        return response;
      } catch (networkError) {
        const cached = await caches.match(e.request);
        if (cached) return cached;

        if (e.request.mode === 'navigate') {
          const appShell = await caches.match('/index.html') || await caches.match('/');
          if (appShell) return appShell;
        }

        throw networkError;
      }
    })()
  );
});
