/* qb-editions.js (inlined): which mushaf opens by default, and per-edition saved pages / last position.
 * Runs first, before the app's module reads storage.
 *  - DEFAULT: the original mushaf opens on every fresh start. The printed edition is only on when he
 *    switched to it during the current session (sessionStorage flag set by the toggle's own write).
 *  - PER EDITION: while the printed edition is on, the app's saved-pages list (qf_saved_pages:*) and its
 *    last position (qf_page, qf_pos, qf_posed) are read and written under a key with '@p' appended, so
 *    the two editions never touch each other's. The original keeps the keys it always had. */
/* qb-toast-clean.js (inlined): a database table name must never reach a screen.
 * The app's data layer builds every save confirmation as «تم حفظ <noun>», and for a table it has no
 * Arabic noun for it falls back to the raw table name, so a write to announcement_receipts showed
 * «تم حفظ announcement_receipts» to the teacher. This wraps window.dispatchEvent and rewrites the text
 * of 'app-toast' events before any listener sees them: known tables get their plain Arabic noun, any
 * other snake_case identifier becomes «البيانات» / "data", and nothing shaped like a table name survives. */
(function () {
  try {
    var raw = window.dispatchEvent;
    var AR = { announcement_receipts: 'الخبر', session_students: 'الموعد', student_contacts: 'البيانات',
      messages: 'الرسالة', notifications: 'الإشعار', push_subscriptions: 'الإشعار', login_events: 'الدخول' };
    var EN = { announcement_receipts: 'the news item', messages: 'the message', notifications: 'the notification' };
    function clean(t) {
      if (typeof t !== 'string' || !t) return t;
      var ar = /[\u0600-\u06FF]/.test(t);
      /* database errors name tables too: «for table messages», «relation "public.x"» - scrub first, always */
      t = t.replace(/\b(table|relation)\s+"?[a-z][a-z0-9_]*"?/gi, ar ? 'الجدول' : 'the table');
      var m = t.match(/[a-z][a-z0-9]*(?:_[a-z0-9]+)+/i);
      if (!m) return t;
      var table = m[0].toLowerCase();
      var noun = (ar ? AR[table] : EN[table]) || (ar ? 'البيانات' : 'data');
      var out = t.replace(new RegExp('\\s*' + m[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '');
      out = out.replace(/\s{2,}/g, ' ').trim();
      if (!out || /^تم حفظ$/i.test(out) || /^saved$/i.test(out)) out = (ar ? 'تم حفظ ' : 'Saved ') + noun;
      else if (/^تم (حفظ|إضافة|حذف)$/.test(out)) out = out + ' ' + noun;
      else if (ar && /^تم /.test(out)) out = out + ' ' + noun;
      else if (!ar && /^(added|saved|deleted)$/i.test(out)) out = out + ' ' + noun;
      /* error text from the database also names tables: «for table messages», «relation "public.x"» */
      out = out.replace(/\b(table|relation)\s+"?[a-z][a-z0-9_]*"?/gi, ar ? 'الجدول' : 'the table');
      /* last resort: nothing shaped like a table name leaves this function */
      return out.replace(/\s*[a-z][a-z0-9]*(?:_[a-z0-9]+)+\s*/gi, ' ').replace(/\s{2,}/g, ' ').trim();
    }
    window.dispatchEvent = function (ev) {
      try {
        if (ev && ev.type === 'app-toast' && ev.detail && typeof ev.detail.text === 'string') {
          ev.detail.text = clean(ev.detail.text);
        }
      } catch (e) {}
      return raw.apply(window, arguments);
    };
    window.__qbToastClean = clean;
  } catch (e) { try { console.warn('[qb-toast-clean]', e); } catch (e2) {} }
})();
(function () {
  try {
    var S = Storage.prototype, rawGet = S.getItem, rawSet = S.setItem, rawRem = S.removeItem;
    var ls = window.localStorage;
    function get(k) { try { return rawGet.call(ls, k); } catch (e) { return null; } }
    try {
      if (!window.sessionStorage.getItem('qb_paper_s')) rawSet.call(ls, 'qb_paper', '0');
    } catch (e) {}
    function paperOn() { return get('qb_paper') !== '0'; }
    function mapKey(k) {
      if (typeof k !== 'string') return k;
      if (!paperOn()) return k;
      if (/^qf_saved_pages:/.test(k) || /qf_(page|pos|posed)(?![A-Za-z_])/.test(k)) return k + '@p';
      return k;
    }
    S.getItem = function (k) { return this === ls ? rawGet.call(this, mapKey(k)) : rawGet.call(this, k); };
    S.setItem = function (k, v) {
      if (this === ls && k === 'qb_paper') {
        try { window.sessionStorage.setItem('qb_paper_s', '1'); } catch (e) {}
        var r = rawSet.call(this, k, v);
        try { window.dispatchEvent(new CustomEvent('qf-saved-changed')); } catch (e) {}
        return r;
      }
      return this === ls ? rawSet.call(this, mapKey(k), v) : rawSet.call(this, k, v);
    };
    S.removeItem = function (k) { return this === ls ? rawRem.call(this, mapKey(k)) : rawRem.call(this, k); };
  } catch (e) { try { console.warn('[qb-editions]', e); } catch (e2) {} }
})();
/* qb-ui.js - reader chrome for the printed-edition mushaf.
 * Loaded by index.html after the app. Does three things and touches nothing else:
 *   1. hides the app's bottom bar (التالية / page number / السابقة / حفظ الصفحة) and lets the page take
 *      the whole area below the app's own surah/juz bar. The bar's controls stay in the DOM, only
 *      hidden, so paging and bookmarking keep working.
 *   2. adds a ••• button at the top left that holds the page number and حفظ الصفحة, so both are still
 *      reachable with the bar gone.
 *   3. finger-following paging: dragging sideways moves the page 1:1 with the finger, brings the
 *      neighbouring page in beside it, and on release either completes the turn (past 35% of the
 *      width) or springs back.
 * RTL: the next page comes from the left (drag right), the previous page from the right (drag left),
 * which is how a printed Arabic page turns.
 */
(function () {
  /* ---------- device rows: real version, no automated sessions, academy app counted ----------
   * The app writes one row per install id and day into app_install_visits. Three rules are applied here, to
   * that one write only:
   *  - an automated page (webdriver or a headless user agent) never writes it;
   *  - the version fields carry what the phone's app reports (AndroidApp.version() gives «name|code»); when the
   *    app cannot say, the row stores «unknown» and no code, never a made-up number;
   *  - the academy app (Capacitor shell, no mushaf bridge) writes its own row on every open, once a day, under
   *    the key the admin card reads; the reader's own write for that shell is dropped so a device is not twice. */
  var AUTOMATED = false;
  try { AUTOMATED = navigator.webdriver === true || /Headless/i.test(navigator.userAgent || ''); } catch (e) {}
  function bridgeVersion(win) {
    try {
      if (win.AndroidApp && typeof win.AndroidApp.version === 'function') {
        var p = String(win.AndroidApp.version()).split('|');
        var name = (p[0] || '').trim(), code = parseInt(p[1], 10);
        if (/^\d+\.\d+/.test(name)) return { version: name, code: isNaN(code) ? null : code };
      }
    } catch (e) {}
    return null;
  }
  function isAcademyShell(win) {
    try {
      if (new URLSearchParams(win.location.search).get('app') === 'mushaf') return false;
      if (win.AndroidApp || win.AndroidAudio) return false;
      return !!(win.Capacitor && win.Capacitor.isNativePlatform && win.Capacitor.isNativePlatform());
    } catch (e) { return false; }
  }
  var VISITS_URL = 'https://cepwwgtnfefljgwmrwma.supabase.co/rest/v1/app_install_visits';
  var VISITS_KEY = 'sb_publishable_DMd9EaBCYomsCtVw2Xfv7g_u66hJ01q';
  /* returns the rewritten rows, or null to drop the write */
  function rewriteVisit(bodyText, win) {
    var rows;
    try { rows = JSON.parse(bodyText); } catch (e) { return bodyText; }
    if (!Array.isArray(rows)) return bodyText;
    var bv = bridgeVersion(win), academy = isAcademyShell(win);
    var out = [];
    rows.forEach(function (r) {
      if (!r || typeof r !== 'object') { out.push(r); return; }
      if (academy || r.app === 'academy') return;   /* the academy app's own ping below writes that row */
      r = Object.assign({}, r);
      if (bv) { r.version = bv.version; r.version_code = bv.code; }
      else { r.version = 'unknown'; r.version_code = null; }
      out.push(r);
    });
    return out.length ? JSON.stringify(out) : null;
  }
  function academyPing(win, doFetch, store) {
    try {
      if (AUTOMATED || !isAcademyShell(win) || win.navigator.onLine === false) return false;
      var id = store.getItem('qb_academy_id');
      if (!id) {
        id = (win.crypto && win.crypto.randomUUID) ? win.crypto.randomUUID() : 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
        store.setItem('qb_academy_id', id);
      }
      var day = new Date().toISOString().slice(0, 10);
      if (store.getItem('qb_academy_ping_day') === day) return false;
      store.setItem('qb_academy_ping_day', day);
      doFetch(VISITS_URL, {
        method: 'POST',
        headers: { apikey: VISITS_KEY, Authorization: 'Bearer ' + VISITS_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify([{ install_id: id, version: 'unknown', version_code: null, app: 'academy' }]),
        keepalive: true
      });
      return true;
    } catch (e) { return false; }
  }
  var realFetch = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
  /* A cached answer is only trusted while it still plays. The URLs the app gets back are plain static files
   * (mirrors.quranicaudio.com/everyayah/...), with no signature and no expiry, so the 30-day cache cannot go
   * stale by itself. If one ever stops working (a dead mirror, a moved file), the media error drops that
   * answer and taps play once more, so the app refetches it from the network instead of failing forever. */
  var qbAuLast = null, qbAuRetryAt = 0;
  if (realFetch) {
    window.fetch = function (input, init) {
      try {
        var u = typeof input === 'string' ? input : (input && input.url) || '';
        var m = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        /* The reciter's per-ayah URL list is the same answer every time for a given reciter and surah, and the
         * app throws it away on every reload. Keep it on the device (30 days) and answer from there at once, so a
         * second play needs no network at all, and a weak signal costs nothing. The network copy is still fetched
         * in the background to refresh it, and the downloaded audio on the device is still used before this. */
        if (m === 'POST' && u.indexOf('/functions/v1/qf') >= 0 && init && typeof init.body === 'string') {
          var qb = null;
          try { qb = JSON.parse(init.body); } catch (e) {}
          if (qb && (qb.op === 'audio' || qb.op === 'vaudio') && qb.reciter && qb.chapter) {
            var qk = 'qb_au:' + qb.op + ':' + qb.reciter + ':' + qb.chapter, qc = null;
            try { qc = JSON.parse(window.localStorage.getItem(qk) || 'null'); } catch (e) {}
            if (qc && qc.b && Date.now() - (qc.t || 0) < 2592e6) {
              qbAuLast = qk;
              try { realFetch(input, init).then(function (r) { return r.text(); }).then(function (t) { try { window.localStorage.setItem(qk, JSON.stringify({ t: Date.now(), b: t })); } catch (e) {} }).catch(function () {}); } catch (e) {}
              return Promise.resolve(new Response(qc.b, { status: 200, headers: { 'Content-Type': 'application/json' } }));
            }
            return realFetch(input, init).then(function (r) {
              if (r && r.ok) { try { r.clone().text().then(function (t) { try { window.localStorage.setItem(qk, JSON.stringify({ t: Date.now(), b: t })); } catch (e) {} }).catch(function () {}); } catch (e) {} }
              return r;
            });
          }
        }
        if (m === 'POST' && u.indexOf('app_install_visits') >= 0 && init && typeof init.body === 'string') {
          if (AUTOMATED) return Promise.resolve(new Response(null, { status: 204 }));
          var nb = rewriteVisit(init.body, window);
          if (nb === null) return Promise.resolve(new Response(null, { status: 204 }));
          init = Object.assign({}, init, { body: nb });
          return realFetch(input, init);
        }
      } catch (e) {}
      return realFetch(input, init);
    };
  }
  try {
    document.addEventListener('error', function (e) {
      var t = e.target;
      if (!t || (t.tagName !== 'AUDIO' && t.tagName !== 'VIDEO')) return;
      if (!qbAuLast || Date.now() - qbAuRetryAt < 10000) return;
      var k = qbAuLast; qbAuLast = null; qbAuRetryAt = Date.now();
      try { window.localStorage.removeItem(k); } catch (e2) {}
      setTimeout(function () {
        try {
          var bs = document.querySelectorAll('[data-bar="1"] button');
          for (var i = 0; i < bs.length; i++) {
            var s2 = (bs[i].textContent || '').replace(/\s+/g, ' ').trim();
            if (s2 === '▶ استماع' || s2 === '▶ استكمال') { bs[i].click(); return; }
          }
        } catch (e3) {}
      }, 700);
    }, true);
    document.addEventListener('playing', function (e) {
      var t = e.target;
      if (t && (t.tagName === 'AUDIO' || t.tagName === 'VIDEO')) qbAuLast = null;
    }, true);
  } catch (e) {}
  var TAG = '[qb-ui]';
  /* Finger-following paging is OFF while it is not smooth enough for the phone: he reported the same
   * shake three times, so the app's own swipe pages again for now. The whole drag path stays in this file
   * (buildStage, placeNb, slideTo, finish and the touch takeover below) and comes back by flipping this
   * one flag once the feel is right. With it off every handler returns before it touches the event, so the
   * app receives the untouched gesture: no preventDefault, no stopImmediatePropagation, no window. */
  var DRAG_ON = false;     // finger-following paging
  var DRAG_START = 8;      // px before a press becomes a horizontal drag
  var COMPLETE_AT = 0.35;  // fraction of the width that completes the turn
  var ANIM_MS = 180;

  function narrow() { return window.innerWidth <= 560; }

  var style = document.createElement('style');
  style.id = 'qb-ui-style';
  style.textContent = [
    /* 1. the bottom bar goes; the page keeps the space it used */
    'html:not(.qb-tas) [data-bar="1"][style*="position: fixed"]{display:none !important}',
    '/* tasmee: the app keeps its own bottom bar so «رجوع للمصحف العادي» is reachable */',
    'html:not(.qb-tas) [data-mushaf]{--bbar:0px !important}',
    /* the page sits under the top bar (its height is kept in --mbar) and runs to the bottom edge */
    'html:not(.qb-tas) [data-frame="1"]{top:3px !important;bottom:3px !important;left:0 !important;right:0 !important}',
    /* the app's own top reading bar carries only: surah, ayah, page search, listen, reader.
     * Everything else in it stays in the app, hidden, and is not removed. */
    '[data-bar="1"][style*="position: absolute"]{padding:4px 6px !important;box-shadow:none !important}',
    '[data-bar="1"][style*="position: absolute"]>div:first-child{display:flex !important;flex-wrap:wrap !important;gap:5px !important;align-items:stretch !important}',
    '[data-bar="1"][style*="position: absolute"]>div:first-child::after{content:"";order:4;flex:0 0 100%;height:0}',
    '[data-bar="1"][style*="position: absolute"] select{height:38px !important;font-size:14px !important;padding:0 4px !important;min-width:0 !important;max-width:none !important;width:auto !important;flex:1 1 0 !important;margin:0 !important}',
    '[data-bar="1"][style*="position: absolute"] button{height:38px !important;font-size:14px !important;padding:0 8px !important;min-height:0 !important;white-space:nowrap;margin:0 !important}',
    '[data-bar="1"] .bar2{display:none !important}',
    '[data-bar="1"] button[title="إقلال شريط القراءة"]{display:none !important}',
    '#qb-menubtn{order:0 !important;flex:0 0 auto !important}',
    '[data-bar="1"][style*="position: absolute"] select:not([aria-label="الآية"]){order:1 !important;flex-grow:1.5 !important}',
    '[data-bar="1"][style*="position: absolute"] select[aria-label="الآية"]{order:2 !important}',
    '#qb-pgtop{display:flex;align-items:stretch;order:3 !important;flex:1 1 0 !important;min-width:0 !important;margin:0}',
    '[data-bar="1"][style*="position: absolute"] button[aria-label="القارئ"]{order:5 !important;flex:1 1 0 !important;min-width:0 !important;overflow:hidden;text-overflow:ellipsis}',
    '[data-bar="1"][style*="position: absolute"] button.pri{order:6 !important;flex:1 1 0 !important;min-width:0 !important}',
    /* ⏹ إنهاء belongs with the playback controls in the lower row, not in the top row.
     * The app draws it as the button straight after the play button, so a structural selector places it
     * in the very first paint. No script moves it, so it can never flash in the top row. */
    '[data-bar="1"] button.pri + button:not([aria-label]){order:7 !important;flex:0 0 auto !important;min-width:0 !important}',
    '#qb-pgtop input{width:100%;min-width:0;height:38px;text-align:center;font-size:16px;font-weight:800;border:1px solid #c9c9c9;border-radius:8px;background:#fff;color:#1d1d1d;padding:0;box-sizing:border-box}',
    /* the page-turn footer, copied from the tafsir sheet's own footer: same cream ground, same 1px beige rule,
     * same 44px white pills with a thin beige border, chevron outside the word */
    '#qb-pfoot{position:fixed;left:0;right:0;bottom:0;z-index:65;display:none;align-items:center;gap:6px;padding:8px 8px 10px;background:#fffdf5;border-top:1px solid #e2d6b0;direction:rtl;font-family:inherit}',
    '#qb-pfoot[data-on="1"]{display:flex}',
    '[data-rep] button[data-startrep][data-startrep]{height:56px !important;min-height:56px !important;max-height:56px !important;font-size:21px !important;font-weight:900 !important;padding:0 !important;line-height:56px !important;z-index:2147483001 !important}',
    '#qb-pfoot button{flex:1 1 0;height:44px;min-height:44px;font-size:15px;border-radius:8px;background:#fff;border:1px solid #cbbf9f;color:#1f2937;font-family:inherit;font-weight:400;line-height:1.1}',
    '#qb-pfoot button:disabled{opacity:.4}',
    '#qb-pfoot .qb-pf-num{min-width:92px;text-align:center;font-size:14px;font-weight:700;color:#15803d}',
    'html[data-night="1"] #qb-pfoot{background:#1f1f1f;border-top-color:#3a3a3a}',
    'html[data-night="1"] #qb-pfoot button{background:#2b2b2b;border-color:#4a4a4a;color:#ececec}',
    'html[data-night="1"] #qb-pfoot .qb-pf-num{color:#4ade80}',
    /* 2. the ••• button and its sheet */
    /* 2. the القائمة button (in the top bar) and the drawer */
    '#qb-menubtn{flex:0 0 auto;height:36px;padding:0 10px;border-radius:9px;border:1px solid rgba(107,78,18,.3);background:#15803d;color:#fff;font-weight:800;font-size:14px;cursor:pointer;display:flex;align-items:center;gap:5px}',
    '#qb-scrim{position:fixed;inset:0;z-index:70;background:rgba(0,0,0,.4);display:none}',
    '#qb-sheet{position:fixed;top:0;bottom:0;right:0;z-index:71;width:min(310px,86vw);padding:0;',
    'background:#fdf9ec;border-left:1px solid #c9b98a;box-shadow:-6px 0 18px rgba(0,0,0,.25);',
    'font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;color:#4a3a12;display:none;direction:rtl;overflow:hidden;flex-direction:column}',
    '#qb-scrim[data-open="1"]{display:block}',
    '#qb-sheet[data-open="1"]{display:flex}',
    '#qb-items{display:flex;flex-direction:column;flex:1 1 auto;min-height:0}',
    '#qb-sheet .qb-head{display:flex;align-items:center;justify-content:space-between;padding:8px 16px;background:#8fc9a4;color:#fff;font-weight:800;font-size:16px;flex:0 0 auto}',
    '#qb-sheet .qb-x{background:none;border:0;color:#fff;font-size:22px;cursor:pointer;padding:0 4px}',
    '#qb-sheet .qb-row{display:flex;align-items:center;gap:8px;margin:0;padding:5px 16px;border-bottom:1px solid #eadfb8;flex:0 0 auto}',
    '#qb-sheet .qb-lab{font-size:13px;font-weight:700;opacity:.8;min-width:50px}',
    '#qb-sheet input{width:76px;height:34px;text-align:center;font-size:17px;font-weight:700;',
    'border:1px solid #c9b98a;border-radius:8px;background:#fff;color:#4a3a12}',
    '#qb-sheet .qb-item{display:block;width:100%;text-align:right;padding:0 16px;flex:1 1 0;min-height:36px;max-height:48px;border:0;border-bottom:1px solid #eadfb8;background:transparent;color:#4a3a12;font-weight:700;font-size:14.5px;cursor:pointer;font-family:inherit;flex-shrink:0;line-height:1.1}',
    '#qb-sheet .qb-item:active{background:#f1e6c0}',
    '#qb-sheet #qb-bm{flex:0 0 auto;height:42px}',
    '#qb-sheet .qb-of{font-size:11px;opacity:.75}',
    /* 3. the drag layer */
    '[data-zoom="1"][data-qbdrag="1"]{cursor:grabbing}',
    '[data-zoom="1"]{touch-action:none}'
  ].join('');

  function host() { return document.querySelector('[data-mushaf="1"]'); }
  function zoom() { return document.querySelector('[data-zoom="1"]'); }
  function paper() { var z = zoom(); return z ? z.querySelector('[data-paper]') : null; }
  function barBtn(label) {
    var b = document.querySelectorAll('[data-bar="1"] button');
    for (var i = 0; i < b.length; i++) if ((b[i].textContent || '').indexOf(label) >= 0) return b[i];
    return null;
  }
  function pageInput() { return document.querySelector('input[aria-label="رقم الصفحة"]'); }
  function curPage() {
    var i = pageInput();
    var v = i ? parseInt(String(i.value).replace(/[^\d]/g, ''), 10) : NaN;
    if (!isNaN(v) && v > 0) return v;
    var p = paper();
    var m = p && /p(\d+)\.webp/.exec(p.getAttribute('src') || '');
    return m ? parseInt(m[1], 10) : NaN;
  }
  function pageSrc(n) {
    var p = paper();
    if (!p) return '';
    return (p.getAttribute('src') || '').replace(/p\d+\.webp/, 'p' + String(n).padStart(3, '0') + '.webp');
  }

  /* ---------- the القائمة drawer ---------- */
  function drawerOpen(v) {
    var sh = document.getElementById('qb-sheet'), sc = document.getElementById('qb-scrim');
    if (!sh) return;
    if (v) { buildItems(); syncSheet(); }
    sh.setAttribute('data-open', v ? '1' : '0');
    if (sc) sc.setAttribute('data-open', v ? '1' : '0');
  }
  /* the app's own controls that live in the hidden second row (and, in tasmee', the way back) */
  function appEntries() {
    var out = [], seen = {};
    var rows = document.querySelectorAll('[data-bar="1"] .bar2 button');
    var foot = document.querySelectorAll('[data-bar="1"][style*="position: fixed"] button');
    function add(b) {
      var t = (b.innerText || b.textContent || '').replace(/\s+/g, ' ').trim();
      if (!t || t === '⋯' && false) return;
      if (/^(السابقة|التالية|حفظ الصفحة)/.test(t) || /حفظ الصفحة/.test(t)) return;
      var k = t; if (seen[k]) return; seen[k] = 1;
      out.push({ label: t, el: b });
    }
    if (!footBack()) {
      if (typeof window.__qbToggle === 'function') out.push({ label: '📖 الطبعة / الخط', fn: function () { window.__qbToggle(); } });
      if (typeof window.__qbAll === 'function') out.push({ label: '⬇ تحميل الطبعة كاملة', keep: true, fn: function (btn) { window.__qbAll(btn); } });
      out.forEach(function (o) { seen[o.label] = 1; });
    }
    for (var i = 0; i < rows.length; i++) add(rows[i]);
    out.sort(function (a, b) { return (/دعاء ختم/.test(a.label) ? 1 : 0) - (/دعاء ختم/.test(b.label) ? 1 : 0); });
    for (var j = 0; j < foot.length; j++) if ((foot[j].textContent || '').indexOf('رجوع للمصحف العادي') >= 0) add(foot[j]);
    return out;
  }
  function buildItems() {
    var box = document.getElementById('qb-items');
    if (!box) return;
    box.innerHTML = '';
    appEntries().forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'qb-item'; b.textContent = it.label;
      b.addEventListener('click', function () {
        if (it.keep) { try { it.fn(b); } catch (e) { console.warn(TAG, 'entry failed', it.label); } return; }
        drawerOpen(false);
        setTimeout(function () { try { if (it.fn) it.fn(); else it.el.click(); } catch (e) { console.warn(TAG, 'entry failed', it.label); } }, 60);
      });
      box.appendChild(b);
    });
  }
  function buildSheet() {
    if (document.getElementById('qb-sheet')) return;
    var sc = document.createElement('div');
    sc.id = 'qb-scrim';
    var sheet = document.createElement('div');
    sheet.id = 'qb-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.innerHTML =
      '<div class="qb-head"><span>القائمة</span><button type="button" class="qb-x" aria-label="إغلاق">✕</button></div>' +
      '<div class="qb-row"><span class="qb-lab">الصفحة</span>' +
      '<input id="qb-page" inputmode="numeric" pattern="[0-9]*" aria-label="رقم الصفحة">' +
      '<span class="qb-of" id="qb-of"></span></div>' +
      '<button type="button" class="qb-item" id="qb-bm">🔖 حفظ الصفحة</button>' +
      '<div id="qb-items"></div>';
    document.body.appendChild(sc);
    document.body.appendChild(sheet);
    sc.addEventListener('click', function () { drawerOpen(false); });
    sheet.querySelector('.qb-x').addEventListener('click', function () { drawerOpen(false); });
    document.getElementById('qb-bm').addEventListener('click', function () {
      var b = barBtn('حفظ الصفحة') || document.querySelector('[data-bar="1"][aria-label="حفظ الصفحة"]');
      drawerOpen(false);
      if (b) b.click();
      else console.warn(TAG, 'bookmark control not found');
    });
    var inp = document.getElementById('qb-page');
    function go() {
      var n = parseInt(String(inp.value).replace(/[^\d]/g, ''), 10);
      if (isNaN(n) || n < 1) return;
      goPage(n);
      drawerOpen(false);
    }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    inp.addEventListener('change', go);
    syncSheet();
  }
  function syncSheet() {
    var inp = document.getElementById('qb-page');
    if (!inp) return;
    var p = curPage();
    if (document.activeElement !== inp && !isNaN(p)) inp.value = String(p);
    var of = document.getElementById('qb-of');
    if (of) {
      var t = document.querySelector('[data-bar="1"] div[style*="font-size: 11px"]');
      of.textContent = t ? (t.textContent || '').trim() : '';
    }
  }

  /* ---------- finger-following paging ----------
   * The page image is larger than the crop window (the crop is a box inside the scan), so translating the
   * image itself would slide its margin, ornaments and all, into view. Instead the drag builds its own
   * window: a clipped div the size of the crop rect, holding a copy of the current page and a copy of the
   * neighbouring page beside it, and moves those two 1:1 with the finger. The real page is hidden while
   * the window is up and restored on release.
   */
  var drag = null;
  function rectOf(z) {
    var cp = z.style.clipPath || '';
    /* CSS lets inset() take one to four values: inset(71.89px 0px 64.57px) is top 71.89, sides 0,
     * bottom 64.57. Only the four-value form used to be read, so that shorthand fell back to the whole
     * zoom box: the drag window came out 137px taller than the page box and the page under the finger sat
     * 72px below the window's top edge. The incoming page was then staged against the window's top edge
     * and so looked higher than the page it was replacing, dropping into place when the turn settled. */
    var mi = /inset\(([^)]*)\)/.exec(cp);
    var W = z.clientWidth, H = z.clientHeight;
    if (!mi) return { x: 0, y: 0, w: W, h: H };
    function px(tok, base) {
      if (!tok) return 0;
      var v = parseFloat(tok);
      if (!isFinite(v)) return 0;
      return tok.indexOf('%') >= 0 ? v * base / 100 : v;
    }
    var tk = mi[1].match(/-?[\d.]+(?:px|%)?/g) || [];
    var t = 0, r = 0, b = 0, l = 0;
    if (tk.length === 1) { t = b = px(tk[0], H); r = l = px(tk[0], W); }
    else if (tk.length === 2) { t = b = px(tk[0], H); r = l = px(tk[1], W); }
    else if (tk.length === 3) { t = px(tk[0], H); r = l = px(tk[1], W); b = px(tk[2], H); }
    else if (tk.length >= 4) { t = px(tk[0], H); r = px(tk[1], W); b = px(tk[2], H); l = px(tk[3], W); }
    else return { x: 0, y: 0, w: W, h: H };
    var w = W - l - r, h = H - t - b;
    if (!(w > 0 && h > 0)) return { x: 0, y: 0, w: W, h: H };
    return { x: l, y: t, w: w, h: h };
  }
  function stageImg(p, r, src, off) {
    var g = document.createElement('img');
    g.src = src;
    g.setAttribute('data-qbslide', '1');
    // translate3d + will-change put each page on its own compositor layer, so a drag frame only moves
    // layers instead of repainting two full-page images.
    g.style.cssText = 'position:absolute;object-fit:fill;max-width:none;max-height:none;' +
      'will-change:transform;backface-visibility:hidden;transform:translate3d(0,0,0);' +
      'left:' + ((parseFloat(p.style.left) || 0) - r.x + off) + 'px;' +
      'top:' + ((parseFloat(p.style.top) || 0) - r.y) + 'px;' +
      'width:' + (p.style.width || '0') + ';height:' + (p.style.height || '0');
    return g;
  }
  function buildStage(dir) {
    var z = zoom(), p = paper();
    if (!z || !p) return null;
    var r = rectOf(z);
    var zb = z.getBoundingClientRect();
    var st = document.createElement('div');
    st.setAttribute('data-qbstage', '1');
    // fixed to the viewport rather than parented to the page host: the fit re-hides every child of the
    // host on each tick, which would blank the drag window mid-gesture.
    st.style.cssText = 'position:fixed;overflow:hidden;pointer-events:none;z-index:65;background:#fff;' +
      'left:' + (zb.left + r.x) + 'px;top:' + (zb.top + r.y) + 'px;width:' + r.w + 'px;height:' + r.h + 'px';
    var cur = stageImg(p, r, p.getAttribute('src'), 0);
    var nb = stageImg(p, r, dir > 0 ? drag.m.srcNext : drag.m.srcPrev, dir > 0 ? -r.w : r.w);
    placeNb(nb, dir);
    placeCur(cur, p);
    st.appendChild(nb);
    st.appendChild(cur);
    // carry the fit's paper-coloured side masks across, so a hair of the margin ornament stays hidden
    var mk = z.querySelectorAll('[data-qbmask]');
    for (var i = 0; i < mk.length; i++) {
      var c = document.createElement('div');
      c.style.cssText = 'position:absolute;background:#fff;pointer-events:none;z-index:2;' +
        'left:' + ((parseFloat(mk[i].style.left) || 0) - r.x) + 'px;' +
        'top:' + ((parseFloat(mk[i].style.top) || 0) - r.y) + 'px;' +
        'width:' + mk[i].style.width + ';height:' + mk[i].style.height;
      st.appendChild(c);
    }
    document.body.appendChild(st);
    return { el: st, cur: cur, nb: nb, rect: r };
  }
  /* Crop box for any page image, computed the same way the fit does it (green frame plus the pads that
   * keep the page's header row and page-number strip). The neighbour needs its own box: the printed frame
   * sits at a different offset inside the scan on some pages, and cropping with the wrong box slides that
   * page's margin ornament into the drag window. */
  var mcache = {};
  function measureCrop(src, cb) {
    if (!src) return cb(null);
    if (mcache[src]) return cb(mcache[src]);
    var im = new Image();
    im.onload = function () {
      try {
        var k = Math.min(1, 320 / im.naturalWidth);
        var w = Math.max(80, Math.round(im.naturalWidth * k)), h = Math.max(80, Math.round(im.naturalHeight * k));
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var ctx = c.getContext('2d'); ctx.drawImage(im, 0, 0, w, h);
        var d = ctx.getImageData(0, 0, w, h).data;
        function isG(x, y) { var i = (y * w + x) * 4; return d[i + 1] > d[i] + 8 && d[i + 1] > d[i + 2] + 8 && d[i + 1] > 90 && d[i + 1] < 250; }
        function colFrac(x) { var n = 0, t = 0; for (var y = Math.round(h * 0.12); y < h * 0.88; y += 2) { t++; if (isG(x, y)) n++; } return n / t; }
        var gl = -1, gr = -1, x;
        for (x = 0; x < w; x++) if (colFrac(x) > 0.5) { gl = x; break; }
        for (x = w - 1; x >= 0; x--) if (colFrac(x) > 0.5) { gr = x; break; }
        if (gl < 0 || gr <= gl) { mcache[src] = null; return cb(null); }
        var runS = -1, runE = -1, bS = -1, bE = -1, y, kk, ahead;
        for (y = 0; y < h; y++) {
          if (isG(gl, y) || isG(gl + 1, y)) { if (runS < 0) runS = y; runE = y; }
          else if (runS >= 0) {
            ahead = false;
            for (kk = 1; kk <= 3 && y + kk < h; kk++) if (isG(gl, y + kk) || isG(gl + 1, y + kk)) { ahead = true; break; }
            if (!ahead) { if ((runE - runS) > (bE - bS)) { bS = runS; bE = runE; } runS = -1; runE = -1; }
          }
        }
        if (runS >= 0 && (runE - runS) > (bE - bS)) { bS = runS; bE = runE; }
        if (bS < 0 || bE <= bS) { mcache[src] = null; return cb(null); }
        var fh = bE - bS + 1, fw = gr - gl + 1;
        if (fw < w * 0.75 || fh < h * 0.75) { mcache[src] = null; return cb(null); }
        var padT = Math.max(2, Math.round(fh * 0.050)), padB = Math.max(2, Math.round(fh * 0.046));
        // frame-relative and unclamped, exactly as the fit measures it, so both pages in the drag window
        // share one vertical origin and nothing moves when the turn settles
        mcache[src] = { w: w, h: h, l: gl, t: bS - padT, r: w - 1 - gr, b: Math.max(0, h - 1 - bE - padB) };
        cb(mcache[src]);
      } catch (err) { mcache[src] = null; cb(null); }
    };
    im.onerror = function () { mcache[src] = null; cb(null); };
    im.src = src;
  }

  /* The printed frame sits at a different offset inside the scan on some pages, so the neighbouring page
   * has to be cropped with its own box; otherwise its margin and hizb ornament slide into the drag window. */
  /* Clip a copy to its own crop box. Belt and braces with the position: even if a page's frame sits at a
   * different offset, its margin (and any hizb ornament in it) can never paint inside the drag window. */
  function clipTo(el, m, s) {
    if (!m) return;
    el.style.clipPath = 'inset(' + (m.t * s).toFixed(2) + 'px ' + (m.r * s).toFixed(2) + 'px ' +
      (m.b * s).toFixed(2) + 'px ' + (m.l * s).toFixed(2) + 'px)';
  }
  function scaleOf(p, m) {
    var cur = mcache[p.getAttribute('src') || ''];
    var base = cur || m;
    if (!base) return 0;
    return (parseFloat(p.style.width) || 0) / base.w;
  }
  function placeCur(cur, p) {
    measureCrop(p.getAttribute('src') || '', function (m) {
      if (!drag || !drag.stage || drag.stage.cur !== cur || !m) return;
      var s = scaleOf(p, m);
      if (s) clipTo(cur, m, s);
    });
  }
  function placeNb(nb, dir) {
    if (!drag || !drag.stage || !nb) return;
    var p = paper(), src = nb.getAttribute('src');
    if (!p) return;
    measureCrop(src, function (m) {
      if (!drag || !drag.stage || drag.stage.nb !== nb) return;
      var s = scaleOf(p, m);
      if (!isFinite(s) || !s) return;
      var off = dir > 0 ? -drag.stage.rect.w : drag.stage.rect.w;
      if (m) {
        nb.style.left = (off - m.l * s) + 'px';
        nb.style.top = (-m.t * s) + 'px';
        nb.style.width = (m.w * s) + 'px';
        nb.style.height = (m.h * s) + 'px';
        clipTo(nb, m, s);
      }
    });
  }
  function clearDrag() {
    if (!drag) return;
    if (drag.stage && drag.stage.el.parentNode) drag.stage.el.parentNode.removeChild(drag.stage.el);
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    var p = paper();
    if (p) { p.style.visibility = ''; p.style.transition = ''; }
    if (drag.hidden && drag.hidden !== p) { drag.hidden.style.visibility = ''; drag.hidden.style.transition = ''; }
    var z = zoom();
    if (z) z.removeAttribute('data-qbdrag');
    drag = null;
  }
  /* One write per frame, not one per touch event: a phone can deliver two or three touchmoves inside a
   * single frame, and writing the transform on each of them invalidates the layers again and again for a
   * frame that is only painted once. The latest position is kept and applied in the next frame. */
  var rafId = 0, pendDx = 0;
  function applyDx() {
    if (!drag || !drag.stage) return;
    var t = 'translate3d(' + pendDx + 'px,0,0)';
    drag.stage.cur.style.transform = t;
    drag.stage.nb.style.transform = t;
  }
  function slideTo(dx) {
    pendDx = dx;
    if (rafId) return;
    rafId = requestAnimationFrame(function () { rafId = 0; applyDx(); });
  }
  function flushDx(dx) {
    if (typeof dx === 'number') pendDx = dx;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    applyDx();
  }
  function beginDrag(e) {
    var z = zoom(), p = paper();
    if (!z || !p) return false;
    var page = curPage();
    if (isNaN(page)) return false;
    var src = p.getAttribute('src') || '';
    drag = {
      x0: e.clientX, y0: e.clientY, active: false, dir: 0, width: z.clientWidth, stage: null,
      m: {
        srcNext: src.replace(/p\d+\.webp/, 'p' + String(page + 1).padStart(3, '0') + '.webp'),
        srcPrev: src.replace(/p\d+\.webp/, 'p' + String(page - 1).padStart(3, '0') + '.webp')
      }
    };
    z.setAttribute('data-qbdrag', '1');
    return true;
  }
  function onDown(e) {
    if (!DRAG_ON) return;
    if (!narrow()) return;
    if (e.pointerType !== 'mouse') return;   // touch is handled from touch events, see bind()
    if (e.button !== 0) return;
    var sheet = document.getElementById('qb-sheet');
    if (sheet && sheet.getAttribute('data-open') === '1') return;
    if (drag && drag.active) return;
    clearDrag();
    beginDrag(e);
  }
  function startWindow(dx) {
    drag.active = true;
    drag.dir = dx > 0 ? 1 : -1;
    drag.stage = buildStage(drag.dir);
    var p = paper();
    if (drag.stage && p) { drag.hidden = p; p.style.visibility = 'hidden'; placeNb(drag.stage.nb, drag.dir); }
  }
  function updateDrag(dx) {
    // RTL: drag right -> next page from the left, drag left -> previous. Keep the direction sticky for the
    // first few pixels so a wobbling finger cannot swap the neighbour back and forth under itself.
    var d = dx > 0 ? 1 : -1;
    if (drag.dir && d !== drag.dir && Math.abs(dx) < DRAG_START * 2) d = drag.dir;
    drag.dir = d;
    if (drag.stage && drag.stage.nb.getAttribute('src').indexOf(d > 0 ? drag.m.srcNext : drag.m.srcPrev) < 0) {
      drag.stage.nb.src = d > 0 ? drag.m.srcNext : drag.m.srcPrev;
      placeNb(drag.stage.nb, d);
    }
    slideTo(Math.round(dx));
  }
  function moveTo2(x, y) {
    if (!drag) return false;
    var dx = x - drag.x0, dy = y - drag.y0;
    if (!drag.active) {
      if (Math.abs(dx) < DRAG_START && Math.abs(dy) < DRAG_START) return false;
      if (Math.abs(dx) <= Math.abs(dy) * 1.2) { clearDrag(); return false; }  // vertical: leave it to the app
      startWindow(dx);
    }
    updateDrag(dx);
    return true;
  }
  function onMove(e) {
    if (!drag || drag.done || e.pointerType !== 'mouse') return;
    if (moveTo2(e.clientX, e.clientY) && e.cancelable) e.preventDefault();
  }
  /* Release. The old path tore the window down 20ms after a 180ms transition and re-rendered the page in
   * the same tick, so the app's full re-measure landed on the frame the animation ended: the jerk he sees
   * as the turn settles. Now the window stays up until the app has actually painted the new page, and the
   * swap happens underneath it, so nothing is ever shown half-rendered. */
  function finish(complete) {
    if (!drag || !drag.stage) { clearDrag(); return; }
    var st = drag.stage, w = st.rect.w;
    var dx = complete ? (drag.dir > 0 ? w : -w) : 0;
    var dir = drag.dir;
    drag.done = true;   // a stray move during the settle must not fight the animation
    st.cur.style.transition = 'transform ' + ANIM_MS + 'ms ease-out';
    st.nb.style.transition = 'transform ' + ANIM_MS + 'ms ease-out';
    flushDx(dx);
    var swapped = false;
    function swap() {
      if (swapped) return;
      swapped = true;
      if (!complete) { clearDrag(); return; }
      var b = barBtn(dir > 0 ? 'التالية' : 'السابقة');
      if (!b) { clearDrag(); return; }
      var p0 = paper(), src0 = (p0 && p0.getAttribute('src')) || '';
      b.click();
      var t0 = Date.now();
      (function poll() {
        var q = paper(), src1 = (q && q.getAttribute('src')) || '';
        if ((src1 && src1 !== src0 && q.complete) || Date.now() - t0 > 280) { clearDrag(); return; }
        requestAnimationFrame(poll);
      })();
    }
    var onEnd = function () { st.el.removeEventListener('transitionend', onEnd); swap(); };
    st.el.addEventListener('transitionend', onEnd);
    setTimeout(function () { st.el.removeEventListener('transitionend', onEnd); swap(); }, ANIM_MS + 90);
  }
  function onUp(e) {
    if (!drag) return;
    if (!drag.active) { clearDrag(); return; }
    var dx = e.clientX - drag.x0;
    finish(Math.abs(dx) >= drag.stage.rect.w * COMPLETE_AT);
  }
  function onCancel() { if (drag && drag.active) finish(false); else clearDrag(); }

  /* The reader already turns pages on its own touch swipe. Driving the drag from pointer events let both run:
   * the app paged underneath while our window slid, which is the shake he sees. The gesture is now taken over
   * in the capture phase and stopped there, so the app never sees a horizontal drag; a vertical one and any
   * pinch are passed through untouched.
   */
  function touchXY(t) { return t ? { x: t.clientX, y: t.clientY } : null; }
  function inHost(el) {
    while (el) { if (el.getAttribute && el.getAttribute('data-zoom') === '1') return true; el = el.parentNode; }
    return false;
  }
  function onTouchStart(e) {
    if (!DRAG_ON || !narrow()) return;
    if (e.touches.length !== 1 || !inHost(e.target)) { if (drag && !drag.active) clearDrag(); return; }
    var sheet = document.getElementById('qb-sheet');
    if (sheet && sheet.getAttribute('data-open') === '1') return;
    if (drag && drag.active) return;
    clearDrag();
    var p = touchXY(e.touches[0]);
    if (p) beginDrag({ clientX: p.x, clientY: p.y });
  }
  function onTouchMove(e) {
    if (!drag || drag.done) return;
    if (e.touches.length !== 1) { if (drag.active) finish(false); else clearDrag(); return; }
    var p = touchXY(e.touches[0]);
    if (!p) return;
    if (moveTo2(p.x, p.y)) {
      if (e.cancelable) e.preventDefault();
      e.stopImmediatePropagation();   // the app's own swipe must not page underneath the drag
    }
  }
  function onTouchEnd(e) {
    if (!drag) return;
    if (!drag.active) { clearDrag(); return; }
    var p = touchXY(e.changedTouches && e.changedTouches[0]);
    var dx = p ? p.x - drag.x0 : 0;
    if (e.cancelable) e.preventDefault();
    e.stopImmediatePropagation();
    finish(Math.abs(dx) >= drag.stage.rect.w * COMPLETE_AT);
  }
  function bind() {
    var h = host();
    if (!h) return false;
    if (h.getAttribute('data-qbui') === '1') return true;
    h.setAttribute('data-qbui', '1');
    h.addEventListener('pointerdown', onDown, { passive: true });
    h.addEventListener('pointermove', onMove, { passive: false });
    h.addEventListener('pointerup', onUp, { passive: true });
    h.addEventListener('pointercancel', onCancel, { passive: true });
    document.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
    document.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
    document.addEventListener('touchend', onTouchEnd, { capture: true, passive: false });
    document.addEventListener('touchcancel', function (e) { if (drag && drag.active) { e.stopImmediatePropagation(); finish(false); } }, { capture: true, passive: true });
    return true;
  }


  /* ---------- the top bar: surah, ayah, page search, listen, reader ----------
   * These are the app's own controls (its top reading bar). The app opens that bar by a tap on the page and
   * a second tap closes it; here it is kept open. The page search is the one control the app only has in
   * the hidden bottom bar, so a field is added to the top row that drives the app's own page input. */
  var lastOpen = 0, autoDone = false;
  function topBar() { return document.querySelector('[data-bar="1"][style*="position: absolute"]'); }
  function footBack() {
    var b = document.querySelectorAll('[data-bar="1"][style*="position: fixed"] button');
    for (var i = 0; i < b.length; i++) if ((b[i].textContent || '').indexOf('رجوع للمصحف العادي') >= 0) return true;
    return false;
  }
  function openTop() {
    var z = zoom();
    if (!z || Date.now() - lastOpen < 350) return;
    lastOpen = Date.now();
    var r = z.getBoundingClientRect();
    var x = r.left + r.width / 2, y = r.top + r.height / 2;
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(function (t) {
      z.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window }));
    });
  }
  var MAXP = 604;   /* last printed page */
  function goPage(n) {
    if (isNaN(n) || n < 1) return;
    var i = pageInput();
    if (!i) return;
    i.value = String(n);
    i.dispatchEvent(new Event('input', { bubbles: true }));
    i.dispatchEvent(new Event('change', { bubbles: true }));
    i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
    i.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
    i.blur();
  }
  /* ---------- page-turn footer (Main, from his screenshot of the tafsir sheet) ----------
   * «‹ السابقة» and «التالية ›» with «صفحة N» between them, on the tafsir sheet's own cream footer. It is tied to
   * the top bar: one tap hides the bar and the footer together, so nothing is ever left sitting on the page text,
   * and it only appears while the mushaf page itself is on screen. */
  var PF_LAST = 604;
  function buildFoot() {
    if (document.getElementById('qb-pfoot')) return;
    var d = document.createElement('div');
    d.id = 'qb-pfoot';
    d.setAttribute('data-on', '0');
    d.innerHTML = '<button type="button" data-pf="prev">\u2039 السابقة</button>' +
      '<span class="qb-pf-num" id="qb-pf-num">صفحة</span>' +
      '<button type="button" data-pf="next">التالية \u203a</button>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      var b2 = e.target && e.target.closest ? e.target.closest('button[data-pf]') : null;
      if (!b2 || b2.disabled) return;
      var p = curPage();
      if (isNaN(p)) return;
      var dir = b2.getAttribute('data-pf') === 'prev' ? -1 : 1;
      /* turn with the app's own buttons when they are there: goPage() drives the bar's page box, and the bar is
       * hidden most of the time while he reads */
      var lbl = dir < 0 ? 'السابقة' : 'التالية';
      var bs = document.querySelectorAll('[data-bar="1"] button'), done = false;
      for (var i = 0; i < bs.length; i++) {
        if ((bs[i].textContent || '').replace(/\s+/g, ' ').trim() === lbl) { bs[i].click(); done = true; break; }
      }
      if (!done) {
        var n = p + dir;
        if (n < 1 || n > PF_LAST) return;
        goPage(n);
      }
    });
  }
  /* ---------- «عايزها كأنها صفحة ثابتة بالظبط» ----------
   * The app lays the page out for the container it finds at render time, so anything that changes the visible
   * height (keyboard, the top bar, the footer, a resize) re-fits the text. Here the first layout is captured once
   * and then frozen: the frame keeps that height, the page keeps that layout size, and the only thing that ever
   * changes afterwards is one transform scale that follows the width. Anything that overlaps simply covers it. */
  var QB_W0 = 0, QB_H0 = 0, QB_FH = 0, qbLockH = 0;
  function qbPinPage() {
    try {
      var z = zoom(), fr = document.querySelector('[data-frame="1"]');
      if (!z || !fr) return;
      var zr = z.getBoundingClientRect();
      if (!QB_W0) {
        if (zr.height < 120) return;
        /* the app lays the text out once, at mount, from the viewport width, and never re-fits: pinning its box
         * to a reference width from outside only breaks the wrap, so the device's own first layout is the
         * reference and everything after it is a scale */
        QB_W0 = Math.round(zr.width);
        QB_H0 = Math.round(zr.height);
        QB_FH = Math.round(fr.getBoundingClientRect().height);
        qbLockH = QB_FH;
      }
      fr.style.setProperty('height', QB_FH + 'px', 'important');
      fr.style.setProperty('bottom', 'auto', 'important');
      var availW = fr.clientWidth || fr.getBoundingClientRect().width;
      var off = z.offsetTop || 0;
      /* The reading bar is drawn over the top of the frame. Reserve its height so the page starts *under* the
       * bar instead of behind it (his report: the bar covered the page's first line). With the bar collapsed or
       * absent its height is 0 and bandTop === off, which is exactly the old behaviour. */
      var barH = 0;
      try {
        var bar = document.querySelector('[data-bar="1"]');
        if (bar) {
          var br = bar.getBoundingClientRect();
          if (br.height > 4) barH = Math.max(0, Math.round(br.bottom - fr.getBoundingClientRect().top));
        }
      } catch (e8) {}
      var bandTop = Math.max(off, barH);
      var availH = QB_FH - bandTop;
      if (!(availH > 100)) { bandTop = off; availH = QB_FH - off; }
      if (!(availH > 100)) availH = QB_FH;
      /* one scale, the smaller of the two fits, centred: a wider or shorter phone letterboxes the page instead of
       * re-laying it out, and the keyboard (which cannot change QB_FH) can only cover it */
      var sc = Math.min(availW / QB_W0, availH / QB_H0);
      if (!(sc > 0.2 && sc < 4)) sc = 1;
      var tx = (availW - QB_W0 * sc) / 2, ty = (bandTop - off) + (availH - QB_H0 * sc) / 2;
      /* the page's own box is left to the app: it re-fits each page (a page that opens a surah carries a banner
       * and has 19px less room), and the frozen frame height is what stops the keyboard, the bar or the footer
       * from changing that fit. Pinning the box height here made twelve pages spill their last line. */
      z.style.removeProperty('height');
      z.style.setProperty('transform-origin', '0 0', 'important');
      z.style.setProperty('transform', 'translate(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px) scale(' + sc.toFixed(5) + ')', 'important');
    } catch (e) {}
  }
  function qbPageLock(on) {
    try {
      var fr = document.querySelector('[data-frame="1"]');
      if (!fr) return;
      if (on) {
        qbLockH = Math.round(fr.getBoundingClientRect().height);
        fr.style.setProperty('height', qbLockH + 'px', 'important');
        fr.style.setProperty('bottom', 'auto', 'important');
      } else {
        qbLockH = 0;
        fr.style.removeProperty('height');
        fr.style.removeProperty('bottom');
      }
    } catch (e) {}
  }
  /* the Settings screen is drawn inside the reader's pager, so the page-turn footer used to sit on top of it
   * showing a page number that means nothing there. Recognise the screen by its own header and leave the
   * footer off: nothing fixed over the settings content. */
  /* The page-turn footer belongs to the mushaf page and the tafsir sheet only. Every other screen inside the
   * reader (settings, downloads, reminders, plan, sources, paper, saved pages, about, dua, menu) draws its own
   * header near the top; while one of those headers is on screen the footer is switched off. Titles are compared
   * without emoji or spaces, so a header drawn as text plus icon still matches. */
  var OTHER_SCREENS = ['الإعدادات','التحميلات','التذكير','الخطة','المصادر','الطبعة','الصفحات المحفوظة','عن الأكاديمية','دعاء ختم القرآن','المزيد','القائمة','التفسير الصوتي','شارك تؤجر'];
  function otherScreen() {
    try {
      var els = document.querySelectorAll('span,button,b,h1,h2,h3,div');
      for (var i2 = 0; i2 < els.length; i2++) {
        var e = els[i2];
        if (e.childElementCount > 2) continue;
        var txt = (e.textContent || '').replace(/[\u2600-\u27BF\uFE0F\u200D\uD83C-\uDBFF\uDC00-\uDFFF]/g, '').replace(/\s+/g, ' ').trim();
        if (!txt || txt.length > 24) continue;
        for (var j2 = 0; j2 < OTHER_SCREENS.length; j2++) {
          if (txt === OTHER_SCREENS[j2]) {
            var r = e.getBoundingClientRect();
            if (r.width > 10 && r.height > 10 && r.top < 260) return true;
          }
        }
      }
    } catch (e1) {}
    return false;
  }
  function settingsScreen() { return otherScreen(); }
  /* «صفحة واحدة دايماً على الموبايل»: the reader can come up showing two pages side by side on a phone.
   * On a narrow screen, when the page-pair toggle reports that two pages are showing, tap it once back to a
   * single page. Runs at most once per load, only on narrow screens, and only touches that one button. */
  var ONE_PAGE_DONE = false;
  function onePageOnPhone() {
    if (ONE_PAGE_DONE) return;
    try {
      if (!narrow()) return;
      var bs = document.querySelectorAll('button');
      for (var i = 0; i < bs.length; i++) {
        var txt = (bs[i].textContent || '').replace(/\s+/g, ' ').trim();
        if (txt === '\uD83D\uDCC4 \u0635\u0641\u062D\u0629 \u0648\u0627\u062D\u062F\u0629') {
          ONE_PAGE_DONE = true;
          bs[i].click();
          return;
        }
      }
    } catch (e) {}
  }
  function syncFoot() {
    onePageOnPhone();
    var d = document.getElementById('qb-pfoot');
    if (!d) return;
    var z = zoom();
    var pageShown = !!(z && z.getBoundingClientRect().height > 100);
    /* «خليهم ثابتين»: the footer stays put, and the page box is lifted to end above it (63px of footer), so the
     * footer never sits on a line of the page. The frame's own inline inset wins over a stylesheet rule, so this
     * is set inline and re-applied on every tick in case the app re-renders the frame. */
    var on = pageShown && narrow() && !footBack() && !otherScreen();
    d.setAttribute('data-on', on ? '1' : '0');
    try {
      var fr = document.querySelector('[data-frame="1"]');
      if (fr) {
        if (qbLockH > 0) {
          fr.style.setProperty('height', qbLockH + 'px', 'important');
          fr.style.setProperty('bottom', 'auto', 'important');
        } else {
          fr.style.removeProperty('height');
          if (on) fr.style.setProperty('bottom', '66px', 'important');
          else fr.style.removeProperty('bottom');
        }
      }
    } catch (e6) {}
    var p = curPage();
    var num = d.querySelector('#qb-pf-num');
    if (num) num.textContent = 'صفحة ' + (isNaN(p) ? '' : p.toLocaleString('ar-EG'));
    var pv = d.querySelector('[data-pf="prev"]'), nx = d.querySelector('[data-pf="next"]');
    if (pv) pv.disabled = !(p > 1);
    if (nx) nx.disabled = !(p < PF_LAST);
  }
  function ensureTop() {
    var h = host();
    if (!h || !narrow()) return;
    document.documentElement.classList.toggle('qb-tas', footBack());
    var tb = topBar();
    if (footBack()) autoDone = false;
    if (!tb) { if (!footBack() && !autoDone) openTop(); return; }
    autoDone = true;   /* shown once at the start; after that a tap on the page shows and hides it, as the app does */
    /* the app's «⋯ المزيد» only swaps the second row for its longer set; it is hidden, so open it once
     * and the settings, tasmee', tafsir and night mode entries exist for the القائمة list. */
    if (!footBack()) {
      var mm = tb.querySelectorAll('.bar2 button');
      for (var q = 0; q < mm.length; q++) if ((mm[q].textContent || '').indexOf('المزيد') >= 0) { try { mm[q].click(); } catch (e) {} break; }
    }
    var row = tb.firstElementChild;
    if (row && !document.getElementById('qb-menubtn')) {
      var mb = document.createElement('button');
      mb.id = 'qb-menubtn'; mb.type = 'button'; mb.setAttribute('aria-label', 'القائمة');
      mb.innerHTML = '<span style="font-size:17px;line-height:1">☰</span><span>القائمة</span>';
      mb.addEventListener('click', function (e) { e.stopPropagation(); drawerOpen(true); });
      row.insertBefore(mb, row.firstChild);
    }
    var ay = tb.querySelector('select[aria-label="الآية"]');
    var box = document.getElementById('qb-pgtop');
    if (ay && (!box || !tb.contains(box))) {
      box = document.createElement('label');
      box.id = 'qb-pgtop';
      box.innerHTML = '<input inputmode="numeric" pattern="[0-9]*" placeholder="صفحة" aria-label="بحث برقم الصفحة">';
      ay.parentNode.insertBefore(box, ay.nextSibling);
      var inp = box.querySelector('input');
      var fire = function () {
        var raw = String(inp.value).replace(/[^\d]/g, '');
        var n = parseInt(raw, 10);
        if (isNaN(n)) return;
        /* an out-of-range page is clamped to the last printed page instead of silently doing nothing */
        if (n > MAXP) { qbNote('آخر صفحة ' + MAXP, 3000); goPage(MAXP); return; }
        goPage(n);
      };
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); fire(); } });
      inp.addEventListener('change', fire);
      /* «عايز الارقام لما أحب اكتب فيها رقم الصفحة تبقى فاضية»: the box empties when he taps it, and the current
       * page comes back if he leaves without typing. The keyboard must not re-fit the page either, so the page
       * geometry is pinned while the box has focus. */
      if (!inp.__qbFocus) {
        inp.__qbFocus = 1;
        inp.addEventListener('focus', function () {
          qbPageLock(true);
          try { inp.value = ''; } catch (e) {}
        });
        /* a second tap on a box that already has focus fires no focus event, and he still expects it empty */
        inp.addEventListener('click', function () { try { inp.value = ''; } catch (e) {} });
        inp.addEventListener('blur', function () {
          qbPageLock(false);
          try {
            if (!String(inp.value).replace(/[^\d]/g, '')) {
              var p2 = curPage();
              if (!isNaN(p2)) inp.value = String(p2);
            }
          } catch (e) {}
        });
      }
    }
    if (box) {
      var f = box.querySelector('input');
      var p = curPage();
      if (document.activeElement !== f && !isNaN(p)) f.value = String(p);
    }
    try { h.style.setProperty('--mbar', tb.offsetHeight + 'px'); } catch (e) {}
  }

  var prefetched = '';
  function prefetch() {
    var p = paper();
    if (!p) return;
    var src = p.getAttribute('src') || '';
    if (!src || src === prefetched) return;
    prefetched = src;
    var page = curPage();
    if (isNaN(page)) return;
    [page - 1, page + 1].forEach(function (n) {
      if (n < 1) return;
      var u = src.replace(/p\d+\.webp/, 'p' + String(n).padStart(3, '0') + '.webp');
      measureCrop(u, function () {});
      var im = new Image(); im.src = u;
    });
  }
  function tick() {
    if (!document.getElementById('qb-ui-style')) document.head.appendChild(style);
    var h = host();
    if (!h) return;
    bind();
    if (!narrow()) {
      clearDrag();
      var pf0 = document.getElementById('qb-pfoot');
      if (pf0) pf0.setAttribute('data-on', '0');
      try { var fr0 = document.querySelector('[data-frame="1"]'); if (fr0) fr0.style.removeProperty('bottom'); } catch (e7) {}
      return;
    }
    buildSheet();
    syncSheet();
    ensureTop();
    buildFoot();
    syncFoot();
    qbPinPage();
    prefetch();
  }

  /* ---------- the release label ----------
   * The settings screen printed the file name of the index chunk (still «v54») and the academy card printed a
   * fixed «v45». Both now show the release that is actually running: the ?v= of this very script, which index.html
   * carries and which changes with every deploy (the service worker cache names use the same number). */
  var REL = (function () {
    try {
      var sc = document.querySelectorAll('script[src*="qb-ui"]');
      for (var i = 0; i < sc.length; i++) { var m = (sc[i].getAttribute('src') || '').match(/[?&]v=(\d+)/); if (m) return 'v' + m[1]; }
    } catch (e) {}
    return '';
  })();
  function patchVersion() {
    if (!REL) return;
    try {
      var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
      var n, hits = [];
      while ((n = w.nextNode())) {
        var t = n.nodeValue;
        if (t === 'نسخة البرنامج: ' || /^\s*(الإصدار|Version) v\d+\s*$/.test(t)) hits.push(n);
      }
      hits.forEach(function (n) {
        var t = n.nodeValue;
        if (t === 'نسخة البرنامج: ') {
          var nx = n.nextSibling;
          if (nx && nx.nodeType === 3 && nx.nodeValue !== REL) nx.nodeValue = REL;
        } else {
          var nv = t.replace(/v\d+/, REL);
          if (nv !== t) n.nodeValue = nv;
        }
      });
    } catch (e) {}
  }


  /* ---------- «تحميلات لينك المشاركة»: the headline is devices, not opens ----------
   * The app's own card shows the share-link open count as the big number and the device count in small print.
   * The originals are left alone (the app keeps them current); they are hidden and replaced by a headline that
   * reads the device count live, with the share-link opens as a small line. */
  function patchShareCards() {
    var labs = document.querySelectorAll('div.muted');
    for (var i = 0; i < labs.length; i++) {
      var lab = labs[i];
      if ((lab.textContent || '').trim() !== 'بدء تحميل من لينكك') continue;
      var par = lab.parentElement, big = lab.previousElementSibling;
      if (!par || !big) continue;
      var dev = null, ds = par.querySelectorAll('div');
      for (var j = 0; j < ds.length; j++) if ((ds[j].textContent || '').indexOf('📱 أجهزة التطبيق') === 0) { dev = ds[j]; break; }
      if (!dev) continue;
      var hb = dev.querySelector('b');
      var h = par.querySelector('.qb-hd');
      if (!h) {
        h = document.createElement('div'); h.className = 'qb-hd';
        h.innerHTML = '<div class="qb-hn" style="font-weight:700;color:#148040;font-size:36px"></div>' +
          '<div class="muted" style="font-size:11px">جهاز فتح التطبيق (الجهاز بيتحسب مرة واحدة)</div>' +
          '<div class="muted qb-ho" style="font-size:12px;margin-top:2px"></div>';
        par.insertBefore(h, big);
        big.style.display = 'none'; lab.style.display = 'none'; dev.style.display = 'none';
      }
      var T = (hb ? hb.textContent : '').trim();
      var hn = h.querySelector('.qb-hn');
      var none = !T || T === '—' || /^[0٠]+$/.test(T);
      var t1 = none ? ((T === '—' && /غير متاح/.test((big.textContent || ''))) ? 'غير متاح دلوقتي' : 'لسه مفيش') : T;
      if (hn.textContent !== t1) hn.textContent = t1;
      hn.style.fontSize = none ? '20px' : '36px';
      hn.style.color = none ? '#8a7a52' : '#148040';
      var S = (big.textContent || '').trim();
      var t2 = 'فتحات لينك المشاركة (مش أجهزة): ' + (/^[\d٠-٩]+$/.test(S) ? S : 'لسه مفيش');
      var ho = h.querySelector('.qb-ho');
      if (ho.textContent !== t2) ho.textContent = t2;
    }
  }

  /* ---------- «في نسخة جديدة من التطبيق»: say which version is installed and which is published ---------- */
  function patchBanner() {
    var els = document.querySelectorAll('div');
    for (var i = 0; i < els.length; i++) {
      var d = els[i];
      if (d.children.length) continue;
      var t = d.textContent || '';
      var m = t.match(/^في نسخة جديدة من التطبيق \(([\d.]+)\)\./);
      if (!m) continue;
      var bv = bridgeVersion(window);
      if (bv) {
        d.textContent = 'عندك ' + bv.version + '، المتاح ' + m[1] + '. دوس تحميل النسخة الجديدة.';
      } else {
        d.textContent = 'مقدرتش أعرف نسخة تطبيقك الحالية. آخر نسخة منشورة للمصحف: ' + m[1] + '. لو عايز تنزّلها، دوس تحميل النسخة الجديدة.';
      }
    }
  }

  /* ---------- a hanging network must never look like a dead button ----------
   * Nothing may be drawn over the page text, so the notice lives inside the bar: while a tap on play has
   * produced nothing for 6 seconds, the reciter box reads «بيتصل بالنت…» instead of the reciter name, and the
   * name comes back the moment sound starts. No timer aborts the request, so a slow network can still succeed. */
  var qbPlayAt = 0, qbRecName = null, qbNoteUntil = 0, qbNotePrev = null;
  /* a short message in the same bar slot the waiting notice uses, so nothing is ever drawn over the page text */
  function qbNote(text, ms) {
    try {
      var rec = document.querySelector('[data-bar="1"] button[aria-label="القارئ"]');
      if (!rec) return;
      if (qbNotePrev === null) qbNotePrev = (rec.textContent || '').replace(/\s+/g, ' ').trim();
      rec.textContent = text;
      qbNoteUntil = Date.now() + (ms || 3000);
      setTimeout(function () {
        try {
          var r2 = document.querySelector('[data-bar="1"] button[aria-label="القارئ"]');
          if (r2 && qbNotePrev !== null && (r2.textContent || '').replace(/\s+/g, ' ').trim() === text) r2.textContent = qbNotePrev;
        } catch (e) {}
        qbNotePrev = null; qbNoteUntil = 0;
      }, ms || 3000);
    } catch (e) {}
  }
  function qbPlaying() {
    var bs = document.querySelectorAll('[data-bar="1"] button');
    for (var i = 0; i < bs.length; i++) if ((bs[i].textContent || '').indexOf('إيقاف مؤقت') >= 0) return true;
    return false;
  }
  function patchPlayHint() {
    if (qbNoteUntil && Date.now() < qbNoteUntil) return;
    try {
      var rec = document.querySelector('[data-bar="1"] button[aria-label="القارئ"]');
      if (!rec) return;
      var playing = qbPlaying();
      if (playing) qbPlayAt = 0;
      var waited = qbPlayAt ? Date.now() - qbPlayAt : 0;
      var waiting = !playing && waited > 6000 && waited < 40000;
      /* a cached answer that never starts (a dead file behind a URL that hangs instead of erroring) is dropped
       * and play is tapped once more, so the app refetches it instead of leaving him on silence */
      if (waiting && qbAuLast && Date.now() - qbAuRetryAt > 10000) {
        var dk = qbAuLast; qbAuLast = null; qbAuRetryAt = Date.now();
        try { window.localStorage.removeItem(dk); } catch (e4) {}
        try {
          var pb = document.querySelectorAll('[data-bar="1"] button');
          for (var pi = 0; pi < pb.length; pi++) {
            var ps = (pb[pi].textContent || '').replace(/\s+/g, ' ').trim();
            if (ps === '▶ استماع' || ps === '▶ استكمال') { pb[pi].click(); break; }
          }
        } catch (e5) {}
      }
      if (waiting) {
        var now = (rec.textContent || '').replace(/\s+/g, ' ').trim();
        if (now !== 'بيتصل بالنت…') {
          if (qbRecName === null && now) qbRecName = now;
          rec.textContent = 'بيتصل بالنت…';
        }
      } else if (qbRecName !== null) {
        var cur = (rec.textContent || '').replace(/\s+/g, ' ').trim();
        if (cur === 'بيتصل بالنت…') rec.textContent = qbRecName;
        qbRecName = null;
      }
    } catch (e) {}
  }
  try {
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-bar="1"] button') : null;
      if (!t) return;
      var s2 = (t.textContent || '').replace(/\s+/g, ' ').trim();
      if (s2 === '▶ استماع' || s2 === '▶ استكمال') qbPlayAt = Date.now();
      else if (s2 !== '⏹ إنهاء' && s2 !== 'بيتصل بالنت…') qbPlayAt = 0;
    }, true);
  } catch (e) {}
  /* ---------- academy screens: two display fixes ----------
   * 1. Teacher home: the empty state was a long sentence about archived students. It now says the day
   *    is empty in one line, and keeps the one useful pointer.
   * 2. «طلابي»: the search box and the gender filter used to sit above an empty list. A filter with
   *    nothing to filter is hidden; it comes back the moment a student is there. Nothing else is touched. */
  function qbAcademyPolish() {
    try {
      var cards = document.querySelectorAll('.card');
      for (var i = 0; i < cards.length; i++) {
        var c = cards[i], h = c.querySelector('h3'), t = h ? h.textContent.trim() : '';
        if (t === 'حصص النهارده') {
          var m = c.querySelector('.muted');
          if (m && /مفيش طلاب نشطين مربوطين بيك/.test(m.textContent)) {
            var want = 'مفيش حصص النهارده. لو فيه طلاب مؤرشفين هتلاقيهم في «طلابي».';
            if (m.textContent.trim() !== want) m.textContent = want;
          }
        }
        if (t === 'طلابي') {
          var row = c.querySelector('.row'), mm = c.querySelector('.muted');
          if (row && mm && /مفيش بيانات/.test(mm.textContent)) {
            if (row.getAttribute('data-qbhide') !== '1') { row.setAttribute('data-qbhide', '1'); row.style.display = 'none'; }
          } else if (row && row.getAttribute('data-qbhide') === '1') {
            row.removeAttribute('data-qbhide'); row.style.display = '';
          }
        }
      }
    } catch (e) {}
  }
  /* ---------- chat screen: the page never moves ----------
   * Shaimaa's report: on the chat screen the message box drops to the bottom and the page slides up and
   * down with the keyboard. The cause is the same one as the mushaf page: the card is sized from 100vh,
   * which does not shrink when the keyboard opens, so the composer ends up below the visible area and the
   * browser scrolls the whole page to reach it. Fix: the card is pinned to the VISUAL viewport height on
   * every change, the message list is the only thing that scrolls, and the composer is pinned inside the
   * card. Page scrolling is off while the chat is on screen and comes back the moment it is not. */
  var QB_CHAT_TOP = 0;
  function qbChatFreeze(forceVh) {
    try {
      var card = document.querySelector('.card.chat');
      if (!card) {
        if (document.body.classList.contains('qb-chat')) {
          document.body.classList.remove('qb-chat');
          document.documentElement.classList.remove('qb-chat');
        }
        QB_CHAT_TOP = 0;
        return;
      }
      document.body.classList.add('qb-chat');
      document.documentElement.classList.add('qb-chat');
      var r = card.getBoundingClientRect();
      if (!QB_CHAT_TOP || r.top < QB_CHAT_TOP - 1) QB_CHAT_TOP = Math.max(0, Math.round(r.top));
      var vh = forceVh || (window.visualViewport && window.visualViewport.height) || window.innerHeight || 0;
      var h = Math.round(vh - QB_CHAT_TOP - 4);
      if (!(h > 160)) h = Math.round(vh - QB_CHAT_TOP);
      card.style.setProperty('height', h + 'px', 'important');
      card.style.setProperty('max-height', h + 'px', 'important');
      card.style.setProperty('min-height', '0', 'important');
      card.style.setProperty('display', 'flex', 'important');
      card.style.setProperty('flex-direction', 'column', 'important');
      card.style.setProperty('overflow', 'hidden', 'important');
      var b = card.querySelector('.cbody'), c = card.querySelector('.composer');
      if (b) { b.style.setProperty('flex', '1 1 auto', 'important'); b.style.setProperty('min-height', '0', 'important'); b.style.setProperty('overflow-y', 'auto', 'important'); }
      if (c) { c.style.setProperty('flex', '0 0 auto', 'important'); }
    } catch (e) {}
  }
  var qbChatCss = document.createElement('style');
  qbChatCss.textContent = 'html.qb-chat,html.qb-chat body{overflow:hidden !important;height:100% !important;overscroll-behavior:none}' +
    'html.qb-chat .card.chat{position:relative}html.qb-chat .card.chat .cbody{-webkit-overflow-scrolling:touch;overscroll-behavior:contain}';
  try { document.head.appendChild(qbChatCss); } catch (e) {}
  function boot() {
    if (!document.head.contains(style)) document.head.appendChild(style);
    tick();
    setInterval(tick, 700);
    setInterval(qbAcademyPolish, 700);
    setInterval(qbChatFreeze, 700);
    try {
      if (window.visualViewport) { window.visualViewport.addEventListener('resize', function () { qbChatFreeze() }); window.visualViewport.addEventListener('scroll', function () { qbChatFreeze() }); }
    } catch (e) {}
    patchVersion();
    setInterval(patchVersion, 1000);
    setInterval(function () { try { patchShareCards(); patchBanner(); patchPlayHint(); } catch (e) {} }, 1000);
    setTimeout(function () { try { academyPing(window, realFetch || window.fetch, window.localStorage); } catch (e) {} }, 4000);
    window.addEventListener('resize', tick);
    window.addEventListener('orientationchange', tick);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.__qbRelease = REL;
  window.__qbChat = { freeze: qbChatFreeze };
  window.__qbTest = { rewriteVisit: rewriteVisit, academyPing: academyPing, isAcademyShell: isAcademyShell, bridgeVersion: bridgeVersion };
  window.__qbDebug = { measureCrop: measureCrop, mcache: mcache, paper: paper, zoom: zoom };
  console.log(TAG, 'loaded');
})();
/* qb-signups.js — a new registration request has to be visible to the admin and the supervisor.
 * A pending request only existed as a number on the dashboard card, so a person could sit waiting
 * and nobody would notice. This shows a count on the «طلبات التسجيل» item in the menu and raises the
 * app's own toast once per session when the count is above zero. Read-only: it never changes a request. */
