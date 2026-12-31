// Keeps the app itself on the phone, so it opens without a connection.
// Uses the newest version when online and the saved one when not. Recipes are kept separately, by js/store.js.
const CACHE = 'recipe-app';
const FILES = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'js/app.js', 'js/store.js', 'js/logic.js', 'js/icons.js', 'js/keyboard.js', 'js/morph.js',
  'icons/app.svg', 'icons/empty-recipes.svg', 'icons/empty-shopping.svg', 'icons/icon-180.png', 'icons/icon-512.png', 'fonts/figtree.woff2'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function fresh(request) {
  const res = await fetch(request);
  if (res.ok) (await caches.open(CACHE)).put(request, res.clone());
  return res;
}
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const saved = await caches.match(request, { ignoreSearch: true });
    const network = fresh(request);
    if (!saved) return network;
    network.catch(() => {});
    const slow = new Promise((ok) => setTimeout(() => ok(saved), 2500));
    return Promise.race([network.catch(() => saved), slow]);
  })());
});
