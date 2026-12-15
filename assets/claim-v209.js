/* «الرقم ده بتاعي» — a claim button on the public signup form.
   Additive only: when the signup page shows the "this number already has an account" message, this
   appends one button under it that files a claim through public_claim_phone. The reply is the same
   wording whatever the account state, and the server writes one claim per phone. */
(function () {
  try {
    var KEY = 'sb_publishable_DMd9EaBCYomsCtVw2Xfv7g_u66hJ01q';
    var BASE = 'https://cepwwgtnfefljgwmrwma.supabase.co';
    var AR = 'الرقم ده متسجل قبل كده';
    var DONE = 'وصلنا طلبك، هنرجعلك.';
    var FAIL = 'مقدرناش نسجّل طلبك، جرّب تاني.';
    function slug() {
      var m = /[?&]register=([^&]*)/.exec(location.search || '');
      return m ? decodeURIComponent(m[1]) : null;
    }
    function phone() {
      var labels = [].slice.call(document.querySelectorAll('label'));
      for (var i = 0; i < labels.length; i++) {
        if ((labels[i].textContent || '').indexOf('رقم التليفون') >= 0) {
          var el = labels[i].querySelector('input');
          if (el) return el.value || '';
        }
      }
      return '';
    }
    function tick() {
      var s = slug();
      if (!s) return;
      var errs = [].slice.call(document.querySelectorAll('.err'));
      for (var i = 0; i < errs.length; i++) {
        var e = errs[i];
        if ((e.textContent || '').indexOf(AR) < 0) continue;
        if (e.nextElementSibling && e.nextElementSibling.getAttribute('data-qb-claim')) return;
        var b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('data-qb-claim', '1');
        b.className = 'sec';
        b.style.width = '100%';
        b.style.marginTop = '8px';
        b.textContent = 'الرقم ده بتاعي';
        b.addEventListener('click', function () {
          if (b.disabled) return;
          b.disabled = true;
          var body = JSON.stringify({ p_slug: s, p_phone: phone() });
          // «وصلنا طلبك» only after the server actually took it. Any other outcome says so
          // plainly and keeps the button, so nobody walks away believing a claim was filed.
          fetch(BASE + '/rest/v1/rpc/public_claim_phone', {
            method: 'POST',
            headers: { 'apikey': KEY, 'content-type': 'application/json' },
            body: body
          }).then(function (r) {
            if (!r.ok) throw new Error('http ' + r.status);
            e.textContent = DONE;
            if (b.parentNode) b.parentNode.removeChild(b);
          }).catch(function () {
            e.textContent = FAIL;
            b.disabled = false;
          });
        });
        e.parentNode.insertBefore(b, e.nextSibling);
        return;
      }
    }
    setInterval(tick, 800);
    setTimeout(tick, 1500);
  } catch (e) {}
})();
