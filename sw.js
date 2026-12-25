// Keeps a copy of the game on the phone, so it opens without internet once it is on the home screen.
// The newest version comes first whenever there is a connection.
const SHELF = 'monkeygo';
const FILES = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(SHELF).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  const key = r.mode === 'navigate' ? './' : r;
  const fresh = fetch(r).then(a => {
    if (a.ok) { const copy = a.clone(); e.waitUntil(caches.open(SHELF).then(c => c.put(key, copy))); }
    return a;
  });
  // a weak connection gets four seconds before the copy steps in
  const slow = new Promise(go => setTimeout(go, 4000)).then(() => caches.match(key)).then(a => a || fresh);
  e.respondWith(Promise.race([fresh, slow]).catch(() => caches.match(key).then(a => a || Response.error())));
});
