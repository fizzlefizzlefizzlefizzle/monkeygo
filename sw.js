// Keeps a copy of the game on the phone, so it opens without internet once it is on the home screen.
// The newest version comes first whenever there is a connection.
const SHELF = 'monkeygo';
const TAPES = 'tapes.txt?1'; // the music. It only changes together with its number
const keepTapes = async () => {
  const shelf = await caches.open(SHELF);
  if (!await shelf.match(TAPES)) await shelf.add(TAPES);
  for (const k of await shelf.keys()) if (k.url.includes('tapes.txt') && !k.url.endsWith(TAPES)) await shelf.delete(k);
};
// GitHub's mark for a file is its time and size. The time differs by a second or two between their computers
const mark = r => { const t = (r.headers.get('etag') || '').replace(/^W\/|"/g, ''), [a, b] = t.split('-'); return { t, at: parseInt(a, 16), size: b }; };
const alike = (a, b) => { const x = mark(a), y = mark(b); return !!x.t && (x.t === y.t || !!x.size && x.size === y.size && Math.abs(x.at - y.at) < 20); };
self.addEventListener('install', e => e.waitUntil(caches.open(SHELF).then(c => c.add(new Request('./', { cache: 'no-cache' }))).then(() => keepTapes().catch(() => {})).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.url.endsWith(TAPES)) {
    e.respondWith((async () => (await caches.match(r)) || fetch(r).then(async a => {
      if (!a.ok) return a;
      const whole = new Response(await a.blob(), { status: 200, headers: a.headers });
      await caches.open(SHELF).then(c => c.put(r, whole.clone())).catch(() => {});
      return whole;
    }))());
    return;
  }
  if (r.mode !== 'navigate') return; // the page is the whole game. Icons and the like are the phone's own business
  const key = './';
  e.respondWith((async () => {
    const shelf = await caches.open(SHELF), copy = await shelf.match(key);
    // the whole file has to be here before it is used or kept: a connection that breaks off halfway never gives half a game
    let same = () => {};
    const unchanged = new Promise(go => { same = go; });
    const fresh = fetch(r, { cache: 'no-cache' }).then(async a => {
      if (!a.ok) throw new Error(a.status);
      if (copy && alike(a, copy)) { same(copy); if (a.body) a.body.cancel().catch(() => {}); return copy; }
      const whole = new Response(await a.blob(), { status: 200, headers: a.headers });
      await shelf.put(key, whole.clone()).catch(() => {});
      return whole;
    });
    e.waitUntil(fresh.catch(() => {})); // it goes on loading behind the copy, for the next time
    if (!copy) return fresh;
    // the copy opens at once when it is still the newest. Otherwise the new version gets two and a half seconds
    const slow = new Promise(go => setTimeout(() => go(copy), 2500));
    return Promise.race([unchanged, fresh, slow]).catch(() => copy);
  })());
});
