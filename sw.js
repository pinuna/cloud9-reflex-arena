/* Cloud9 Reflex Arena — service worker.
   Booth-ready offline play: network-first with a 1.5 s head start, then the
   cached app shell. Bump CACHE_VERSION when shipping new assets. */

const CACHE_VERSION = 'cra-v1.4.0';

const APP_SHELL = [
  './',
  './index.html',
  './css/main.css',
  './js/app.js',
  './js/config.js',
  './js/rng.js',
  './js/engine.js',
  './js/renderer.js',
  './js/audio.js',
  './js/leaderboard.js',
  './js/sharecard.js',
  './js/qr.js',
  './js/daily.js',
  './js/ghost.js',
  './js/demo.js',
  './js/hotseat.js',
  './js/telemetry.js',
  './js/a11y.js',
  './js/integrity.js',
  './js/stats.js',
  './assets/logo.svg',
  './assets/favicon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/og-image.png',
  './assets/fonts/barlow-condensed-600-latin.woff2',
  './assets/fonts/barlow-condensed-800-latin.woff2',
  './assets/fonts/jetbrains-mono-latin.woff2',
  './manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_VERSION);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (!navigator.onLine && cached) return cached;
    try {
      const res = await Promise.race([
        fetch(req),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1500)),
      ]);
      if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    } catch (err) {
      if (cached) return cached;
      const fallback = await cache.match('./index.html');
      if (fallback) return fallback;
      return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
    }
  })());
});
