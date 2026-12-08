// Bump VERSION on every release, to match APP_VERSION in index.html.
'use strict';
const VERSION = '1.5.2';
const CACHE = 'onething-' + VERSION;
const LEGACY_CACHE = 'onething-v2'; // cache of the release before update prompts existed
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // Bypass the HTTP cache so a new release never caches stale files.
    await c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })));
    // One-time bridge: the old page has no "Update" button, so it could never
    // send SKIP_WAITING. Only in that case take over straight away.
    if (await caches.has(LEGACY_CACHE)) await self.skipWaiting();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // Only this app's own old caches; anything else on the origin is left alone.
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE &&
        (k.startsWith('onething-') || k === LEGACY_CACHE || k === 'onething-v1')).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      // If the phone has thrown the cache away, fall back to the network instead of a dead page.
      if (req.mode === 'navigate') {
        return caches.match('./index.html').then((page) => {
          if (page) return page;
          // Refill the cache in the background so the app opens offline again next time.
          e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).catch(() => {}));
          return fetch(req);
        });
      }
      return fetch(req);
    })
  );
});