(function () {
  try {
    var SB = 'https://cepwwgtnfefljgwmrwma.supabase.co';
    var KEY = 'sb_publishable_DMd9EaBCYomsCtVw2Xfv7g_u66hJ01q';
    var TAG = '[qb-signups]';
    var NAV_TEXT = 'طلبات التسجيل';
    var st = { count: -1, allowed: null, toasted: false, busy: false, timer: null };

    function readSession() {
      try {
        var raw = localStorage.getItem('sb-cepwwgtnfefljgwmrwma-auth-token');
        if (!raw) return null;
        var s = JSON.parse(raw);
        return s && s.access_token ? s : null;
      } catch (e) { return null; }
    }
    function readMe() {
      try {
        var m = JSON.parse(localStorage.getItem('lastme') || '{}');
        return m && m.me ? m.me : null;
      } catch (e) { return null; }
    }
    function headers(s) {
      return { apikey: KEY, Authorization: 'Bearer ' + s.access_token };
    }
    function api(s, path) {
      return fetch(SB + '/rest/v1/' + path, { headers: headers(s) }).then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        return r.json();
      });
    }

    function roleAllowed(s, me) {
      if (st.allowed !== null) return Promise.resolve(st.allowed);
      var mid = me && me.active_membership_id;
      if (!mid) { st.allowed = false; return Promise.resolve(false); }
      return api(s, 'memberships?select=role&id=eq.' + encodeURIComponent(mid)).then(function (rows) {
        var role = rows && rows[0] ? rows[0].role : null;
        st.allowed = role === 'admin' || role === 'supervisor';
        return st.allowed;
      }).catch(function () { return false; });
    }

    function countNew(s) {
      var h = headers(s);
      h.Prefer = 'count=exact';
      h.Range = '0-0';
      return fetch(SB + '/rest/v1/registration_requests?select=id&status=eq.new', { headers: h }).then(function (r) {
        var cr = r.headers.get('content-range') || '';
        var n = parseInt(cr.split('/')[1], 10);
        if (isNaN(n)) {
          return r.json().then(function (rows) { return Array.isArray(rows) ? rows.length : 0; });
        }
        return n;
      });
    }

    function navButton() {
      var all = document.querySelectorAll('button');
      for (var i = 0; i < all.length; i++) {
        var t = (all[i].textContent || '');
        if (t.indexOf(NAV_TEXT) >= 0 && all[i].closest('.card') === null) return all[i];
      }
      return null;
    }

    function styleBadge(el) {
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText = 'display:inline-block;min-width:18px;height:18px;line-height:18px;padding:0 5px;' +
        'margin-inline-start:6px;border-radius:9px;background:#b91c1c;color:#fff;font-size:12px;' +
        'font-weight:700;text-align:center;vertical-align:middle';
    }

    function paint() {
      var btn = navButton();
      if (!btn) return;
      var have = btn.querySelector('.qb-signup-count');
      if (!st.allowed || st.count <= 0) {
        if (have && have.parentNode) have.parentNode.removeChild(have);
        btn.removeAttribute('data-qb-signups');
        return;
      }
      if (!have) {
        have = document.createElement('span');
        have.className = 'qb-signup-count';
        styleBadge(have);
        btn.appendChild(have);
      }
      var label = st.count > 9 ? '9+' : String(st.count);
      if (have.textContent !== label) have.textContent = label;
      btn.setAttribute('data-qb-signups', String(st.count));
      btn.setAttribute('title', st.count === 1 ? 'فيه طلب تسجيل جديد مستني' : 'فيه ' + st.count + ' طلبات تسجيل مستنية');
    }

    function toast() {
      if (st.toasted || !st.allowed || st.count <= 0) return;
      st.toasted = true;
      var text = st.count === 1 ? 'فيه طلب تسجيل جديد مستني في «طلبات التسجيل»'
        : 'فيه ' + st.count + ' طلبات تسجيل جديدة مستنية في «طلبات التسجيل»';
      try {
        window.dispatchEvent(new CustomEvent('app-toast', { detail: { text: text } }));
      } catch (e) {}
    }

    function refresh() {
      if (st.busy) return;
      var s = readSession();
      if (!s) { st.allowed = null; st.count = 0; paint(); return; }
      var me = readMe();
      st.busy = true;
      roleAllowed(s, me).then(function (ok) {
        if (!ok) { st.count = 0; paint(); return null; }
        return countNew(s).then(function (n) {
          st.count = n;
          paint();
          toast();
        });
      }).catch(function (e) {
        try { console.warn(TAG, e && e.message); } catch (e2) {}
      }).then(function () { st.busy = false; });
    }

    function boot() {
      var n = 0;
      var iv = setInterval(function () {
        n++;
        paint();
        if (n > 40) clearInterval(iv);
      }, 500);
      setTimeout(refresh, 2500);
      if (!st.timer) st.timer = setInterval(refresh, 60000);
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') refresh();
      });
      window.__qbSignups = { refresh: refresh, state: st };
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  } catch (e) {
    try { console.warn('[qb-signups]', e); } catch (e2) {}
  }
})();
/* qb-people.js — the sign-in number on the person card, for the admin and the supervisor only.
 * The accounts screen lists names and roles but never the number a person signs in with, so the admin
 * cannot answer the first question of any support call. This adds a read-only line to each card.
 * It reads private_contacts through the app's own signed-in session and never writes anything. */
