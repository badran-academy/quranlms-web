// Offline-friendly cache: hashed static files are cached forever (fast repeat loads on a weak connection).
// The page shell is served from the saved copy and refreshed in the background. Database data is never cached.
// Shell and hashed bundles are cached separately, so an app update only drops the tiny shell and keeps the big unchanged bundles (see main.jsx).
const SHELL = 'qlms-shell-v1'
const ASSETS = 'qlms-assets-v1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL && k !== ASSETS && k !== 'quran-fonts-v1').map((k) => caches.delete(k)))).then(() => self.clients.claim())
))
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url)
  if (r.method !== 'GET') return
  // Mushaf page fonts (Quran Foundation): static files, cache forever for offline reading.
  if (u.hostname === 'verses.quran.foundation') {
    e.respondWith(caches.open('quran-fonts-v1').then(async (c) => {
      const hit = await c.match(r); if (hit) return hit
      const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res
    }))
    return
  }
  if (u.origin !== location.origin) return
  // Same-origin images (logos / icons): cache after the first load so the home screen and splash look right offline.
  if (/\.(png|svg|webp)$/.test(u.pathname)) {
    e.respondWith(caches.open(ASSETS).then(async (c) => {
      const hit = await c.match(r); if (hit) return hit
      try { const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res } catch { return Response.error() }
    }))
    return
  }
  if (u.pathname.includes('/assets/')) {
    e.respondWith(caches.open(ASSETS).then(async (c) => {
      const hit = await c.match(r); if (hit) return hit
      const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res
    }))
  } else if (r.mode === 'navigate') {
    // Page shell: show the saved copy at once and refresh it in the background (the app reloads itself once when a new version is found, see main.jsx).
    e.respondWith(caches.open(SHELL).then(async (c) => {
      const hit = await c.match(r)
      const net = fetch(r, { cache: 'no-store' }).then((res) => { if (res.ok) c.put(r, res.clone()); return res })
      if (hit) { e.waitUntil(net.catch(() => {})); return hit }
      return net.catch(() => caches.match(r))
    }))
  }
})
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {} } catch { d = { title: 'تذكير', body: e.data && e.data.text() } }
  const lk = typeof d.link === 'string' ? d.link : ''
  const isCall = lk.startsWith('call:')
  e.waitUntil(self.registration.showNotification(d.title || 'أكاديمية بدران', {
    body: d.body || '',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    dir: 'rtl', lang: 'ar',
    tag: lk ? lk + (isCall ? '' : '-' + (d.body || '')) : 'reminder-' + (d.body || ''),
    data: { link: lk },
    requireInteraction: isCall,
    renotify: isCall,
    vibrate: isCall ? [400, 200, 400, 200, 400, 200, 400] : [120]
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
