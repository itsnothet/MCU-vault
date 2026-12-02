// MCU Vault service worker: offline app shell + poster cache
const SHELL = 'mcuvault-shell-v1';
const IMAGES = 'mcuvault-img-v1';
const FONTS = 'mcuvault-fonts-v1';
const FILES = ['/', '/index.html', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  const keep = [SHELL, IMAGES, FONTS];
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => !keep.includes(k)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function cacheFirst(req, name) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && (res.ok || res.type === 'opaque')) {
    const c = await caches.open(name);
    c.put(req, res.clone());
  }
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Pages: always try the network for the latest version, fall back to the cached app offline
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(SHELL).then(c => c.put('/', copy));
        return res;
      }).catch(() => caches.match('/'))
    );
    return;
  }

  // Posters: keep them once downloaded so the app opens instantly
  if (req.destination === 'image') {
    e.respondWith(cacheFirst(req, IMAGES).catch(() => caches.match(req)));
    return;
  }

  // Fonts
  if (url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com') {
    e.respondWith(cacheFirst(req, FONTS));
    return;
  }

  // App files on this site
  if (url.origin === location.origin) {
    e.respondWith(cacheFirst(req, SHELL));
  }
  // Everything else (Wikipedia, TVmaze, iTunes lookups) goes straight to the network
});
