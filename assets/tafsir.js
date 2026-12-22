/* التفسير — صفحة التفسير داخل الأكاديمية، وبديل عنصر «المصحف» في القائمة.
   -----------------------------------------------------------------------------
   • الفلاج: mushaf (افتراضي false) — لما يرجع true يرجع عنصر «المصحف» زي ما كان،
     والصفحة دي تتشال من القائمة. tafsir (افتراضي true) — عنصر «التفسير» في القائمة.
   • تغيير الفلاج من غير نشر: ?flags=mushaf:1  أو  qlmsFlag('mushaf',1)  أو localStorage.qlms_flags
     (شكل القيمة: {"mushaf":true}).
   • الرجوع الكامل: شيل <script src="./assets/tafsir.js?v=222"> من index.html.
   • البيانات: assets/tafsir/index.json (فهرس السور) + ملف لكل سورة بنفس شكل
     assets/tafsir/surah-090.json (surah / ayahs[20] / fields_ar).
   • مفيش أي تغيير في كود المصحف نفسه ولا في تطبيق مصحف بدران المستقل.
*/
(function () {
  'use strict';
  if (window.__qfTafsir) return;
  window.__qfTafsir = 1;

  /* ---------- الفلاج ---------- */
  var DEFAULTS = { mushaf: false, tafsir: true };
  var FLAGS = Object.assign({}, DEFAULTS, window.QLMS_FLAGS || {});
  try {
    var saved = JSON.parse(localStorage.getItem('qlms_flags') || '{}');
    Object.keys(saved).forEach(function (k) { FLAGS[k] = !!saved[k]; });
  } catch (e) {}
  try {
    var q = /[?&]flags=([^&#]+)/.exec(location.search);
    if (q) {
      decodeURIComponent(q[1]).split(',').forEach(function (kv) {
        var p = kv.split(':');
        if (p.length === 2) FLAGS[p[0].trim()] = !/^(0|false|off|no)$/i.test(p[1].trim());
      });
    }
  } catch (e) {}
  window.QLMS_FLAGS = FLAGS;
  window.qlmsFlag = function (name, value) {
    FLAGS[name] = !!value;
    try { localStorage.setItem('qlms_flags', JSON.stringify(FLAGS)); } catch (e) {}
    applyNav();
    return FLAGS[name];
  };

  var V = '';
  try {
    var sc = document.currentScript || document.querySelector('script[src*="tafsir.js"]');
    if (sc) { var m = /[?&]v=([^&]+)/.exec(sc.src); if (m) V = m[1]; }
  } catch (e) {}
  function dataUrl(p) { return 'assets/tafsir/' + p + (V ? '?v=' + encodeURIComponent(V) : ''); }

  /* ---------- عنصر القائمة ---------- */
  var MUSH = 'المصحف', TAF = 'التفسير';
  var ATTR = 'data-qf-tafsir';

  function applyNav() {
    var btns = document.querySelectorAll('.nav button');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i], t = b.textContent || '';
      var mine = b.hasAttribute(ATTR);
      if (!mine && t.indexOf(MUSH) < 0) continue;
      if (FLAGS.mushaf) {                      // المصحف رجع: سيب العنصر زي ما هو
        if (mine) { b.removeAttribute(ATTR); b.textContent = '📗 ' + MUSH; }
        b.style.display = '';
        continue;
      }
      if (!FLAGS.tafsir) {                     // مفيش بديل: اخفي العنصر بس
        b.style.display = 'none';
        continue;
      }
      b.style.display = '';
      b.setAttribute(ATTR, '1');
      if (t.indexOf(TAF) < 0) b.textContent = '📗 ' + TAF;
    }
  }

  var pending = false;
  function scheduleNav() {
    if (pending) return;
    pending = true;
    (window.requestAnimationFrame || setTimeout)(function () { pending = false; applyNav(); }, 0);
  }
  function startObserver() {
    applyNav();
    if (!window.MutationObserver) return;
    new MutationObserver(scheduleNav).observe(document.documentElement, {
      childList: true, subtree: true, characterData: true
    });
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b = t.closest('.nav button[' + ATTR + ']');
    if (!b || FLAGS.mushaf) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    var drawer = document.querySelector('.nav.open');
    if (drawer) drawer.classList.remove('open');
    openTafsir();
  }, true);

  /* ---------- ستايل الصفحة ---------- */
  var SAW_B64 = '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';
  var CSS = '@font-face{font-family:QF-SAW;src:url(data:font/woff2;base64,' + SAW_B64 + ') format("woff2");unicode-range:U+FDFA;font-display:block}'

    + '#qf-tafsir{position:fixed;inset:0;z-index:2147483200;background:#f4efe6;color:#1f2a24;'
    + 'display:flex;flex-direction:column;direction:rtl;font-family:Segoe UI,Tahoma,"Noto Naskh Arabic",QF-SAW,sans-serif}'
    + '#qf-tafsir *{box-sizing:border-box}'
    + '#qf-tafsir .qf-bar{flex:0 0 auto;background:#14532d;color:#fff;display:flex;align-items:center;gap:8px;padding:8px 10px;'
    + 'padding-top:calc(8px + env(safe-area-inset-top))}'
    + '#qf-tafsir .qf-bar b{font-size:17px}'
    + '#qf-tafsir .qf-bar .qf-x{margin-inline-start:auto;background:#ffffff26;color:#fff;border:0;border-radius:9px;'
    + 'height:36px;min-width:36px;padding:0 12px;font:inherit;font-size:14px;cursor:pointer}'
    + '#qf-tafsir .qf-bar .qf-back{background:#ffffff26;color:#fff;border:0;border-radius:9px;height:36px;padding:0 12px;'
    + 'font:inherit;font-size:14px;cursor:pointer}'
    + '#qf-tafsir .qf-pick{flex:0 0 auto;display:flex;gap:8px;padding:8px 10px;background:#efe9dc;border-bottom:1px solid #e3dccb}'
    + '#qf-tafsir .qf-pick label{flex:1 1 0;min-width:0;display:flex;align-items:center;gap:6px;font-size:13px;color:#5c5747}'
    + '#qf-tafsir .qf-pick select{flex:1 1 auto;min-width:0;height:40px;font:inherit;font-size:15px;padding:0 8px;'
    + 'border:1px solid #d9d2bf;border-radius:9px;background:#fff;color:#1f2a24}'
    + '#qf-tafsir .qf-body{flex:1 1 auto;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:10px 10px 18px}'
    + '#qf-tafsir .qf-inner{max-width:760px;margin:0 auto}'
    + '#qf-tafsir .qf-surah{font-size:13px;color:#7a7461;margin:2px 0 8px;text-align:center}'
    + '#qf-tafsir .qf-ayah{background:#fffdf5;border:1px solid #e2d6b0;border-radius:12px;padding:14px 12px;margin-bottom:12px;'
    + 'font-family:"Noto Naskh Arabic","Traditional Arabic",QF-SAW,serif;font-size:23px;line-height:2;text-align:center}'
    + '#qf-tafsir .qf-ayah .qf-num{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;'
    + 'border-radius:50%;background:#14532d;color:#fff;font-family:inherit;font-size:13px;vertical-align:middle;margin-inline-end:6px}'
    + '#qf-tafsir .qf-card{background:#fff;border:1px solid #e3dccb;border-radius:12px;padding:12px;margin-bottom:10px}'
    + '#qf-tafsir .qf-card h4{margin:0 0 8px;font-size:15px;color:#14532d;display:flex;align-items:center;gap:6px}'
    + '#qf-tafsir .qf-card p{margin:0;font-size:16px;line-height:1.95}'
    + '#qf-tafsir .qf-card ul{margin:0;padding-inline-start:18px}'
    + '#qf-tafsir .qf-card li{font-size:16px;line-height:1.9;margin-bottom:4px}'
    + '#qf-tafsir .qf-w{margin:0;font-size:15px}'
    + '#qf-tafsir .qf-w div{display:flex;gap:8px;padding:6px 0;border-bottom:1px dashed #ece4cf}'
    + '#qf-tafsir .qf-w div:last-child{border-bottom:0}'
    + '#qf-tafsir .qf-w b{color:#14532d;flex:0 0 auto;font-family:"Noto Naskh Arabic","Traditional Arabic",QF-SAW,serif;font-size:18px}'
    + '#qf-tafsir .qf-w span{flex:1 1 auto;line-height:1.8}'
    + '#qf-tafsir .qf-nav{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:8px 10px;'
    + 'padding-bottom:calc(8px + env(safe-area-inset-bottom));background:#efe9dc;border-top:1px solid #e3dccb}'
    + '#qf-tafsir .qf-nav button{flex:1 1 0;height:56px;min-height:56px;max-height:56px;border-radius:10px;font:inherit;'
    + 'font-size:16px;font-weight:700;cursor:pointer;border:1px solid #15803d;background:#fff;color:#15803d}'
    + '#qf-tafsir .qf-nav button.pri{background:#15803d;color:#fff;border-color:#15803d}'
    + '#qf-tafsir .qf-nav button[disabled]{opacity:.45;cursor:default}'
    + '#qf-tafsir .qf-nav .qf-count{flex:0 0 auto;min-width:56px;text-align:center;font-size:14px;color:#5c5747}'
    + '#qf-tafsir .qf-soon{background:#fff;border:1px solid #e3dccb;border-radius:12px;padding:22px 14px;text-align:center;color:#7a7461;font-size:15px;line-height:1.9}'
    + '#qf-tafsir .qf-err{background:#fdecec;border:1px solid #f0c4c4;color:#8a2020;border-radius:12px;padding:14px;font-size:15px;text-align:center}'
    + '#qf-tafsir .qf-err button{margin-top:10px;height:44px;padding:0 18px;border-radius:10px;border:0;background:#8a2020;color:#fff;font:inherit;font-size:15px}'
    + 'html[data-night="1"] #qf-tafsir{background:#0f1214;color:#e6e1d3}'
    + 'html[data-night="1"] #qf-tafsir .qf-pick,html[data-night="1"] #qf-tafsir .qf-nav{background:#141a1c;border-color:#2b3236}'
    + 'html[data-night="1"] #qf-tafsir .qf-pick label{color:#9aa39c}'
    + 'html[data-night="1"] #qf-tafsir .qf-pick select{background:#101618;color:#e6e1d3;border-color:#39434a}'
    + 'html[data-night="1"] #qf-tafsir .qf-card,html[data-night="1"] #qf-tafsir .qf-soon{background:#171d1f;border-color:#2b3236;color:#e6e1d3}'
    + 'html[data-night="1"] #qf-tafsir .qf-card h4{color:#8fd6a4}'
    + 'html[data-night="1"] #qf-tafsir .qf-ayah{background:#101618;border-color:#2b3236}'
    + 'html[data-night="1"] #qf-tafsir .qf-w div{border-bottom-color:#2b3236}'
    + 'html[data-night="1"] #qf-tafsir .qf-w b{color:#8fd6a4}'
    + 'html[data-night="1"] #qf-tafsir .qf-nav button{background:#141a1c;color:#8fd6a4;border-color:#2f7d4a}'
    + 'html[data-night="1"] #qf-tafsir .qf-nav button.pri{background:#15803d;color:#fff;border-color:#15803d}';

  function addCss() {
    if (document.getElementById('qf-tafsir-css')) return;
    var s = document.createElement('style');
    s.id = 'qf-tafsir-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ---------- الصفحة ---------- */
  var el = null, index = null, surah = null, state = { n: 78, a: 1 };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function ar(n) { return String(n).replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); }

  function loadPos() {
    try {
      var p = JSON.parse(localStorage.getItem('qf_tafsir_pos') || 'null');
      if (p && p.n) state = { n: p.n, a: p.a || 1 };
    } catch (e) {}
  }
  function savePos() {
    try { localStorage.setItem('qf_tafsir_pos', JSON.stringify(state)); } catch (e) {}
  }

  function build() {
    addCss();
    if (el) return el;
    el = document.createElement('div');
    el.id = 'qf-tafsir';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'التفسير');
    el.innerHTML = ''
      + '<div class="qf-bar"><button class="qf-back" type="button" aria-label="رجوع">→ رجوع</button>'
      + '<b>التفسير</b><button class="qf-x" type="button" aria-label="إغلاق">✕</button></div>'
      + '<div class="qf-pick"><label>السورة<select class="qf-s" aria-label="السورة"></select></label>'
      + '<label>الآية<select class="qf-a" aria-label="الآية"></select></label></div>'
      + '<div class="qf-body"><div class="qf-inner"></div></div>'
      + '<div class="qf-nav"><button class="qf-prev" type="button">الآية السابقة</button>'
      + '<span class="qf-count"></span><button class="qf-next pri" type="button">الآية التالية</button></div>';
    document.body.appendChild(el);
    el.querySelector('.qf-back').onclick = close;
    el.querySelector('.qf-x').onclick = close;
    el.querySelector('.qf-prev').onclick = function () { go(state.a - 1); };
    el.querySelector('.qf-next').onclick = function () { go(state.a + 1); };
    el.querySelector('.qf-s').onchange = function () {
      var n = Number(this.value);
      state = { n: n, a: 1 };
      savePos();
      loadSurah(n);
    };
    el.querySelector('.qf-a').onchange = function () { go(Number(this.value)); };
    return el;
  }

  function openTafsir() {
    build();
    el.style.display = 'flex';
    document.documentElement.style.overflow = 'hidden';
    loadPos();
    var m = /^#tafsir(?:\/(\d+))?(?:\/(\d+))?/.exec(location.hash || '');   // #tafsir/90/5
    if (m && m[1]) state = { n: Number(m[1]), a: Number(m[2] || 1) };
    if (!index) fetchIndex(); else { renderSurahPicker(); loadSurah(state.n); }
  }
  function close() {
    if (!el) return;
    el.style.display = 'none';
    document.documentElement.style.overflow = '';
    if (/^#tafsir/.test(location.hash)) {
      try { history.back(); } catch (e) { location.hash = ''; }
    }
  }

  function fetchIndex() {
    var body = el.querySelector('.qf-inner');
    body.innerHTML = '<div class="qf-soon">... جاري التحميل</div>';
    fetch(dataUrl('index.json'), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (j) {
        index = j;
        renderSurahPicker();
        loadSurah(state.n || 78);
      })
      .catch(function () {
        body.innerHTML = '<div class="qf-err">مش قادر أحمّل بيانات التفسير.<br>اتأكد من النت وجرّب تاني.'
          + '<br><button type="button" class="qf-retry">إعادة المحاولة</button></div>';
        var b = body.querySelector('.qf-retry');
        if (b) b.onclick = function () { index = null; fetchIndex(); };
      });
  }

  function renderSurahPicker() {
    var sel = el.querySelector('.qf-s');
    if (!sel || !index) return;
    sel.innerHTML = (index.surahs || []).map(function (s) {
      var soon = !s.file;
      return '<option value="' + s.n + '"' + (soon ? ' disabled' : '') + (s.n === state.n ? ' selected' : '') + '>'
        + esc(ar(s.n) + '. ' + s.name + (soon ? ' — قريبًا' : '')) + '</option>';
    }).join('');
  }

  function renderAyahPicker(count) {
    var sel = el.querySelector('.qf-a');
    var out = '';
    for (var i = 1; i <= count; i++) out += '<option value="' + i + '"' + (i === state.a ? ' selected' : '') + '>' + esc(ar(i)) + '</option>';
    sel.innerHTML = out;
  }

  function pad3(n) { return ('00' + n).slice(-3); }
  function fileFor(n) { return 'surah-' + pad3(n) + '.json'; }
  function entryFor(n) { return (index && index.surahs || []).filter(function (s) { return s.n === n; })[0]; }

  // A surah's file comes from the index; if the index has no file for it, try the conventional name once
  // (surah-078.json …), so a file that lands without an index entry still works. Found files are remembered
  // for this visit and their option is enabled.
  function probeFile(n) {
    var e = entryFor(n);
    if (e && e.file) return Promise.resolve(e.file);
    var f = fileFor(n);
    return fetch(dataUrl(f), { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) return null;
        if (e) e.file = f;
        var opt = el.querySelector('.qf-s option[value="' + n + '"]');
        if (opt) { opt.disabled = false; opt.textContent = esc(ar(n) + '. ' + (e ? e.name : '') ); }
        return f;
      })
      .catch(function () { return null; });
  }

  // The requested surah has no file: open the first surah that has one (the book starts at 78), never a wrong surah under the right name.
  // The picker always shows the surah actually displayed, so nothing is shown under the wrong name.
  function fallbackFor(n) {
    var avail = (index && index.surahs || []).filter(function (s) { return s.file && s.n !== n; })
      .map(function (s) { return s.n; }).sort(function (a, b) { return a - b; });
    var i = 0;
    function next() {
      if (i >= avail.length) return Promise.resolve(null);
      var c = avail[i++];
      return probeFile(c).then(function (f) { return f ? c : next(); });
    }
    return next();
  }

  function loadSurah(n, isFallback) {
    var body = el.querySelector('.qf-inner');
    var bar = el.querySelector('.qf-nav');
    if (bar) bar.style.display = 'flex';
    var entry = entryFor(n);
    surah = null;
    el.querySelector('.qf-a').disabled = true;
    el.querySelector('.qf-prev').disabled = true;
    el.querySelector('.qf-next').disabled = true;
    el.querySelector('.qf-count').textContent = '';
    if (!entry) { body.innerHTML = '<div class="qf-err">السورة مش موجودة في الفهرس.</div>'; return; }
    body.innerHTML = '<div class="qf-soon">... جاري التحميل</div>';
    probeFile(n).then(function (file) {
      if (!file) {
        if (isFallback) return showSoon(entry, bar);
        return fallbackFor(n).then(function (fb) {
          if (!fb) return showSoon(entry, bar);
          state = { n: fb, a: 1 };
          savePos();
          renderSurahPicker();
          loadSurah(fb, true);
        });
      }
      return fetch(dataUrl(file), { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
        .then(function (j) {
          surah = j;
          var count = (j.ayahs || []).length;
          if (!count) throw new Error('empty');
          if (state.a > count) state.a = 1;
          renderAyahPicker(count);
          el.querySelector('.qf-a').disabled = false;
          render();
        })
        .catch(function () {
          body.innerHTML = '<div class="qf-err">مش قادر أحمّل تفسير السورة دي.<br>جرّب تاني.'
            + '<br><button type="button" class="qf-retry">إعادة المحاولة</button></div>';
          var b = body.querySelector('.qf-retry');
          if (b) b.onclick = function () { loadSurah(n); };
        });
    });
  }

  function showSoon(entry, bar) {
    el.querySelector('.qf-a').disabled = true;
    el.querySelector('.qf-a').innerHTML = '<option>—</option>';
    if (bar) bar.style.display = 'none';
    el.querySelector('.qf-inner').innerHTML = '<div class="qf-soon"><b>' + esc(entry.name)
      + '</b><br>تفسير السورة دي لسه مجاش.<br>قريبًا إن شاء الله.</div>';
  }

  function go(a) {
    if (!surah) return;
    var count = surah.ayahs.length;
    if (a < 1 || a > count) return;
    state.a = a;
    savePos();
    el.querySelector('.qf-a').value = String(a);
    render();
    var b = el.querySelector('.qf-body');
    if (b) b.scrollTop = 0;
  }

  function render() {
    if (!surah) return;
    var meta = surah.surah || {};
    var a = surah.ayahs.filter(function (x) { return Number(x.ayah) === Number(state.a); })[0] || surah.ayahs[0];
    var count = surah.ayahs.length;
    var words = (a.meanings || []).map(function (m) {
      return '<div><b>' + esc(m.word) + '</b><span>' + esc(m.meaning) + '</span></div>';
    }).join('');
    var must = (a.mustafad || []).map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('');
    var html = ''
      + '<div class="qf-surah">' + esc('سورة ' + (meta.name || '') + ' · ' + (meta.revelation || '') + ' · ' + ar(count) + ' آية') + '</div>'
      + '<div class="qf-ayah"><span class="qf-num">' + esc(ar(a.ayah)) + '</span>' + esc(a.text) + '</div>'
      + (words ? '<div class="qf-card"><h4>معاني الكلمات</h4><div class="qf-w">' + words + '</div></div>' : '')
      + (a.tafsir ? '<div class="qf-card"><h4>تفسير الآية</h4><p>' + esc(a.tafsir) + '</p></div>' : '')
      + (a.idaha ? '<div class="qf-card"><h4>إضاءة</h4><p>' + esc(a.idaha) + '</p></div>' : '')
      + (must ? '<div class="qf-card"><h4>المستفاد من الآية</h4><ul>' + must + '</ul></div>' : '')
      + (a.duty ? '<div class="qf-card"><h4>واجب عملي</h4><p>' + esc(a.duty) + '</p></div>' : '');
    el.querySelector('.qf-inner').innerHTML = html;
    el.querySelector('.qf-count').textContent = ar(state.a) + ' / ' + ar(count);
    el.querySelector('.qf-prev').disabled = state.a <= 1;
    el.querySelector('.qf-next').disabled = state.a >= count;
  }

  /* ---------- رابط مباشر #tafsir ---------- */
  function hashWants() { return /^#tafsir/.test(location.hash); }
  function syncHash() {
    if (hashWants()) {
      if (!el || el.style.display === 'none' || !el) openTafsir();
    } else if (el && el.style.display !== 'none') {
      el.style.display = 'none';
      document.documentElement.style.overflow = '';
    }
  }
  window.addEventListener('hashchange', syncHash);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && el && el.style.display !== 'none') close();
  });

  function boot() {
    startObserver();
    if (hashWants()) openTafsir();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