(function () {
  try {
    var SB = 'https://cepwwgtnfefljgwmrwma.supabase.co';
    var KEY = 'sb_publishable_DMd9EaBCYomsCtVw2Xfv7g_u66hJ01q';
    var TAG = '[qb-people]';
    var ROLE_AR = { admin: 'المدير', supervisor: 'المشرف', teacher: 'المعلم', assistant: 'المعلم المساعد', parent: 'ولي الأمر', student: 'الطالب' };
    var st = { allowed: null, map: null, busy: false, started: false };

    function readSession() {
      try {
        var raw = localStorage.getItem('sb-cepwwgtnfefljgwmrwma-auth-token');
        if (!raw) return null;
        var s = JSON.parse(raw);
        return s && s.access_token ? s : null;
      } catch (e) { return null; }
    }
    function readMe() {
      try {
        var m = JSON.parse(localStorage.getItem('lastme') || '{}');
        return m && m.me ? m.me : null;
      } catch (e) { return null; }
    }
    function headers(s) { return { apikey: KEY, Authorization: 'Bearer ' + s.access_token }; }
    function api(s, path) {
      return fetch(SB + '/rest/v1/' + path, { headers: headers(s) }).then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        return r.json();
      });
    }

    function load(s) {
      if (st.map || st.busy) return Promise.resolve(st.map);
      var me = readMe();
      var mid = me && me.active_membership_id;
      if (!mid) return Promise.resolve(null);
      st.busy = true;
      return api(s, 'memberships?select=role,academy_id&id=eq.' + encodeURIComponent(mid)).then(function (rows) {
        var m = rows && rows[0];
        if (!m) { st.allowed = false; return null; }
        st.allowed = m.role === 'admin' || m.role === 'supervisor';
        if (!st.allowed) return null;
        var acad = m.academy_id;
        return Promise.all([
          api(s, 'memberships?select=profile_id,role&academy_id=eq.' + encodeURIComponent(acad)),
          api(s, 'profiles?select=id,full_name'),
          api(s, 'private_contacts?select=profile_id,phone')
        ]).then(function (res) {
          var mem = res[0] || [], profs = res[1] || [], phones = res[2] || [];
          var byId = {}, phoneById = {};
          profs.forEach(function (p) { byId[p.id] = p.full_name || ''; });
          phones.forEach(function (p) { phoneById[p.profile_id] = p.phone || ''; });
          var map = {};
          mem.forEach(function (x) {
            var name = (byId[x.profile_id] || '').trim();
            var role = ROLE_AR[x.role] || x.role;
            var phone = phoneById[x.profile_id] || '';
            if (!name || !phone) return;
            var k = name + '|' + role;
            if (!map[k]) map[k] = [];
            map[k].push(phone);
          });
          st.map = map;
          return map;
        });
      }).catch(function (e) {
        try { console.warn(TAG, e && e.message); } catch (e2) {}
        return null;
      }).then(function (r) { st.busy = false; return r; });
    }

    function pretty(phone) {
      var p = String(phone || '');
      if (p.indexOf('+20') === 0) return '0' + p.slice(3);
      return p;
    }

    function paint() {
      if (!st.allowed || !st.map) return;
      var root = document.querySelector('.layout');
      if (!root) return;
      var main = root.children[1];
      if (!main) return;
      var cards = main.querySelectorAll('div');
      for (var i = 0; i < cards.length; i++) {
        var card = cards[i];
        if (card.getAttribute('data-qb-num') === '1') continue;
        var b = card.querySelector(':scope > b');
        if (!b) continue;
        var span = card.querySelector(':scope > span.muted');
        if (!span) continue;
        var name = (b.textContent || '').trim();
        var role = (span.textContent || '').trim();
        var hit = st.map[name + '|' + role];
        if (!hit || hit.length !== 1) continue;
        var host = card.parentElement;
        if (!host) continue;
        var line = document.createElement('div');
        line.className = 'muted qb-login-num';
        line.setAttribute('dir', 'ltr');
        line.style.cssText = 'font-size:13px;margin:2px 0 6px;letter-spacing:.2px';
        line.textContent = 'رقم الدخول: ' + pretty(hit[0]);
        host.insertBefore(line, card.nextSibling);
        card.setAttribute('data-qb-num', '1');
      }
    }

    function tick() {
      var s = readSession();
      if (!s) { st.allowed = null; st.map = null; return; }
      load(s).then(paint);
    }

    function boot() {
      setTimeout(tick, 3000);
      var obs = new MutationObserver(function () { if (st.allowed && st.map) paint(); });
      try {
        var root = document.querySelector('.layout');
        if (root) obs.observe(root, { childList: true, subtree: true });
        else obs.observe(document.body, { childList: true, subtree: true });
      } catch (e) {}
      setInterval(tick, 120000);
      window.__qbPeople = { tick: tick, state: st, paint: paint };
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  } catch (e) {
    try { console.warn('[qb-people]', e); } catch (e2) {}
  }
})();
/* qb-roles.js — the admin can change a person's role after the account exists.
 * Until now a role was fixed when the account was created: the only way to promote a teacher to
 * supervisor was to delete the account and build a new one, losing its history. This adds a role
 * control to the person card in «أولياء الأمور وحسابات الدخول», for the admin only, with a confirm
 * step, and it never offers to change the signed-in admin's own card. It writes memberships.role and
 * nothing else. */
