/* Opens the academy app straight on the «الفريق» tab, so the violations page can send an admin
   to the existing dismissal screen. Runs only when the URL asks for it (?tab=team).
   ?t=<profile id> makes it scroll to that teacher's row and highlight it. */
(function () {
  var q;
  try { q = new URLSearchParams(location.search); } catch (e) { return; }
  if (q.get('tab') !== 'team') return;
  var who = q.get('t') || '';
  var tries = 0;

  function clickTeam() {
    tries++;
    var scope = document.querySelector('nav, aside, .sidebar, .menu') || document.body;
    var els = scope.querySelectorAll('button, a, [role="tab"], li, div[tabindex]');
    for (var i = 0; i < els.length; i++) {
      var t = (els[i].textContent || '').trim();
      if (t.indexOf('الفريق') > -1) {
        try { els[i].click(); } catch (e) {}
        if (who) setTimeout(nameThenFind, 900);
        return;
      }
    }
    if (tries < 40) setTimeout(clickTeam, 400);
  }

  function session() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('-auth-token') >= 0) {
          var v = JSON.parse(localStorage.getItem(k));
          var s = v && (v.access_token ? v : v.currentSession || v.session);
          if (s && s.access_token) return s;
        }
      }
    } catch (e) {}
    return null;
  }

  function nameThenFind() {
    var s = session();
    if (!s) return;
    fetch('https://cepwwgtnfefljgwmrwma.supabase.co/rest/v1/profiles?select=full_name&id=eq.' + encodeURIComponent(who), {
      headers: { apikey: 'sb_publishable_DMd9EaBCYomsCtVw2Xfv7g_u66hJ01q', Authorization: 'Bearer ' + s.access_token }
    }).then(function (r) { return r.json(); }).then(function (rows) {
      var name = rows && rows[0] && rows[0].full_name;
      if (name) findRow(name, 0);
    }).catch(function () {});
  }

  function findRow(name, n) {
    var scope = document.querySelector('main, .content, #root') || document.body;
    var nodes = scope.querySelectorAll('div, li, tr, button, a');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.children.length > 3) continue;
      if ((el.textContent || '').indexOf(name) > -1) {
        el.style.outline = '2px solid #b91c1c';
        el.style.outlineOffset = '2px';
        try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
        return;
      }
    }
    if (n < 20) setTimeout(function () { findRow(name, n + 1); }, 500);
  }

  function boot() { setTimeout(clickTeam, 700); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
