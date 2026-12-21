/* mushaf-guard: two small rules on top of the reader, nothing else.
 * 1. The page-turn footer (‹ السابقة / التالية ›) belongs to the mushaf page and the tafsir sheet only.
 *    Every other screen inside the reader draws its own header near the top; while one is on screen the
 *    footer is hidden through html[data-qbother="1"] (CSS, so it wins over the reader's own toggling).
 * 2. On a phone the reader must open on a single page: if the page-pair toggle says two pages are showing,
 *    it is tapped once back to one page (once per load, narrow screens only). */
(function () {
  var SCREENS = ['الإعدادات','التحميلات','التذكير','الخطة','خطة الحفظ','المصادر','الطبعة','الطبعة المطبوعة',
    'الصفحات المحفوظة','عن الأكاديمية','دعاء ختم القرآن','المزيد','القائمة','التفسير الصوتي','شارك تؤجر'];
  var st = document.createElement('style');
  st.textContent = 'html[data-qbother="1"] #qb-pfoot{display:none !important}';
  (document.head || document.documentElement).appendChild(st);
  function norm(s) {
    return (s || '').replace(/[\u2600-\u27BF\uFE0F\u200D\uD83C-\uDBFF\uDC00-\uDFFF]/g, '').replace(/\s+/g, ' ').trim();
  }
  function otherScreen() {
    var els = document.querySelectorAll('span,button,b,h1,h2,h3,div');
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (e.childElementCount > 2) continue;
      var t = norm(e.textContent);
      if (!t || t.length > 24) continue;
      for (var j = 0; j < SCREENS.length; j++) {
        if (t === SCREENS[j]) {
          var r = e.getBoundingClientRect();
          if (r.width > 10 && r.height > 10 && r.top < 260) return true;
        }
      }
    }
    return false;
  }
  var oneDone = false;
  function tick() {
    try {
      document.documentElement.setAttribute('data-qbother', otherScreen() ? '1' : '0');
      if (!oneDone && window.innerWidth < 820) {
        var bs = document.querySelectorAll('button');
        for (var i = 0; i < bs.length; i++) {
          var t = (bs[i].textContent || '').replace(/\s+/g, ' ').trim();
          if (t === '\uD83D\uDCC4 \u0635\u0641\u062D\u0629 \u0648\u0627\u062D\u062F\u0629') { oneDone = true; bs[i].click(); break; }
        }
      }
    } catch (e) {}
  }
  setInterval(tick, 400);
  window.addEventListener('load', function () { setTimeout(tick, 600); setTimeout(tick, 2000); });
})();
