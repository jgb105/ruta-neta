/* Service worker: abre la app sin conexión. Sube VERSION cada vez que publiques cambios. */
const VERSION = 'ruta-neta-v1';
const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';
const SHELL = ['./', './index.html', './styles.css', './app.js', './config.js', LIB,
  './manifest.webmanifest', './auto.svg', './apple-touch-icon.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Red primero (ves los cambios apenas hay internet); caché si no hay señal. Supabase nunca pasa por aquí.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.url === LIB) { e.respondWith(caches.match(LIB).then(hit => hit || fetch(req))); return; }  // librería fija: caché primero
  if (new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match('./index.html')))
  );
});
