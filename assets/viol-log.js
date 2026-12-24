/* Records every «رقم/لينك» block the messaging guard raises, so the admin can see them.
   The message itself is still refused exactly as before: this only notes the attempt.
   Server side re-checks everything (sender is a teacher, recipient is a student/parent,
   the body really carries a number or a link), so nothing here can be faked from the page. */
(function () {
  var SUPA = 'https://cepwwgtnfefljgwmrwma.supabase.co';
  var KEY = 'sb_publishable_DMd9EaBCYomsCtVw2Xfv7g_u66hJ01q';
  if (!window.fetch || window.fetch.__qlmsViolLog) return;
  var orig = window.fetch.bind(window);

  function send(bodyText, auth) {
    try {
      var d = JSON.parse(bodyText || '{}');
      if (!d || !d.academy_id || !d.sender_id || !d.recipient_id || !d.body) return;
      orig(SUPA + '/rest/v1/rpc/log_contact_violation', {
        method: 'POST',
        headers: { apikey: KEY, Authorization: auth || ('Bearer ' + KEY), 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_academy: d.academy_id, p_sender: d.sender_id, p_recipient: d.recipient_id, p_body: d.body })
      }).catch(function () {});
    } catch (e) {}
  }

  var patched = function (input, init) {
    var url = typeof input === 'string' ? input : ((input && input.url) || '');
    var opt = init || {};
    var method = String(opt.method || (input && input.method) || 'GET').toUpperCase();
    var isMsg = method === 'POST' && /\/rest\/v1\/messages(\?|$)/.test(url);
    var bodyText = opt.body;
    var auth = (opt.headers && (opt.headers.Authorization || opt.headers.authorization)) || null;
    var p = orig(input, init);
    if (!isMsg) return p;
    return p.then(function (res) {
      try {
        if (res && res.ok === false && res.clone) {
          res.clone().text().then(function (txt) {
            if (/contact_blocked/.test(txt)) send(bodyText, auth);
          }).catch(function () {});
        }
      } catch (e) {}
      return res;
    });
  };
  patched.__qlmsViolLog = true;
  window.fetch = patched;

  // a menu link for the admin, so the page is reachable without waiting for a call
  function menuLink() {
    try {
      if (document.getElementById('qf-viol-link')) return;
      var s = null;
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('-auth-token') >= 0) {
          var v = JSON.parse(localStorage.getItem(k));
          s = v && (v.access_token ? v : v.currentSession || v.session);
          if (s && s.access_token) break;
        }
      }
      if (!s || !s.user) return;
      orig(SUPA + '/rest/v1/memberships?select=role&profile_id=eq.' + s.user.id + '&active=eq.true', {
        headers: { apikey: KEY, Authorization: 'Bearer ' + s.access_token }
      }).then(function (r) { return r.json(); }).then(function (rows) {
        if (!rows || !rows.length) return;
        var staff = rows.some(function (m) { return ['admin','supervisor','teacher','assistant'].indexOf(m.role) > -1; });
        var admin = rows.some(function (m) { return m.role === 'admin' || m.role === 'supervisor'; });
        var nav = document.querySelector('nav, aside, .sidebar, .menu') || document.body;
        // the grades sheet is for everyone who teaches
        if (staff && !document.getElementById('qf-grades-link')) {
          var g = document.createElement('a');
          g.id = 'qf-grades-link';
          g.href = './grades.html';
          g.textContent = '🧮 كشف الدرجات';
          g.style.cssText = 'display:block;margin:6px 0;padding:8px 10px;border-radius:10px;background:#efece0;color:#1f2937;text-decoration:none;font-size:14px';
          nav.appendChild(g);
        }
        if (!admin) return;
        if (document.getElementById('qf-viol-link')) return;
        if (!document.getElementById('qf-certs-link')) {
          var c = document.createElement('a');
          c.id = 'qf-certs-link';
          c.href = './certs.html';
          c.textContent = '🎓 أكواد الشهادات';
          c.style.cssText = 'display:block;margin:6px 0;padding:8px 10px;border-radius:10px;background:#efece0;color:#1f2937;text-decoration:none;font-size:14px';
          nav.appendChild(c);
        }
        var a = document.createElement('a');
        a.id = 'qf-viol-link';
        a.href = './violations.html';
        a.textContent = '⚠️ سجل المخالفات';
        a.style.cssText = 'display:block;margin:6px 0;padding:8px 10px;border-radius:10px;background:#efece0;color:#1f2937;text-decoration:none;font-size:14px';
        nav.appendChild(a);
      }).catch(function () {});
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(menuLink, 1500); });
  else setTimeout(menuLink, 1500);
})();
