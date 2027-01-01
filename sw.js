const CACHE = 'apex-formula-v1';
const CORE = [
  './', './index.html', './manifest.webmanifest',
  './icons/apex-192.png', './icons/apex-512.png',
  './vendor/three.min.js', './vendor/GLTFLoader.js',
  './js/textures.js', './js/audio.js', './js/car.js', './js/glbcar.js',
  './js/environment.js', './js/circuit.js', './js/particles.js',
  './js/postfx.js', './js/physics.js', './js/camera.js', './js/game.js',
  './models/2026_redbull_rb22.glb', './models/pine_forest.glb'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(cache => cache.put(req, copy)); }
    return res;
  })));
});
