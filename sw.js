// Offline-friendly cache: hashed static files are cached forever (fast repeat loads on a weak connection).
// The page shell is network-first with a cached fallback. Database data is never cached.
const V = 'v5'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())
))
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url)
  if (r.method !== 'GET' || u.origin !== location.origin) return
  if (u.pathname.includes('/assets/')) {
    e.respondWith(caches.open(V).then(async (c) => {
      const hit = await c.match(r); if (hit) return hit
      const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res
    }))
  } else if (r.mode === 'navigate') {
    e.respondWith(fetch(r, { cache: 'no-store' }).then((res) => { const cp = res.clone(); caches.open(V).then((c) => c.put(r, cp)); return res }).catch(() => caches.match(r)))
  }
})
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {} } catch { d = { title: 'تذكير', body: e.data && e.data.text() } }
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(() => {
    return self.registration.showNotification(d.title || 'أكاديمية بدران', { body: d.body || '', icon: 'icon.svg', badge: 'icon.svg', dir: 'rtl', lang: 'ar', tag: (d.link || 'reminder') + '-' + (d.body || ''), data: { link: d.link || '' } })
  }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const lk = (e.notification.data && e.notification.data.link) || ''
  // Deep links: a call notification opens the incoming call; a chat notification opens that chat.
  const url = lk.startsWith('call:') ? './?call=' + lk.slice(5) : lk.startsWith('chat:') ? './?chat=' + lk.slice(5) : './'
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    if (cs.length) { cs[0].focus(); cs[0].navigate(url); return undefined }
    return self.clients.openWindow(url)
  }))
})
