// sw.js — Far Cry Companion
const CACHE_NAME = 'fcc-cache-v1';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/app.js',
  './js/data.js',
  './js/storage.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './data/juegos.json',
  './data/fc3/misiones.json', './data/fc3/personajes.json', './data/fc3/armas.json', './data/fc3/vehiculos.json', './data/fc3/regiones.json', './data/fc3/coleccionables.json',
  './data/fc4/misiones.json', './data/fc4/personajes.json', './data/fc4/armas.json', './data/fc4/vehiculos.json', './data/fc4/regiones.json', './data/fc4/coleccionables.json',
  './data/fc5/misiones.json', './data/fc5/personajes.json', './data/fc5/armas.json', './data/fc5/vehiculos.json', './data/fc5/regiones.json', './data/fc5/coleccionables.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Estrategia: cache-first para el propio origen (app 100% offline una vez instalada)
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          return response;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});
