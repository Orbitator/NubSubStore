// Service Worker: App-Shell und Katalog offline verfügbar halten (Network-first, Cache als Fallback).
const CACHE = 'nosubapps-v12';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'db.js', 'classifier.js', 'itunes.js', 'i18n.js', 'genres.js', 'manifest.webmanifest', 'icons/icon-64.png', 'data/apps.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    // immer beim Server nachfragen (Pages cacht 10 min); neue Request, da Navigationen kein init erlauben
    fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
