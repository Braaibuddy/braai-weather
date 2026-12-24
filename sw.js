// Braaicast service worker: offline app shell, cached forecasts, push notifications.
const VERSION = 'v59';
const SHELL = `braai-shell-${VERSION}`;
const RUNTIME = 'braai-runtime';
const ASSETS = [
  './', 'index.html', 'css/app.css', 'css/look.css', 'manifest.webmanifest',
  'js/app.js', 'js/score.js', 'js/api.js', 'js/store.js', 'js/shop.js', 'js/config.js', 'js/play.js', 'js/intro.js', 'js/quiz-data.js', 'js/draw.js', 'js/draw-words.js', 'js/backend.js', 'js/account.js', 'js/install.js', 'js/push.js', 'js/tips.js', 'js/photo.js', 'js/top.js', 'js/firebase-config.js', 'js/native.js', 'js/braailog.js', 'js/recipes.js', 'js/shopsync.js', 'js/insights.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/badge.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('braai-shell-') && k !== SHELL).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Forecast + geocoding: network first, fall back to the last cached answer.
  if (url.hostname.endsWith('open-meteo.com')) {
    e.respondWith(fetch(request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(RUNTIME).then((c) => c.put(request, copy)); }
      return res;
    }).catch(() => caches.match(request).then((r) => r || Response.error())));
    return;
  }
  // Fonts: cache first.
  if (url.hostname.includes('fonts.g')) {
    e.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((res) => {
      const copy = res.clone(); caches.open(RUNTIME).then((c) => c.put(request, copy)); return res;
    })));
    return;
  }
  // App shell: network first (so updates land straight away), cache when offline.
  if (url.origin === location.origin) {
    e.respondWith(fetch(request, { cache: 'no-cache' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(request, copy)); }
      return res;
    }).catch(() => caches.match(request, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'))));
  }
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'Braaicast', body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Braaicast', {
    body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/badge.png',
    tag: d.tag || 'braai', data: { url: d.url || './#/week' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if ('focus' in c) { c.navigate(target); return c.focus(); }
    return self.clients.openWindow(target);
  }));
});
