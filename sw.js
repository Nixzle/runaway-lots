// Keeps a full copy of the app on the phone so it opens with no internet.
// After changing any file below, run the tests: they print the new VERSION to paste here.
const VERSION = '5620e79adf';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'art.js', 'cards.js', 'engine.js', 'pics.js', 'pixel.ttf', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const CACHE = `runaway-lots-${VERSION}`;

self.addEventListener('install', (e) => e.waitUntil(
  caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting())));

self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('runaway-lots-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('index.html'));
    if (hit) return hit;
    if (e.request.mode === 'navigate') await c.addAll(FILES).catch(() => {}); // the copy was cleared: save it again
    return fetch(e.request);
  }));
});
