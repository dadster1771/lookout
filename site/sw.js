// Network first with a short leash, so a weak signal still opens the last good copy.
const CACHE = 'lookout-v5', PREFS = 'lookout-prefs';
const SHELL = ['./', 'app.css', 'app.js', 'taste.js', 'features.js', 'worn.js', 'config.json', 'manifest.webmanifest', 'icons/icon-192.png', 'data/index.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(SHELL.map(u => c.add(new Request(u, { cache: 'reload' }))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== PREFS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? new URL('./', self.registration.scope).href : url.origin + url.pathname;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(key);
    const live = fetch(e.request).then(r => {
      if (!r.ok) throw new Error(r.status);
      cache.put(key, r.clone());
      return r;
    });
    if (!saved) return live;
    live.catch(() => {});
    return Promise.race([live, new Promise((_, no) => setTimeout(no, 2500))]).catch(() => saved);
  })());
});

const prefs = async () => { const r = await (await caches.open(PREFS)).match('prefs'); return r ? r.json() : {}; };

self.addEventListener('push', e => {
  e.waitUntil((async () => {
    const p = await prefs();
    let n = {}; try { n = e.data.json().notification || {}; } catch {}
    if (p.on === false || (p.muted || []).includes(n.tag)) return; // she turned it off
    if (!n.title) return;
    await self.registration.showNotification(n.title, { body: n.body, icon: n.icon, tag: n.tag, data: { url: n.navigate } });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = e.notification.data?.url || self.registration.scope;
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0];
    if (!open) return self.clients.openWindow(url);
    open.postMessage({ open: new URL(url).searchParams.get('open') });
    return open.focus();
  })());
});
