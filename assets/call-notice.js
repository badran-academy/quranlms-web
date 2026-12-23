/* one small line at the bottom of the call screen: the academy administration can see text and voice messages.
   Nothing about recording, and nothing on top of the page text. */
(function () {
  var TEXT = 'إدارة الأكاديمية مطلعة على الرسائل النصية والصوتية.';
  var el = null, timer = null;
  function show() {
    if (!el) {
      el = document.createElement('div');
      el.id = 'qf-call-notice';
      el.setAttribute('dir', 'rtl');
      el.textContent = TEXT;
      el.style.cssText = 'position:fixed;z-index:2147482998;bottom:4px;left:50%;transform:translateX(-50%);max-width:92vw;' +
        'background:rgba(255,255,255,.85);color:#6b7280;font-family:inherit;font-size:12px;line-height:1.5;' +
        'padding:2px 10px;border-radius:999px;pointer-events:none;text-align:center';
    }
    if (!el.parentNode) document.body.appendChild(el);
    el.style.display = 'block';
  }
  function hide() { if (el) el.style.display = 'none'; }
  function room() { show(); clearTimeout(timer); timer = setTimeout(hide, 900000); }
  window.addEventListener('qlms-room', room);
  window.addEventListener('qlms-p2p', room);
  window.addEventListener('popstate', hide);
  window.addEventListener('pagehide', hide);
})();
