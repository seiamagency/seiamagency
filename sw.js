/* وكالة صيام — service worker
   Purpose: keep the app openable when the connection drops, and serve the
   shell fast. HTML is network-first so edits show up; static assets are
   cache-first and refresh in the background. Videos and the file ZIP are
   left alone (range requests, large payloads). */

const CACHE = 'seiam-v1';

const PRECACHE = [
  './',
  './index.html',
  './store.html',
  './offline.html',
  './style.css',
  './manifest.json',
  './favicon.png',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './fonts/fonts.css',
  './fonts/cairo-arabic-400.woff2',
  './fonts/cairo-arabic-600.woff2',
  './fonts/cairo-arabic-800.woff2',
  './fonts/cairo-latin-400.woff2',
  './fonts/cairo-latin-600.woff2',
  './fonts/cairo-latin-800.woff2'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(
        PRECACHE.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
        )
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (req.headers.has('range')) return;
  if (/\.(mp4|zip|webm)$/i.test(url.pathname)) return;

  // Pages: network first, cache second, offline page last.
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.ok) {
            const cache = await caches.open(CACHE);
            cache.put(req, fresh.clone());
          }
          return fresh;
        } catch (e) {
          const cached = await caches.match(req);
          if (cached) return cached;
          const offline = await caches.match('./offline.html');
          if (offline) return offline;
          return new Response(
            '<!doctype html><meta charset="utf-8"><title>مفيش اتصال</title><p style="font-family:sans-serif;padding:2rem">مفيش اتصال بالإنترنت.</p>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        }
      })()
    );
    return;
  }

  // Static assets: cache first, then network, refresh the copy in the background.
  event.respondWith(
    (async () => {
      const cached = await caches.match(req);
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => null);
          }
          return res;
        })
        .catch(() => null);
      if (cached) return cached;
      const res = await network;
      return res || new Response('', { status: 504, statusText: 'Offline' });
    })()
  );
});