(function () {
  try {
    var SB = 'https://cepwwgtnfefljgwmrwma.supabase.co';
    var KEY = 'sb_publishable_DMd9EaBCYomsCtVw2Xfv7g_u66hJ01q';
    var TAG = '[qb-roles]';
    var ROLE_AR = { admin: 'المدير', supervisor: 'المشرف', teacher: 'المعلم', assistant: 'المعلم المساعد', parent: 'ولي الأمر', student: 'الطالب' };
    var CHOICES = [
      { v: 'teacher', l: 'معلم' },
      { v: 'assistant', l: 'معلم مراجعة' },
      { v: 'supervisor', l: 'مشرف' },
      { v: 'admin', l: 'مدير' }
    ];
    var st = { allowed: null, me: null, academy: null, map: null, busy: false };

    function readSession() {
      try {
        var raw = localStorage.getItem('sb-cepwwgtnfefljgwmrwma-auth-token');
        if (!raw) return null;
        var s = JSON.parse(raw);
        return s && s.access_token ? s : null;
      } catch (e) { return null; }
    }
    function readMe() {
      try {
        var m = JSON.parse(localStorage.getItem('lastme') || '{}');
        return m && m.me ? m.me : null;
      } catch (e) { return null; }
    }
    function headers(s) {
      return { apikey: KEY, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' };
    }
    function api(s, path, opt) {
      return fetch(SB + '/rest/v1/' + path, opt || { headers: headers(s) }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('http ' + r.status + ' ' + t.slice(0, 120)); });
        return r.text().then(function (t) { return t ? JSON.parse(t) : null; });
      });
    }

    function load(s) {
      if (st.map || st.busy) return Promise.resolve(st.map);
      var me = readMe();
      var mid = me && me.active_membership_id;
      if (!mid) return Promise.resolve(null);
      st.me = me;
      st.busy = true;
      return api(s, 'memberships?select=role,academy_id&id=eq.' + encodeURIComponent(mid)).then(function (rows) {
        var m = rows && rows[0];
        if (!m || m.role !== 'admin') { st.allowed = false; return null; }
        st.allowed = true;
        st.academy = m.academy_id;
        return Promise.all([
          api(s, 'memberships?select=id,profile_id,role&academy_id=eq.' + encodeURIComponent(m.academy_id)),
          api(s, 'profiles?select=id,full_name')
        ]).then(function (res) {
          var mem = res[0] || [], profs = res[1] || [];
          var byId = {};
          profs.forEach(function (p) { byId[p.id] = p.full_name || ''; });
          var map = {};
          mem.forEach(function (x) {
            var name = (byId[x.profile_id] || '').trim();
            if (!name) return;
            map[name + '|' + (ROLE_AR[x.role] || x.role)] = { membershipId: x.id, profileId: x.profile_id, role: x.role };
          });
          st.map = map;
          return map;
        });
      }).catch(function (e) {
        try { console.warn(TAG, e && e.message); } catch (e2) {}
        return null;
      }).then(function (r) { st.busy = false; return r; });
    }

    function saveRole(s, target, role) {
      return api(s, 'rpc/admin_set_role', {
        method: 'POST',
        headers: headers(s),
        body: JSON.stringify({ p_membership: target.membershipId, p_role: role })
      });
    }
    function arWhy(e) {
      var m = (e && e.message) || '';
      if (/admin only/.test(m)) return 'المدير بس اللي يغيّر الأدوار';
      if (/bad role/.test(m)) return 'الدور مش معروف';
      if (/not allowed/.test(m)) return 'مش مسموح تغيّر دوره';
      if (/owner only/.test(m)) return 'ده حساب مالك المنصة';
      if (/last admin/.test(m)) return 'لازم يفضل مدير واحد على الأقل في الأكاديمية';
      if (/not found/.test(m)) return 'مش لقيته في الأكاديمية';
      return 'خطأ في الاتصال، جرّب تاني';
    }

    function buildControl(card, target) {
      var box = document.createElement('div');
      box.className = 'qb-role-box';
      box.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0 2px';
      var sel = document.createElement('select');
      sel.className = 'qb-role-sel';
      sel.setAttribute('aria-label', 'الدور الجديد');
      sel.style.cssText = 'padding:6px 8px;border-radius:8px;border:1px solid #cbbf9f;font-family:inherit;font-size:14px';
      var list = [{ v: target.role, l: ROLE_AR[target.role] || target.role }].concat(
        CHOICES.filter(function (c) { return c.v !== target.role; })
      );
      list.forEach(function (c) {
        var o = document.createElement('option');
        o.value = c.v; o.textContent = c.l;
        if (c.v === target.role) o.selected = true;
        sel.appendChild(o);
      });
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sec qb-role-go';
      btn.textContent = 'غيّر الدور';
      btn.style.cssText = 'padding:6px 12px;font-size:14px';
      var note = document.createElement('span');
      note.className = 'muted';
      note.style.cssText = 'font-size:13px';
      box.appendChild(sel); box.appendChild(btn); box.appendChild(note);

      btn.addEventListener('click', function () {
        var want = sel.value;
        if (want === target.role) { note.textContent = 'ده دوره الحالي'; return; }
        box.querySelectorAll('.qb-role-confirm').forEach(function (n) { n.remove(); });
        var conf = document.createElement('span');
        conf.className = 'qb-role-confirm';
        conf.style.cssText = 'display:inline-flex;gap:6px;align-items:center';
        var yes = document.createElement('button');
        yes.type = 'button'; yes.className = 'pri'; yes.textContent = 'أيوه، غيّر';
        yes.style.cssText = 'padding:6px 10px;font-size:14px';
        var no = document.createElement('button');
        no.type = 'button'; no.className = 'sec'; no.textContent = 'إلغاء';
        no.style.cssText = 'padding:6px 10px;font-size:14px';
        var warn = document.createElement('span');
        warn.className = 'muted';
        warn.style.cssText = 'font-size:13px';
        warn.textContent = want === 'admin' ? 'المدير بيقدر على كل حاجة في الأكاديمية' : '';
        no.addEventListener('click', function () { conf.remove(); });
        yes.addEventListener('click', function () {
          var s = readSession();
          if (!s) { note.textContent = 'الجلسة انتهت، سجّل دخول تاني'; return; }
          yes.disabled = true; yes.textContent = 'بيتغيّر…';
          saveRole(s, target, want).then(function () {
            note.textContent = 'اتغيّر ✓';
            st.map = null;
            try { window.dispatchEvent(new CustomEvent('app-toast', { detail: { text: 'تم تغيير الدور' } })); } catch (e) {}
            setTimeout(function () { window.location.reload(); }, 700);
          }).catch(function (e) {
            yes.disabled = false; yes.textContent = 'أيوه، غيّر';
            note.textContent = 'مقدرتش أغيّره: ' + arWhy(e);
            try { console.warn(TAG, e && e.message); } catch (e2) {}
          });
        });
        conf.appendChild(yes); conf.appendChild(no); conf.appendChild(warn);
        box.appendChild(conf);
      });
      return box;
    }

    function paint() {
      if (!st.allowed || !st.map) return;
      var root = document.querySelector('.layout');
      if (!root) return;
      var main = root.children[1];
      if (!main) return;
      var cards = main.querySelectorAll('div');
      for (var i = 0; i < cards.length; i++) {
        var card = cards[i];
        if (card.getAttribute('data-qb-role') === '1') continue;
        var b = card.querySelector(':scope > b');
        if (!b) continue;
        var span = card.querySelector(':scope > span.muted');
        if (!span) continue;
        var name = (b.textContent || '').trim();
        var role = (span.textContent || '').trim();
        var target = st.map[name + '|' + role];
        if (!target) continue;
        var isSelf = st.me && st.me.id === target.profileId;
        var host = card.parentElement;
        if (!host) continue;
        card.setAttribute('data-qb-role', '1');
        if (isSelf) continue;
        host.appendChild(buildControl(card, target));
      }
    }

    function tick() {
      var s = readSession();
      if (!s) { st.allowed = null; st.map = null; return; }
      load(s).then(paint);
    }

    function boot() {
      setTimeout(tick, 3200);
      setInterval(function () { if (st.map) paint(); }, 1200);
      var obs = new MutationObserver(function () { if (st.allowed && st.map) paint(); });
      try {
        var root = document.querySelector('.layout');
        if (root) obs.observe(root, { childList: true, subtree: true });
      } catch (e) {}
      window.__qbRoles = { tick: tick, state: st, paint: paint };
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  } catch (e) {
    try { console.warn('[qb-roles]', e); } catch (e2) {}
  }
})();


