const CACHE_NAME = 'mytyds-pwa-20261229i';
const PRECACHE_URLS = [
  './',
  './index.html',
  './styles.css?v=20261229i',
  './icon.png',
  './manifest.webmanifest',
  './privacy.html',
  './js/budget-core.js?v=20261229i',
  './js/mobile-backend.js?v=20261229i',
  './js/crypto-backup.js?v=20261229i',
  './js/cv-ats.js?v=20261229i',
  './js/cv-pdf.js?v=20261229i',
  './js/app.js?v=20261229i'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
