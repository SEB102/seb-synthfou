// Garde sur l'appareil les gros fichiers (moteur de détection, modèles, boucles) : après la première visite,
// ils ne sont plus retéléchargés. Changer le nom du cache si l'un de ces fichiers change sans changer d'adresse.
const CACHE = 'synthfou-lourds-1';
const HEAVY = /\.(wasm|task|wav)$|\/vision_(bundle\.mjs|wasm_(nosimd_)?internal\.js)$/;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('synthfou-') && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !HEAVY.test(new URL(e.request.url).pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), hit = await cache.match(e.request);
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.status === 200) e.waitUntil(cache.put(e.request, res.clone()).catch(() => {}));
    return res;
  })());
});