/* qb-roles-log.js — inside «سجل التعديلات», show every role change by name: who, from which role to which,
 * and who did it. The audit trigger already writes the row; this only reads it and adds the detail the plain
 * log table leaves out (it prints «تعديل» «عضوية» with nothing else). Admin only, read-only, no new writes. */
(function () {
  try {
    var SB = 'https://cepwwgtnfefljgwmrwma.supabase.co';
    var KEY = 'sb_publishable_DMd9EaBCYomsCtVw2Xfv7g_u66hJ01q';
    var ROLE_AR = { admin: 'المدير', supervisor: 'المشرف', teacher: 'المعلم', assistant: 'المعلم المساعد', parent: 'ولي الأمر', student: 'الطالب' };
    var st = { busy: false, rows: null, names: {} };

    function session() {
      try {
        var raw = localStorage.getItem('sb-cepwwgtnfefljgwmrwma-auth-token');
        var s = raw ? JSON.parse(raw) : null;
        return s && s.access_token ? s : null;
      } catch (e) { return null; }
    }
    function isAdmin() {
      try { var m = JSON.parse(localStorage.getItem('lastme') || '{}'); return m && m.me && m.me.role === 'admin'; } catch (e) { return false; }
    }
    function get(s, path) {
      return fetch(SB + '/rest/v1/' + path, { headers: { apikey: KEY, Authorization: 'Bearer ' + s.access_token } })
        .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    }

    function load(s) {
      if (st.busy || st.rows) return;
      st.busy = true;
      get(s, 'edit_log?table_name=eq.memberships&action=eq.UPDATE&select=old_data,new_data,changed_by,at&order=at.desc&limit=60')
        .then(function (rows) {
          var mine = (rows || []).filter(function (r) {
            var a = r.old_data && r.old_data.role, b = r.new_data && r.new_data.role;
            return a && b && a !== b;
          }).slice(0, 20);
          st.rows = mine;
          var ids = {};
          mine.forEach(function (r) {
            if (r.new_data && r.new_data.profile_id) ids[r.new_data.profile_id] = 1;
            if (r.changed_by) ids[r.changed_by] = 1;
          });
          var list = Object.keys(ids);
          if (!list.length) { st.busy = false; return; }
          return get(s, 'profiles?select=id,full_name&id=in.(' + list.join(',') + ')').then(function (ps) {
            (ps || []).forEach(function (p) { st.names[p.id] = p.full_name || ''; });
            st.busy = false;
          });
        }).catch(function () { st.busy = false; });
    }

    function paint() {
      if (!st.rows || !st.rows.length) return;
      var heads = document.querySelectorAll('h3');
      var host = null;
      for (var i = 0; i < heads.length; i++) {
        var txt = (heads[i].textContent || '').trim();
        if (txt === 'سجل التعديلات' || txt === 'Edit log') { host = heads[i]; break; }
      }
      if (!host) return;
      var card = host.parentElement;
      if (!card || card.querySelector('.qb-rolelog')) return;
      var box = document.createElement('div');
      box.className = 'qb-rolelog';
      box.style.cssText = 'margin:6px 0 10px';
      var title = document.createElement('div');
      title.style.cssText = 'font-size:14px;margin-bottom:4px';
      title.textContent = 'تغييرات الأدوار';
      box.appendChild(title);
      var tbl = document.createElement('table');
      st.rows.forEach(function (r) {
        var pid = (r.new_data && r.new_data.profile_id) || (r.old_data && r.old_data.profile_id) || '';
        var tr = document.createElement('tr');
        var tds = [
          new Date(r.at).toLocaleString('ar-EG'),
          st.names[pid] || '—',
          'من ' + (ROLE_AR[r.old_data.role] || r.old_data.role) + ' إلى ' + (ROLE_AR[r.new_data.role] || r.new_data.role),
          st.names[r.changed_by] || '—'
        ];
        tds.forEach(function (v, k) {
          var td = document.createElement('td');
          td.textContent = v;
          if (k === 3) td.className = 'muted';
          tr.appendChild(td);
        });
        tbl.appendChild(tr);
      });
      box.appendChild(tbl);
      host.parentNode.insertBefore(box, host.nextSibling);
    }

    function tick() {
      var s = session();
      if (!s) return;
      load(s);
      setTimeout(paint, 400);
    }
    setTimeout(tick, 3000);
    setInterval(tick, 4000);
    var obs = new MutationObserver(function () { if (st.rows) paint(); });
    try { obs.observe(document.body, { childList: true, subtree: true }); } catch (e) {}
    window.__qbRoleLog = { state: st, tick: tick, paint: paint };
  } catch (e) {
    try { console.warn('[qb-roles-log]', e); } catch (e2) {}
  }
})();


