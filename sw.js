// Offline-friendly cache: hashed static files are cached forever (fast repeat loads on a weak connection).
// The page shell is served from the saved copy and refreshed in the background. Database data is never cached.
// Shell and hashed bundles are cached separately, so an app update only drops the tiny shell and keeps the big unchanged bundles (see main.jsx).
// Cache names follow the live deploy instead of a number typed by hand. index.html and assets-list.json are
// rewritten on every deploy, so a fingerprint of the two changes whenever anything ships; a device that opens
// once after a deploy lands in a brand-new cache and the old one is dropped in activate. The typed fallback is
// only used when the network is unreachable before the first successful start.
const FALLBACK_VER = 'v240'
let SHELL = 'qlms-shell-' + FALLBACK_VER
let ASSETS = 'qlms-assets-' + FALLBACK_VER
const META = 'qlms-meta-v1'
const hash = (src) => {
  let x = 5381
  for (let i = 0; i < src.length; i++) x = ((x * 33) ^ src.charCodeAt(i)) >>> 0
  return x.toString(36)
}
const readMeta = async (key) => {
  try { const m = await caches.open(META); const r = await m.match(self.registration.scope + key); return r ? await r.json() : null } catch { return null }
}
const writeMeta = async (key, val) => {
  try { const m = await caches.open(META); await m.put(self.registration.scope + key, new Response(JSON.stringify(val))) } catch {}
}
const applyGen = (gen) => { SHELL = 'qlms-shell-' + gen; ASSETS = 'qlms-assets-' + gen }
// Start from the generation already saved on this device, so the first paint never waits on the network.
const deployReady = (async () => {
  const base = self.registration.scope
  const saved = await readMeta('__audit')
  if (saved && saved.gen) { applyGen(saved.gen); return }
  const get = (u) => Promise.race([
    fetch(u, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')),
    new Promise((res) => setTimeout(() => res(''), 2500))
  ]).catch(() => '')
  try {
    const [h, l] = await Promise.all([get(base), get(base + 'assets-list.json')])
    if (h) { const gen = hash(h + '|' + l); applyGen(gen); await writeMeta('__audit', { gen, tags: {}, ts: 0 }) }
  } catch {}
})()
// The generation has to move when ANY shipped file changes, not only when index.html does. A hand-edited
// bundle keeps its filename, so its ETag is the only sign that it is new. This audit asks every asset in
// assets-list.json for its ETag (HEAD, no bodies, multiplexed over HTTP/2), fingerprints the whole set, and
// when the set has moved it drops the stale caches so the next open refetches everything. It runs in the
// background, at most once every 30 minutes per device, and never blocks a request.
const auditAssets = async () => {
  const base = self.registration.scope
  try {
    const prev = (await readMeta('__audit')) || { gen: '', tags: {}, ts: 0 }
    if (prev.ts && Date.now() - prev.ts < 30 * 60 * 1000) return
    const lr = await fetch(base + 'assets-list.json', { cache: 'no-store' })
    if (!lr.ok) return
    const list = await lr.json()
    if (!Array.isArray(list) || !list.length) return
    const hr = await fetch(base, { cache: 'no-store' })
    const html = hr.ok ? await hr.text() : ''
    const tags = {}
    await Promise.all(list.map(async (p) => {
      try {
        const res = await fetch(new URL(p, base).href, { method: 'HEAD', cache: 'no-store' })
        if (res.ok) tags[p] = res.headers.get('etag') || res.headers.get('last-modified') || String(res.headers.get('content-length') || '')
      } catch {}
    }))
    const keys = Object.keys(tags).sort()
    const gen = hash(html + '|' + keys.map((k) => k + ':' + tags[k]).join('|'))
    const moved = !!prev.gen && Object.keys(prev.tags || {}).length > 0 && prev.gen !== gen
    await writeMeta('__audit', { gen, tags, ts: Date.now() })
    if (moved) {
      const ks = await caches.keys()
      await Promise.all(ks.filter((k) => k.indexOf('qlms-shell-') === 0 || k.indexOf('qlms-assets-') === 0).map((k) => caches.delete(k)))
    }
  } catch {}
}
// Every cache handle is opened through these, so a request that arrives while the deploy fingerprint is
// still being read waits for the right names instead of filling the fallback cache.
const openShell = () => deployReady.then(() => caches.open(SHELL))
const openAssets = () => deployReady.then(() => caches.open(ASSETS))
// Printed edition page images: kept in their own cache so an app update never wipes a downloaded edition.
const PAPER = 'qb-paper-v1'
// Save the page shell at install, so a later open never has to wait for the network (slow LTE used to end on the "no connection" screen).
// A version must be fully usable offline the moment it is installed: the phone may close the app before
// it opens a page again, and the bundles are new filenames (a renamed chunk is a cache miss), so cache the
// whole app here instead of only what happens to get used.
const timed = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), ms))])
const precacheAll = async () => {
  const base = self.registration.scope
  const c = await caches.open(SHELL)
  const a = await caches.open(ASSETS)
  const urls = new Set([base + 'manifest.webmanifest', base + 'icon-192.png', base + 'icon.svg', base + 'mushaf-logo.png', base + 'assets/tafsir/index.json'])
  let shell = ''
  for (const u of [base, base + '?app=mushaf']) {
    try {
      let r = await c.match(u)
      if (!r) { r = await timed(fetch(u, { cache: 'no-store' }), 20000); if (!r.ok) continue; await c.put(u, r.clone()) }
      shell += await r.text()
    } catch { /* offline: next install */ }
  }
  for (const m of shell.matchAll(/assets\/[A-Za-z0-9_.-]+\.(?:js|css)(?:\?[^"'\s>]*)?/g)) urls.add(new URL(m[0], base).href)
  try { const j = await timed(fetch(base + 'assets-list.json', { cache: 'no-store' }), 20000); if (j.ok) for (const f of await j.json()) urls.add(new URL(f, base).href) } catch { /* offline: next install */ }
  for (const u of urls) { try { if (!(await a.match(u))) { const r = await timed(fetch(u, { cache: 'reload' }), 25000); if (r.ok) await a.put(u, r) } } catch { /* offline: next install */ } }
  // Tafsir surah files listed in the index: precache them too, so the page works offline after the very first open.
  // A surah added later is not in this list yet; it is cached on its first online open (see the fetch handler).
  try {
    const ir = await timed(fetch(base + 'assets/tafsir/index.json', { cache: 'no-store' }), 20000)
    if (ir.ok) {
      const idx = await ir.json()
      for (const s of (idx.surahs || [])) {
        if (!s || !s.file) continue
        const u = new URL('assets/tafsir/' + s.file, base).href
        try { if (!(await a.match(new Request(new URL(u).origin + new URL(u).pathname)))) { const r = await timed(fetch(u, { cache: 'reload' }), 25000); if (r.ok) await a.put(new Request(new URL(u).origin + new URL(u).pathname), r) } } catch {}
      }
    }
  } catch { /* offline: next install */ }

}
self.addEventListener('activate', () => { setTimeout(() => { auditAssets() }, 4000) })
// Also check on every start of the worker: a device that opens the app days later still sees a new deploy.
setTimeout(() => { auditAssets() }, 6000)
self.addEventListener('install', (e) => {
  e.waitUntil(deployReady.then(precacheAll).catch(() => {}))
  self.skipWaiting()
})
self.addEventListener('activate', (e) => e.waitUntil(
  deployReady.then(() => caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL && k !== ASSETS && k !== PAPER && k !== META && k !== 'quran-fonts-v1').map((k) => caches.delete(k))))).then(() => self.clients.claim())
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
  // Printed edition (Madinah 1441) page images: cache first, so a page read once works offline for good.
  if (u.pathname.includes('/pages/madinah-1441/')) {
    e.respondWith(caches.open(PAPER).then(async (c) => {
      const hit = await c.match(r); if (hit) return hit
      try { const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res } catch { return Response.error() }
    }))
    return
  }
  // Same-origin images (logos / icons): cache after the first load so the home screen and splash look right offline.
  if (/\.(png|svg|webp)$/.test(u.pathname)) {
    e.respondWith(openAssets().then(async (c) => {
      const hit = await c.match(r); if (hit) return hit
      try { const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res } catch { return Response.error() }
    }))
    return
  }
  // Tafsir data (assets/tafsir/*.json). Keys are by pathname, so a ?v= bump still finds the saved copy.
  // index.json is network-first: a surah added later shows up on the next open, and offline it comes from the cache.
  // Surah files are cache-first with a background refresh: offline they answer at once, and a corrected file lands
  // on the following open without touching this file.
  if (u.pathname.includes('/assets/tafsir/')) {
    e.respondWith((async () => {
      const c = await openAssets()
      const key = new Request(u.origin + u.pathname)
      const offline = () => new Response('{"offline":true}', { status: 503, headers: { 'content-type': 'application/json' } })
      if (/\/index\.json$/.test(u.pathname)) {
        try {
          const res = await fetch(r, { cache: 'no-store' })
          if (res && res.ok) { c.put(key, res.clone()); return res }
        } catch { /* offline */ }
        return (await c.match(key)) || offline()
      }
      const hit = await c.match(key)
      const net = fetch(r).then((res) => { if (res.ok) c.put(key, res.clone()); return res }).catch(() => null)
      if (hit) { e.waitUntil(net.catch(() => {})); return hit }
      return (await net) || offline()
    })())
    return
  }
  if (u.pathname.includes('/assets/')) {
    e.respondWith(openAssets().then(async (c) => {
      const hit = await c.match(r); if (hit) return hit
      const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res
    }))
  } else if (r.mode === 'navigate') {
    // Page shell: show the saved copy at once. In the background fetch the new shell AND the bundles it needs, and only then replace the saved
    // copy, so the next open never waits on the network for a file it does not have (the app reloads itself once for a new version, see main.jsx).
    e.respondWith(openShell().then(async (c) => {
      const hit = await c.match(r)
      // A saved shell is only usable if every bundle it asks for is still in the cache; otherwise it
      // would boot into a dead module fetch and a blank screen. Stale shell -> go to the network.
      let usable = hit
      if (hit) {
        try {
          const t0 = await hit.clone().text()
          const a0 = await caches.open(ASSETS)
          for (const f of new Set(t0.match(/assets\/[A-Za-z0-9_.-]+\.(?:js|css)/g) || [])) {
            const u0 = new URL(f, self.registration.scope).href
            if (!(await a0.match(u0))) { usable = null; break }
          }
        } catch { usable = null }
      }
      const net = fetch(r, { cache: 'no-store' }).then((res) => ({ res, copy: res.clone() }))
      const upd = net.then(async ({ copy }) => {
        if (!copy.ok) return
        const t = await copy.clone().text()
        const a = await caches.open(ASSETS)
        for (const f of new Set(t.match(/assets\/[A-Za-z0-9_.-]+\.(?:js|css)/g) || [])) {
          const u = new URL(f, self.registration.scope).href
          if (!(await a.match(u))) { const x = await fetch(u); if (!x.ok) return; await a.put(u, x) }
        }
        await c.put(r, copy)
      }).catch(() => {})
      e.waitUntil(upd)
      if (usable) return usable
      const slow = new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 15000))
      return Promise.race([net.then((x) => x.res), slow]).catch(async () => (await caches.match(r)) || (await caches.match(self.registration.scope)) || net.then((x) => x.res))
    }))
  }
})
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {} } catch { d = { title: 'تذكير', body: e.data && e.data.text() } }
  const lk = typeof d.link === 'string' ? d.link : ''
  const isCall = lk.startsWith('call:')
  e.waitUntil(self.registration.showNotification(d.title || 'بدران', {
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
