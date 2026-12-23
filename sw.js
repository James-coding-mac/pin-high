/* Pin High offline support. Bump V whenever any app file changes. */
const V = 'v5', SHELL = 'ph-shell-' + V, TILES = 'ph-tiles', MAX = 1500;
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'geo.js', 'coach.js', 'seed.js', 'maplibre-gl.js', 'maplibre-gl.css', 'manifest.json', 'uk/index.json', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const fill = () => caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))));
self.addEventListener('install', e => e.waitUntil(fill().then(() => self.skipWaiting())));
// Only touch our own caches: First Chair lives on the same web address.
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ph-') && k !== SHELL && k !== TILES).map(k => caches.delete(k)))).then(() => clients.claim())));
// First Chair's updates clear caches it doesn't know, so refill ours if it has gone.
self.addEventListener('message', e => { if (e.data === 'check') e.waitUntil(caches.open(SHELL).then(c => c.keys()).then(k => k.length < FILES.length ? fill() : 0).catch(() => {})); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET') return;
  if (u.origin === location.origin) {
    e.respondWith(caches.open(SHELL).then(c => c.match(r.mode === 'navigate' ? 'index.html' : r, { ignoreSearch: true })).then(h => h || fetch(r)));
  } else if (u.hostname === 'server.arcgisonline.com' || u.hostname === 'elevation-tiles-prod.s3.amazonaws.com') {
    e.respondWith(caches.open(TILES).then(async c => {
      const h = await c.match(r); if (h) return h;
      const res = await fetch(r);
      if (res.ok) { c.put(r, res.clone()).then(async () => { if (Math.random() < .05) { const k = await c.keys(); for (const x of k.slice(0, Math.max(0, k.length - MAX))) await c.delete(x); } }).catch(() => {}); }
      return res;
    }));
  }
});