/* qb-parent-fees.js — the parent's own money, on his own «الاشتراك والدفع» screen: for each of his children,
 * every invoice with what is due, what has been paid and what is left, then one line with his totals.
 * Read-only: it only selects invoices and payments, both already readable by a guardian through the
 * inv_family / pay_family policies. It never writes and never shows the fee plan (admin only). */
(function () {
  try {
    var SB = 'https://cepwwgtnfefljgwmrwma.supabase.co';
    var KEY = 'sb_publishable_DMd9EaBCYomsCtVw2Xfv7g_u66hJ01q';
    var st = { busy: false, done: false, me: null, kids: null, rows: null, cur: '' };

    function session() {
      try {
        var raw = localStorage.getItem('sb-cepwwgtnfefljgwmrwma-auth-token');
        var s = raw ? JSON.parse(raw) : null;
        return s && s.access_token ? s : null;
      } catch (e) { return null; }
    }
    function me() {
      try { var m = JSON.parse(localStorage.getItem('lastme') || '{}'); return m && m.me ? m.me : null; } catch (e) { return null; }
    }
    function get(s, path) {
      return fetch(SB + '/rest/v1/' + path, { headers: { apikey: KEY, Authorization: 'Bearer ' + s.access_token } })
        .then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
    }
    function num(x) { var n = Number(x); return isFinite(n) ? n : 0; }
    function money(x) { return num(x).toLocaleString('ar-EG', { maximumFractionDigits: 2 }) + (st.cur ? ' ' + st.cur : ''); }
    function day(x) { try { return new Date(x).toLocaleDateString('ar-EG'); } catch (e) { return x || ''; } }

    function load(s) {
      if (st.busy || st.done) return;
      var m = me();
      if (!m || !m.id) return;
      st.me = m;
      st.busy = true;
      get(s, 'memberships?select=role,academy_id&id=eq.' + encodeURIComponent(m.active_membership_id || '')).then(function (mm) {
        var mem = mm && mm[0];
        if (!mem || mem.role !== 'parent') { st.busy = false; st.done = true; return; }
        st.academy = mem.academy_id;
        return Promise.all([
          get(s, 'academies?select=currency&id=eq.' + encodeURIComponent(mem.academy_id)),
          get(s, 'students?select=id,full_name,parent_id,profile_id&academy_id=eq.' + encodeURIComponent(mem.academy_id) + '&or=(parent_id.eq.' + m.id + ',profile_id.eq.' + m.id + ')'),
          get(s, 'student_guardians?select=student_id&guardian_id=eq.' + m.id)
        ]).then(function (res) {
          st.cur = (res[0] && res[0][0] && res[0][0].currency) || '';
          var kids = (res[1] || []).slice();
          var seen = {};
          kids.forEach(function (k) { seen[k.id] = 1; });
          var extra = (res[2] || []).map(function (g) { return g.student_id; }).filter(function (id) { return id && !seen[id]; });
          if (!extra.length) { st.kids = kids; return finish(); }
          return get(s, 'students?select=id,full_name&id=in.(' + extra.join(',') + ')').then(function (ks) {
            st.kids = kids.concat(ks || []);
            return finish();
          });
        });
      }).catch(function () { st.busy = false; st.done = true; });

      function finish() {
        var ids = (st.kids || []).map(function (k) { return k.id; });
        if (!ids.length) { st.rows = []; st.busy = false; st.done = true; return; }
        return get(s, 'invoices?select=id,student_id,month,amount,due_on,voided_at&voided_at=is.null&student_id=in.(' + ids.join(',') + ')&order=month.desc').then(function (invs) {
          var iids = (invs || []).map(function (i) { return i.id; });
          var paysP = iids.length ? get(s, 'payments?select=invoice_id,amount,voided_at&voided_at=is.null&invoice_id=in.(' + iids.join(',') + ')') : Promise.resolve([]);
          return paysP.then(function (pays) {
            var paid = {};
            (pays || []).forEach(function (p) { paid[p.invoice_id] = (paid[p.invoice_id] || 0) + num(p.amount); });
            st.rows = (invs || []).map(function (i) {
              return { student_id: i.student_id, month: i.month, due: num(i.amount), due_on: i.due_on, paid: paid[i.id] || 0 };
            });
            st.busy = false; st.done = true;
          });
        });
      }
    }

    function build() {
      var box = document.createElement('div');
      box.className = 'card qb-pfees';
      box.style.cssText = 'margin:0 0 12px';
      var h = document.createElement('h3');
      h.textContent = 'حسابك وفواتيرك';
      box.appendChild(h);
      if (!st.kids || !st.kids.length) {
        var p0 = document.createElement('div');
        p0.className = 'muted';
        p0.textContent = 'مفيش طالب مربوط بحسابك دلوقتي. كلّم الأكاديمية تربط ابنك بحسابك.';
        box.appendChild(p0);
        return box;
      }
      var byKid = {};
      (st.rows || []).forEach(function (r) { (byKid[r.student_id] = byKid[r.student_id] || []).push(r); });
      var totDue = 0, totPaid = 0;
      st.kids.forEach(function (k) {
        var mine = byKid[k.id] || [];
        var kh = document.createElement('div');
        kh.style.cssText = 'font-size:15px;margin:8px 0 2px';
        kh.textContent = k.full_name || '';
        box.appendChild(kh);
        if (!mine.length) {
          var none = document.createElement('div');
          none.className = 'muted';
          none.textContent = 'مفيش فواتير';
          box.appendChild(none);
          return;
        }
        var tbl = document.createElement('table');
        var head = document.createElement('tr');
        ['الشهر', 'المستحق', 'المدفوع', 'الباقي', 'الحالة'].forEach(function (t) {
          var th = document.createElement('td');
          th.className = 'muted';
          th.style.fontSize = '13px';
          th.textContent = t;
          head.appendChild(th);
        });
        tbl.appendChild(head);
        mine.forEach(function (r) {
          var left = r.due - r.paid;
          totDue += r.due; totPaid += r.paid;
          var tr = document.createElement('tr');
          var late = left > 0.004 && r.due_on && new Date(r.due_on) < new Date();
          [day(r.month), money(r.due), money(r.paid), money(left), left <= 0.004 ? 'مسددة' : (late ? 'متأخرة' : 'مستحقة')].forEach(function (v, idx) {
            var td = document.createElement('td');
            td.textContent = v;
            if (idx === 4) td.style.color = left <= 0.004 ? '#15803d' : (late ? '#b91c1c' : '#92400e');
            tr.appendChild(td);
          });
          tbl.appendChild(tr);
        });
        box.appendChild(tbl);
      });
      var sum = document.createElement('div');
      sum.style.cssText = 'margin-top:10px;font-size:15px';
      var left = totDue - totPaid;
      sum.textContent = 'الإجمالي: ' + money(totDue) + ' — اتدفع: ' + money(totPaid) + ' — الباقي عليك: ' + money(left);
      box.appendChild(sum);
      return box;
    }

    function paint() {
      if (!st.done) return;
      var heads = document.querySelectorAll('h2,h3,h4');
      var host = null, card = null;
      for (var i = 0; i < heads.length; i++) {
        var t = (heads[i].textContent || '').trim();
        if (t === 'الاشتراك والدفع' || t === 'Fees & payment') { host = heads[i]; break; }
      }
      if (!host) return;
      card = host.closest('.card') || host.parentElement;
      var parent = card && card.parentElement;
      if (!parent || parent.querySelector('.qb-pfees')) return;
      parent.insertBefore(build(), card);
    }

    function tick() {
      var s = session();
      if (!s) return;
      load(s);
      paint();
    }
    setTimeout(tick, 3000);
    setInterval(tick, 2500);
    window.__qbParentFees = { state: st, tick: tick, paint: paint };
  } catch (e) {
    try { console.warn('[qb-parent-fees]', e); } catch (e2) {}
  }
})();


