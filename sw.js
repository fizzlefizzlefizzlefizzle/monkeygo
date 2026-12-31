// Keeps a copy of the game on the phone, so it opens without internet once it is on the home screen.
// The newest version comes first whenever there is a connection.
const SHELF = 'monkeygo';
const FILES = ['./', 'manifest.webmanifest', 'icon-180.png', 'app-192.png', 'app-512.png', 'app-mask-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(SHELF).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  const key = r.mode === 'navigate' ? './' : r;
  // the whole file has to be here before it is used or kept: a connection that breaks off halfway never gives half a game
  const fresh = fetch(r).then(async a => {
    if (!a.ok) throw new Error(a.status);
    const whole = new Response(await a.blob(), { status: 200, headers: a.headers });
    await caches.open(SHELF).then(c => c.put(key, whole.clone())).catch(() => {});
    return whole;
  });
  e.waitUntil(fresh.catch(() => {})); // it goes on loading behind the copy, for the next time
  // a weak connection gets four seconds before the copy steps in
  const slow = new Promise(go => setTimeout(go, 4000)).then(() => caches.match(key)).then(a => a || fresh);
  e.respondWith(Promise.race([fresh, slow]).catch(() => caches.match(key).then(a => a || Response.error())));
});
