// Service worker: always load the newest version of the app.
// Every request for the app's own files goes to the network first (a quick
// "has this changed?" check against GitHub Pages), so updates show up on a
// normal reload without clearing browser data. If you're offline, the last
// copy is used instead. Settings in localStorage are never touched.
const CACHE = 'quest-spells';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req.url, { cache: 'no-cache' });
      if (res.ok) cache.put(req.url, res.clone());
      return res;
    } catch {
      return (await cache.match(req.url)) || Response.error();
    }
  })());
});
