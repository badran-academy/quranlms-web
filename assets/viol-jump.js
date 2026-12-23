/* Opens the academy app straight on the «الفريق» tab, so the violations page can send an admin
   to the existing dismissal screen. Runs only when the URL asks for it (?tab=team). */
(function () {
  var q;
  try { q = new URLSearchParams(location.search); } catch (e) { return; }
  if (q.get('tab') !== 'team') return;
  var tries = 0;
  function clickTeam() {
    tries++;
    var scope = document.querySelector('nav, aside, .sidebar, .menu') || document.body;
    var els = scope.querySelectorAll('button, a, [role="tab"], li, div[tabindex]');
    for (var i = 0; i < els.length; i++) {
      var t = (els[i].textContent || '').trim();
      if (t === 'الفريق' || t.indexOf('الفريق') === 0 || t.indexOf('الفريق') > -1) {
        try { els[i].click(); } catch (e) {}
        return;
      }
    }
    if (tries < 40) setTimeout(clickTeam, 400);
  }
  function boot() { setTimeout(clickTeam, 700); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
