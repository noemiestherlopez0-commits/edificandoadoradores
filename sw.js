// sw.js — Hace que la web se pueda instalar como app y que abra aunque no haya internet.
// Siempre pide primero la versión nueva a internet; solo si no hay conexión usa la copia guardada.
// (Así nunca queda una versión vieja trabada.) Para borrar todas las copias: cambiar VERSION.
const VERSION = 'jev-v3';
// Todo lo que hace falta para abrir la app sin internet (se guarda apenas se instala o se visita).
const BASICO = ['./', 'index.html', 'cancion.html', 'aspectos.html', 'data/aspectos.json', 'manifest.webmanifest', 'respaldo/canciones.json', 'icono.svg',
  'img/logo-jev.png', 'fonts/figtree.woff2', 'img/icono-192.png', 'img/icono-512.png', 'img/icono-180.png', 'img/icono-32.png',
  'css/base.css', 'css/bienvenida.css', 'css/cancion.css', 'css/editar.css', 'css/lista.css', 'css/pedidos.css', 'css/aspectos.css',
  'js/acordes.js', 'js/app.js', 'js/aspectos.js', 'js/bienvenida.js', 'js/cancion.js', 'js/canciones.js', 'js/config.js', 'js/editar.js',
  'js/gestos.js', 'js/iconos.js', 'js/lista.js', 'js/pedidos.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(BASICO)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;   // Supabase y YouTube van directo
  e.respondWith(
    fetch(req).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSION).then((c) => c.put(req, copia)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then((r) => r || caches.match('./')))
  );
});