/* qb-link-request.js — a parent or a student whose account is not linked to any student sees one card on the
 * home screen explaining that, and a button «اطلب ربط حسابي». The button sends ONE short message to the
 * academy admin through the app's own chat (messages table, can_message already allows it, the admin sees it
 * with the bell), naming the person and the role. It writes nothing else and never repeats after the first send. */
(function () {
  try {
    var SB = 'https://cepwwgtnfefljgwmrwma.supabase.co';
    var KEY = 'sb_publishable_DMd9EaBCYomsCtVw2Xfv7g_u66hJ01q';
    var FLAG = 'qb-link-request-sent';
    var st = { busy: false, done: false, role: null, me: null, academy: null, linked: true };

    function session() {
      try {
        var raw = localStorage.getItem('sb-cepwwgtnfefljgwmrwma-auth-token');
        var s = raw ? JSON.parse(raw) : null;
        return s && s.access_token ? s : null;
      } catch (e) { return null; }
    }
    function me() {
      try { var m = JSON.parse(localStorage.getItem('lastme') || '{}'); return m && m.me ? m.me : null; } catch (e) { return null; }
    }
    function get(s, path) {
      return fetch(SB + '/rest/v1/' + path, { headers: { apikey: KEY, Authorization: 'Bearer ' + s.access_token } })
        .then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
    }
    function rpc(s, fn, body) {
      return fetch(SB + '/rest/v1/rpc/' + fn, {
        method: 'POST',
        headers: { apikey: KEY, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {})
      }).then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('http ' + r.status)); });
    }

    function load(s) {
      if (st.busy || st.done) return;
      var m = me();
      if (!m || !m.id) return;
      st.me = m;
      st.busy = true;
      get(s, 'memberships?select=role,academy_id&id=eq.' + encodeURIComponent(m.active_membership_id || '')).then(function (rows) {
        var mem = rows && rows[0];
        if (!mem || (mem.role !== 'parent' && mem.role !== 'student')) { st.done = true; st.busy = false; return; }
        st.role = mem.role;
        st.academy = mem.academy_id;
        return get(s, 'students?select=id&academy_id=eq.' + encodeURIComponent(mem.academy_id) + '&or=(parent_id.eq.' + m.id + ',profile_id.eq.' + m.id + ')').then(function (kids) {
          if (kids && kids.length) { st.linked = true; st.done = true; st.busy = false; return; }
          return get(s, 'student_guardians?select=student_id&guardian_id=eq.' + m.id).then(function (g) {
            st.linked = !!(g && g.length);
            st.done = true; st.busy = false;
          });
        });
      }).catch(function () { st.busy = false; st.done = true; });
    }

    function sentFlag() { try { return localStorage.getItem(FLAG) || ''; } catch (e) { return ''; } }
    function setFlag() { try { localStorage.setItem(FLAG, new Date().toISOString()); } catch (e) {} }

    function why(e) {
      var m = (e && e.message) || '';
      if (/already asked/.test(m)) return 'انت بعت طلب النهاردة، استنى لبكرة.';
      if (/already linked/.test(m)) return 'حسابك بقى مربوط بطالب، حدّث الصفحة.';
      if (/no admin/.test(m)) return 'مفيش مدير مسجّل في الأكاديمية، كلّمهم بره التطبيق.';
      if (/not allowed/.test(m)) return 'الطلب ده لولي الأمر والطالب بس.';
      return 'مقدرتش أبعت الطلب، جرّب تاني.';
    }

    function send(note, btn, s) {
      if (st.busy) return;
      st.busy = true;
      btn.disabled = true;
      btn.textContent = 'بيبعت…';
      rpc(s, 'request_link').then(function () {
        setFlag();
        btn.textContent = 'اتبعت ✓';
        note.textContent = 'الطلب وصل للمدير في الرسائل.';
        st.busy = false;
      }).catch(function (e) {
        btn.disabled = false;
        btn.textContent = 'اطلب ربط حسابي';
        note.textContent = why(e);
        st.busy = false;
        try { console.warn('[qb-link-request]', e && e.message); } catch (e2) {}
      });
    }

    function build() {
      var box = document.createElement('div');
      box.className = 'card qb-linkreq';
      box.style.cssText = 'margin:0 0 12px';
      var h = document.createElement('h3');
      h.textContent = st.role === 'parent' ? 'حسابك مش مربوط بطالب' : 'حسابك مش مربوط بملف طالب';
      box.appendChild(h);
      var p = document.createElement('div');
      p.className = 'muted';
      p.style.cssText = 'line-height:1.7';
      p.textContent = st.role === 'parent'
        ? 'مفيش طالب مربوط بحسابك، عشان كده الحصص والمتابعة والفواتير مش بتظهر لك. اطلب من الأكاديمية تربط حسابك بابنك، وهتلاقي كل حاجة بعد كده.'
        : 'مفيش ملف طالب مربوط بحسابك، عشان كده حصصك ومتابعتك مش بتظهر لك. اطلب من الأكاديمية تربط حسابك بملفك.';
      box.appendChild(p);
      var row = document.createElement('div');
      row.style.cssText = 'margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pri qb-linkreq-go';
      btn.style.cssText = 'padding:8px 14px;font-size:15px';
      var note = document.createElement('span');
      note.className = 'muted';
      note.style.cssText = 'font-size:13px';
      if (sentFlag()) { btn.disabled = true; btn.textContent = 'اتبعت ✓'; note.textContent = 'الطلب وصل للمدير في الرسائل.'; }
      else btn.textContent = 'اطلب ربط حسابي';
      btn.addEventListener('click', function () {
        var s = session();
        if (!s) { note.textContent = 'الجلسة انتهت، سجّل دخول تاني.'; return; }
        send(note, btn, s);
      });
      row.appendChild(btn);
      row.appendChild(note);
      box.appendChild(row);
      return box;
    }

    function onHome() {
      var btns = document.querySelectorAll('.layout button.on');
      for (var i = 0; i < btns.length; i++) {
        var t = (btns[i].textContent || '');
        if (t.indexOf('الرئيسية') >= 0 || t.indexOf('Home') >= 0) return true;
      }
      return false;
    }

    function paint() {
      if (!st.done || st.linked || !st.role) return;
      if (!onHome()) return;
      var main = document.querySelector('.layout') && document.querySelector('.layout').children[1];
      if (!main || main.querySelector('.qb-linkreq')) return;
      main.insertBefore(build(), main.firstChild);
    }

    function tick() {
      var s = session();
      if (!s) return;
      load(s);
      paint();
    }
    setTimeout(tick, 3200);
    setInterval(tick, 2000);
    window.__qbLinkReq = { state: st, tick: tick, paint: paint, build: build };
  } catch (e) {
    try { console.warn('[qb-link-request]', e); } catch (e2) {}
  }
})();


/* qb-balance-note.js — one plain line under the «رصيد الحصص» explanation: a negative balance means classes
 * were delivered and no payment was recorded, so nobody reads it as a debt the app made up. Text only. */
(function () {
  try {
    var TEXT = 'الرصيد السالب معناه حصص اتعملت ومفيش دفعة متسجلة — مش دين اخترعه البرنامج. سجّل الدفعة وعدد الحصص وهيرجع الرصيد.';
    function paint() {
      var heads = document.querySelectorAll('h3');
      for (var i = 0; i < heads.length; i++) {
        if ((heads[i].textContent || '').trim() !== 'رصيد الحصص') continue;
        var card = heads[i].parentElement;
        if (!card || card.querySelector('.qb-balnote')) return;
        var d = document.createElement('div');
        d.className = 'muted qb-balnote';
        d.style.cssText = 'margin-top:4px;line-height:1.7';
        d.textContent = TEXT;
        var anchor = heads[i].nextElementSibling;
        if (anchor) card.insertBefore(d, anchor.nextSibling);
        else card.appendChild(d);
        return;
      }
    }
    setTimeout(paint, 3000);
    setInterval(paint, 2000);
    window.__qbBalNote = { paint: paint };
  } catch (e) {
    try { console.warn('[qb-balance-note]', e); } catch (e2) {}
  }
})();


/* qb-schedule-ro.js — the student-file screen (and the family view of it) reads a `ro` flag that the deployed
 * pages chunk lost when it was built: the alias is dropped, so the screen throws ReferenceError R0 and shows the
 * crash screen. This restores the flag before the app module runs: read-only for a parent or a student (the
 * family view), editable for admin / supervisor / teacher, which is what the source does. */
(function () {
  try {
    function role() {
      try {
        var m = JSON.parse(localStorage.getItem('lastme') || '{}');
        var me = m.me || {}, mems = m.mems || [];
        var cur = null;
        for (var i = 0; i < mems.length; i++) if (mems[i] && mems[i].id === me.active_membership_id) { cur = mems[i]; break; }
        if (!cur && mems.length) cur = mems[0];
        return (cur && cur.role) || '';
      } catch (e) { return ''; }
    }
    Object.defineProperty(window, 'R0', {
      configurable: true,
      enumerable: false,
      get: function () { var r = role(); return r === 'parent' || r === 'student'; }
    });
  } catch (e) { try { console.warn('[qb-schedule-ro]', e); } catch (e2) {} }
})();


/* qb-people-count.js — «أولياء الأمور وحسابات الدخول» paints «الكل (0)» before the memberships arrive, so the
 * screen looks empty and the count looks wrong for a second or more on a slow phone. This hides that one chip
 * until the person cards are on screen, then lets the app's own number show. It never rewrites the chip's text:
 * writing text into a React node stops the app updating it. Display only: no query, no write. */
(function () {
  try {
    var started = Date.now();
    var RE = /^الكل \(/;
    function tick() {
      var over = Date.now() - started > 8000;
      var body = document.body ? (document.body.innerText || '') : '';
      var loaded = body.indexOf('رقم الدخول:') >= 0 || body.indexOf('غيّر الدور') >= 0;
      var nodes = document.querySelectorAll('button,span,div,a,li');
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (el.children.length) continue;
        if (!RE.test((el.textContent || '').trim())) continue;
        if (loaded || over) { if (el.style.visibility === 'hidden') el.style.visibility = ''; }
        else if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden';
        return;
      }
    }
    setInterval(tick, 200);
    setTimeout(tick, 300);
  } catch (e) { try { console.warn('[qb-people-count]', e); } catch (e2) {} }
})();


/* qb-page-link.js — ?page=N for the mushaf.
 * Two halves, both outside the app:
 *  1. opening ...?app=mushaf&page=N lands on that page: before the app mounts, its own saved page key
 *     (u:<profile>:qf_page, or qf_page when nobody is signed in) is set to N, which is the same value the
 *     app writes when the reader turns pages, so the page is laid out by the app itself - nothing is pinned
 *     or re-fitted from outside. A page that is missing, not a number, or outside 1..604 changes nothing and
 *     the reader stays where he was.
 *  2. the address carries the page he is on: whenever the app writes a new page number, the address is
 *     updated in place with replaceState, so no history entries are added and the back button is untouched.
 * Mushaf only: the academy app never gets a page parameter. */
(function () {
  try {
    if (!/[?&]app=mushaf/.test(location.search)) return;
    var MAX = 604;
    var SEED = 'qb_page_seed';
    function pageKey() {
      try {
        var m = JSON.parse(localStorage.getItem('lastme') || '{}');
        var id = m && m.me && m.me.id;
        return id ? 'u:' + id + ':qf_page' : 'qf_page';
      } catch (e) { return 'qf_page'; }
    }
    function wanted() {
      var m = /[?&]page=(\d+)/.exec(location.search);
      if (!m) return 0;
      var n = +m[1];
      return n >= 1 && n <= MAX ? n : 0;
    }
    var want = wanted();
    if (want) {
      try { localStorage.setItem(pageKey(), String(want)); } catch (e) {}
    }
    var last = null;
    function sync() {
      try {
        var v = localStorage.getItem(pageKey());
        if (!v) return;
        var n = +v;
        if (!(n >= 1 && n <= MAX) || n === last) return;
        last = n;
        var u = new URL(location.href);
        if (u.searchParams.get('page') === String(n)) return;
        u.searchParams.set('page', String(n));
        history.replaceState(history.state || null, '', u.pathname + u.search + u.hash);
      } catch (e) {}
    }
    setInterval(sync, 700);
    setTimeout(sync, 1200);
    if (want) {
      setTimeout(function () {
        try {
          if (sessionStorage.getItem(SEED) === '1') return;
          var shown = +(localStorage.getItem(pageKey()) || 0);
          if (shown === want) return;
          var k = null;
          for (var i = 0; i < localStorage.length; i++) {
            var kk = localStorage.key(i);
            if (/(^|:)qf_page$/.test(kk)) { k = kk; break; }
          }
          if (!k) return;
          sessionStorage.setItem(SEED, '1');
          localStorage.setItem(k, String(want));
          location.replace(location.href);
        } catch (e) {}
      }, 3500);
    }
  } catch (e) { try { console.warn('[qb-page-link]', e); } catch (e2) {} }
})();



/* qb-tafsir-verse.js - the mushaf's single-ayah tafsir screen, and nothing else.
 *  1. The ayah itself, in the mushaf script, sits above its explanation, with the tafsir book's name as a small
 *     line over the explanation, so a verse and its tafsir can never be read as the same thing. The text comes
 *     from the same public quran.com endpoint the app already uses for the verse it shares.
 *  2. While that sheet is open the sheet's own ayah pair is hidden, and the page row that the mushaf draws at the
 *     bottom of the screen turns ayah by ayah instead of turning pages; the number between its two buttons keeps
 *     showing the page the ayah sits on and follows the ayah as it moves. The row goes back to turning pages the
 *     moment the sheet closes, and a screen with no such row is left exactly as it is.
 *  3. The tafsir's own text is never blanked while a new explanation arrives: the previous one stays on screen,
 *     dimmed, under a small loading line, and the fresh text takes over once it has settled. Nothing on the
 *     mushaf page itself is held back, no size is pinned, the frame and the bar do not move.
 * Every other screen keeps its own buttons and its own text. If anything here fails, the app stays as it is. */
(function () {
  try {
    var NAMES = {"الفاتحة": 1, "البقرة": 2, "آل عمران": 3, "النساء": 4, "المائدة": 5, "الأنعام": 6, "الأعراف": 7, "الأنفال": 8, "التوبة": 9, "يونس": 10, "هود": 11, "يوسف": 12, "الرعد": 13, "ابراهيم": 14, "الحجر": 15, "النحل": 16, "الإسراء": 17, "الكهف": 18, "مريم": 19, "طه": 20, "الأنبياء": 21, "الحج": 22, "المؤمنون": 23, "النور": 24, "الفرقان": 25, "الشعراء": 26, "النمل": 27, "القصص": 28, "العنكبوت": 29, "الروم": 30, "لقمان": 31, "السجدة": 32, "الأحزاب": 33, "سبإ": 34, "فاطر": 35, "يس": 36, "الصافات": 37, "ص": 38, "الزمر": 39, "غافر": 40, "فصلت": 41, "الشورى": 42, "الزخرف": 43, "الدخان": 44, "الجاثية": 45, "الأحقاف": 46, "محمد": 47, "الفتح": 48, "الحجرات": 49, "ق": 50, "الذاريات": 51, "الطور": 52, "النجم": 53, "القمر": 54, "الرحمن": 55, "الواقعة": 56, "الحديد": 57, "المجادلة": 58, "الحشر": 59, "الممتحنة": 60, "الصف": 61, "الجمعة": 62, "المنافقون": 63, "التغابن": 64, "الطلاق": 65, "التحريم": 66, "الملك": 67, "القلم": 68, "الحاقة": 69, "المعارج": 70, "نوح": 71, "الجن": 72, "المزمل": 73, "المدثر": 74, "القيامة": 75, "الانسان": 76, "المرسلات": 77, "النبإ": 78, "النازعات": 79, "عبس": 80, "التكوير": 81, "الإنفطار": 82, "المطففين": 83, "الإنشقاق": 84, "البروج": 85, "الطارق": 86, "الأعلى": 87, "الغاشية": 88, "الفجر": 89, "البلد": 90, "الشمس": 91, "الليل": 92, "الضحى": 93, "الشرح": 94, "التين": 95, "العلق": 96, "القدر": 97, "البينة": 98, "الزلزلة": 99, "العاديات": 100, "القارعة": 101, "التكاثر": 102, "العصر": 103, "الهمزة": 104, "الفيل": 105, "قريش": 106, "الماعون": 107, "الكوثر": 108, "الكافرون": 109, "النصر": 110, "المسد": 111, "الإخلاص": 112, "الفلق": 113, "الناس": 114};
    var mem = {}, vmem = {};
    function num(s) { return +String(s).replace(/[\u0660-\u0669]/g, function (d) { return '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'.indexOf(d); }); }
    function plain(b) { return String(b.textContent || '').replace(/\s+/g, ' ').trim(); }
    // the row's labels carry guillemets on either side of the word, so match the word, not the whole line
    function isPrev(b) { var t = plain(b); return t.length <= 12 && t.indexOf('السابقة') >= 0; }
    function isNext(b) { var t = plain(b); return t.length <= 12 && t.indexOf('التالية') >= 0; }
    function findSheet() {
      var all = document.querySelectorAll('[data-sheet]'), i;
      for (i = 0; i < all.length; i++) {
        var b = all[i].querySelector('b');
        var t = b ? plain(b) : '';
        var m = /^سورة (.+) — آية ([\u0660-\u06690-9]+)$/.exec(t);
        if (m && NAMES[m[1]]) return { root: all[i], head: t, s: NAMES[m[1]], a: num(m[2]) };
      }
      return null;
    }
    function contentBox(root) {
      var kids = root.children, i;
      for (i = 0; i < kids.length; i++) {
        if (String(kids[i].getAttribute('style') || '').indexOf('overflow-y') >= 0) return kids[i];
      }
      return null;
    }
    function rowsIn(root) {
      var btns = root.querySelectorAll('button'), rows = [], i;
      for (i = 0; i < btns.length; i++) {
        var b = btns[i];
        if (!isPrev(b) && !isNext(b)) continue;
        var row = b.parentElement;
        if (!row || rows.indexOf(row) >= 0) continue;
        if (/استماع|مشاركة|رجوع|إغلاق/.test(String(row.textContent || ''))) continue;
        rows.push(row);
      }
      return rows;
    }
    // the page row the mushaf draws at the bottom of the screen, outside every sheet
    function pageRow() {
      var kids = document.body.children, i, j;
      for (i = 0; i < kids.length; i++) {
        var el = kids[i];
        if (!el || el.getAttribute('data-sheet') || el.getAttribute('data-bar')) continue;
        // the app's root wraps the sheets and so carries their buttons too; the row being looked for holds no sheet
        if (el.id === 'root' || el.querySelector('[data-sheet]')) continue;
        var t = String(el.textContent || '').replace(/\s+/g, ' ');
        if (!/صفحة/.test(t) || !/السابقة/.test(t) || !/التالية/.test(t)) continue;
        var btns = el.querySelectorAll('button');
        var hasPrev = false, hasNext = false;
        for (j = 0; j < btns.length; j++) { if (isPrev(btns[j])) hasPrev = true; if (isNext(btns[j])) hasNext = true; }
        if (hasPrev && hasNext) return el;
      }
      return null;
    }
    function verse(s, a, cb) {
      var k = s + ':' + a;
      if (mem[k]) return cb(mem[k]);
      try {
        fetch('https://api.quran.com/api/v4/verses/by_key/' + k + '?fields=text_uthmani')
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) {
            var t = d && d.verse && d.verse.text_uthmani;
            if (!t) return;
            mem[k] = String(t);
            if (d.verse.page_number) vmem[k] = +d.verse.page_number;
            cb(mem[k]);
          })['catch'](function () {});
      } catch (e) {}
    }
    function putVerse(sh) {
      var b = contentBox(sh.root);
      if (!b) return;
      var old = b.querySelector('[data-qbv]');
      if (old && old.getAttribute('data-qbv') === sh.head) return;
      if (old) { var lb = old.nextElementSibling; if (lb && lb.hasAttribute('data-qbl')) lb.parentNode.removeChild(lb); b.removeChild(old); }
      var v = document.createElement('div');
      v.setAttribute('data-qbv', sh.head);
      v.style.cssText = 'font-size:1.15em;line-height:2.15;padding:2px 0 8px;border-bottom:1px solid rgba(128,128,128,.35);margin-bottom:8px;';
      b.insertBefore(v, b.firstChild);
      var book = '', btns = sh.root.querySelectorAll('button'), i;
      for (i = 0; i < btns.length; i++) {
        var bt = String(btns[i].textContent || '');
        if (bt.indexOf('▾') >= 0) { book = bt.replace('▾', '').trim(); break; }
      }
      var lab = document.createElement('div');
      lab.setAttribute('data-qbl', '1');
      lab.style.cssText = 'font-size:.8em;opacity:.75;margin-bottom:4px;';
      lab.textContent = book;
      var head = sh.head, s = sh.s, a = sh.a;
      verse(s, a, function (t) {
        var now = findSheet();
        if (!now || now.head !== head || !v.parentNode) return;
        v.textContent = '﴿' + t + '﴾';
        var last = b.lastElementChild;
        if (last && last !== v && String(last.className || '').indexOf('muted') < 0 && !b.querySelector('[data-qbl]')) b.insertBefore(lab, last);
      });
    }
    function forward(row) {
      var pb = row.querySelectorAll('button'), k;
      for (k = 0; k < pb.length; k++) {
        (function (btn) {
          if (btn.__qbf) return;
          btn.__qbf = 1;
          btn.addEventListener('click', function (ev) {
            var sh = findSheet();
            if (!sh) return; // sheet closed: the row turns pages again, untouched
            var wantPrev = isPrev(btn), wantNext = isNext(btn);
            if (!wantPrev && !wantNext) return;
            // the sheet redraws its own row for every ayah, so its buttons are looked up again on each click
            var rows = rowsIn(sh.root), ar = rows.length ? rows[0] : null;
            if (!ar) return;
            var nb = ar.querySelectorAll('button'), target = null, i;
            for (i = 0; i < nb.length; i++) {
              if (wantPrev && isPrev(nb[i])) target = nb[i];
              if (wantNext && isNext(nb[i])) target = nb[i];
            }
            if (!target) return;
            ev.preventDefault();
            ev.stopPropagation();
            target.click();
          }, true);
        })(pb[k]);
      }
    }
    // The footer's number belongs to the app and the app rewrites it on its own, so while the tafsir is open the
    // ayah's page is put back the instant the app overwrites it, before anything is painted.
    var numWant = '', numGuard = false, numMo = null;
    function applyNum() {
      if (!numWant) return;
      var s = document.getElementById('qb-pf-num');
      if (!s) return;
      if (plain(s) !== numWant) { numGuard = true; s.textContent = numWant; numGuard = false; }
    }
    function setPage(row, n) {
      if (!n) return;
      numWant = '\u0635\u0641\u062d\u0629 ' + (+n).toLocaleString('ar-EG');
      applyNum();
      if (numMo) return;
      try {
        var host = document.getElementById('qb-pfoot') || row;
        numMo = new MutationObserver(function () { if (!numGuard) applyNum(); });
        numMo.observe(host, { childList: true, subtree: true, characterData: true });
      } catch (e) {}
    }
    function nameRow(sh) {
      var rows = rowsIn(sh.root), ayahRow = rows.length ? rows[0] : null;
      var pr = pageRow();
      if (!pr || !ayahRow) return;
      ayahRow.style.display = 'none';
      ayahRow.setAttribute('data-qbhide', '1');
      forward(pr);
      var k = sh.s + ':' + sh.a;
      if (vmem[k]) { setPage(pr, vmem[k]); return; }
      try {
        fetch('https://api.quran.com/api/v4/verses/by_key/' + k + '?fields=text_uthmani')
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) {
            var n = d && d.verse && d.verse.page_number;
            if (!n) return;
            vmem[k] = +n;
            var now = findSheet();
            if (now && now.head === sh.head) setPage(pr, +n);
          })['catch'](function () {});
      } catch (e) {}
    }
    function tick() {
      try {
        watch();
        watchSheets();
        var sh = findSheet();
        if (!sh) { if (ghost) dropGhost(); numWant = ''; return; }
        if (ghost && ghostHead && sh.head !== ghostHead) dropGhost();
        putVerse(sh);
        nameRow(sh);
      } catch (e) {}
    }
    // The tafsir's own text is never blanked. While a new explanation is still arriving the previous one stays on
    // screen, dimmed, under a small "loading the tafsir" line; the fresh text takes its place once it settles.
    // Nothing on the mushaf page itself is held back, no size is pinned, and no element is covered except the
    // tafsir panel's own area, which is what the reader is looking at anyway.
    var hs = document.createElement('style');
    hs.textContent = '[data-qbhide]{display:none !important}';
    (document.head || document.documentElement).appendChild(hs);
    var ghost = null, ghostHead = '', lastText = '', sheetWatched = null, sheetMo = null, sheetTmr = 0, sheetBox = null;
    function bgOf(el) {
      var e = el;
      while (e && e.nodeType === 1) {
        var c = '';
        try { c = window.getComputedStyle(e).backgroundColor; } catch (x) {}
        if (c && c !== 'transparent' && c !== 'rgba(0, 0, 0, 0)') return c;
        e = e.parentElement;
      }
      return '#fff';
    }
    function dropGhost() {
      if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
      ghost = null; ghostHead = '';
    }
    function showGhost() {
      if (ghost || !sheetWatched || !sheetBox) return;
      var sh = findSheet();
      if (!sh) return;
      var br = sheetBox.getBoundingClientRect();
      if (!br.width || !br.height) return;
      var cs = window.getComputedStyle(sheetBox);
      var g = document.createElement('div');
      g.setAttribute('data-qbg', '1');
      g.style.cssText = 'position:fixed;z-index:2147483000;overflow:hidden;pointer-events:none;' +
        'left:' + br.left + 'px;top:' + br.top + 'px;width:' + br.width + 'px;height:' + br.height + 'px;' +
        'padding:' + cs.paddingTop + ' ' + cs.paddingRight + ' ' + cs.paddingBottom + ' ' + cs.paddingLeft + ';' +
        'box-sizing:border-box;text-align:right;direction:rtl;background:' + bgOf(sheetBox) + ';' +
        'font-family:' + cs.fontFamily + ';font-size:' + cs.fontSize + ';line-height:' + cs.lineHeight + ';color:' + cs.color + ';';
      var ind = document.createElement('div');
      ind.textContent = '\u23f3 \u062c\u0627\u0631\u064a \u062a\u062d\u0645\u064a\u0644 \u0627\u0644\u062a\u0641\u0633\u064a\u0631\u2026';
      ind.style.cssText = 'font-size:.82em;opacity:.75;margin-bottom:6px;';
      g.appendChild(ind);
      if (lastText) {
        var t = document.createElement('div');
        t.textContent = lastText;
        t.style.cssText = 'opacity:.4;white-space:pre-wrap;';
        g.appendChild(t);
      }
      document.body.appendChild(g);
      ghost = g; ghostHead = sh.head;
    }
    function sheetSettle() {
      showGhost();
      clearTimeout(sheetTmr);
      sheetTmr = setTimeout(function () {
        try {
          if (sheetBox) lastText = String(sheetBox.innerText || '').replace(/\n{3,}/g, '\n\n').trim();
        } catch (e) {}
        dropGhost();
      }, 420);
    }
    function watchSheets() {
      var all = document.querySelectorAll('[data-sheet]'), i, pick = null;
      for (i = 0; i < all.length; i++) {
        var t = String(all[i].innerText || '').replace(/\s+/g, ' ');
        if (t.indexOf('\u0627\u0644\u062a\u0641\u0633\u064a\u0631') >= 0 || /\u0633\u0648\u0631\u0629 .+ \u2014 \u0622\u064a\u0629 /.test(t)) { pick = all[i]; break; }
      }
      if (!pick || pick === sheetWatched) return;
      sheetWatched = pick;
      dropGhost();
      lastText = '';
      try {
        if (sheetMo) sheetMo.disconnect();
        var box = null, kids = pick.children, k;
        for (k = 0; k < kids.length; k++) if (String(kids[k].getAttribute('style') || '').indexOf('overflow-y') >= 0) box = kids[k];
        sheetBox = box;
        if (!box) return;
        sheetMo = new MutationObserver(function () { sheetSettle(); });
        sheetMo.observe(box, { childList: true, subtree: true, characterData: true });
      } catch (e) {}
    }
    function watch() { /* the mushaf page's own lines are left exactly as the app draws them */ }
    watch();
    setInterval(tick, 700);
    setTimeout(tick, 600);
  } catch (e) { try { console.warn('[qb-tafsir-verse]', e); } catch (e2) {} }
})();

/* qb-trial-sync.js - hands a registration request's trial over to the teacher's trial screen, and nothing else.
 * The request screen saves «مدرس التجريبية» and «معاد التجريبية» on the request only, while the teacher's
 * «الحصة التجريبية» screen reads the separate trial_sessions table, so a trial the admin assigned never reached
 * the teacher. After a save of either field has gone through, this block reads the request back and, when it holds
 * both a teacher and a time, writes the matching trial_sessions row: one row per request, found again by a marker
 * line in its notes, so a second save changes that row (teacher, time, name) and never adds another. A row the
 * teacher has already marked done or cancelled is left alone. Clearing a field deletes nothing.
 * It acts only on requests created after it went live (2026-12-08 21:00 Cairo); older requests are never given a row.
 * It only watches; every request goes through exactly as before, and if anything here fails the app is unchanged. */
(function () {
  try {
    if (window.__qbTrialSync) return;
    window.__qbTrialSync = 1;
    var orig = window.fetch;
    var chain = {};
    var CUTOFF = Date.parse('2026-12-08T19:00:00Z');
    function hdr(init, req, name) {
      try {
        var h = init && init.headers;
        if (!h && req && req.headers) h = req.headers;
        if (!h) return '';
        if (typeof h.get === 'function') return h.get(name) || '';
        for (var k in h) if (k.toLowerCase() === name.toLowerCase()) return h[k];
      } catch (e) {}
      return '';
    }
    function mark(id) { return '\u0645\u0646 \u0637\u0644\u0628 \u0627\u0644\u062a\u0633\u062c\u064a\u0644 #' + String(id).slice(0, 8); }
    function call(base, method, path, hs, body) {
      var o = { method: method, headers: { apikey: hs.apikey, Authorization: hs.auth, 'Content-Type': 'application/json', Prefer: 'return=representation' } };
      if (body) o.body = JSON.stringify(body);
      return orig.call(window, base + path, o).then(function (r) { return r.ok ? r.json().catch(function () { return []; }) : null; });
    }
    function sync(base, id, hs) {
      return call(base, 'GET', '/rest/v1/registration_requests?id=eq.' + encodeURIComponent(id) + '&select=id,academy_id,full_name,trial_teacher_id,trial_at,created_at', hs).then(function (rows) {
        var r = rows && rows[0];
        if (!r || !r.trial_teacher_id || !r.trial_at) return;
        // only requests made after this went live: a request that already existed is never given a trial row by this block
        if (!r.created_at || new Date(r.created_at).getTime() < CUTOFF) return;
        var m = mark(r.id);
        var find = '/rest/v1/trial_sessions?academy_id=eq.' + encodeURIComponent(r.academy_id) + '&notes=eq.' + encodeURIComponent(m) + '&select=id,status,teacher_id,scheduled_at,student_name';
        return call(base, 'GET', find, hs).then(function (ex) {
          if (ex === null) return;
          var t = new Date(r.trial_at).toISOString();
          if (ex.length) {
            var row = ex[0];
            if (row.status !== 'scheduled') return;
            if (row.teacher_id === r.trial_teacher_id && new Date(row.scheduled_at).toISOString() === t && row.student_name === r.full_name) return;
            return call(base, 'PATCH', '/rest/v1/trial_sessions?id=eq.' + encodeURIComponent(row.id), hs, { teacher_id: r.trial_teacher_id, scheduled_at: t, student_name: r.full_name });
          }
          return call(base, 'POST', '/rest/v1/trial_sessions', hs, { academy_id: r.academy_id, student_name: r.full_name, teacher_id: r.trial_teacher_id, scheduled_at: t, notes: m, status: 'scheduled' });
        });
      });
    }
    window.fetch = function (input, init) {
      var p = orig.apply(this, arguments);
      try {
        var url = typeof input === 'string' ? input : (input && input.url) || '';
        var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        if (method !== 'PATCH' || url.indexOf('/rest/v1/registration_requests') < 0) return p;
        var idm = /[?&]id=eq\.([0-9a-fA-F-]{36})/.exec(url);
        if (!idm) return p;
        var body = init && init.body;
        if (typeof body !== 'string' || (body.indexOf('trial_teacher_id') < 0 && body.indexOf('trial_at') < 0)) return p;
        var apikey = hdr(init, input, 'apikey'), auth = hdr(init, input, 'authorization');
        if (!apikey || !auth) return p;
        var base = url.slice(0, url.indexOf('/rest/v1/'));
        var id = idm[1], hs = { apikey: apikey, auth: auth };
        p.then(function (res) {
          if (!res || !res.ok) return;
          chain[id] = (chain[id] || Promise.resolve()).then(function () { return sync(base, id, hs); })['catch'](function () {});
        }, function () {});
      } catch (e) {}
      return p;
    };
  } catch (e) { try { console.warn('[qb-trial-sync]', e); } catch (e2) {} }
})();
