/* one small line under the chat composer: the academy administration can see text and voice messages. */
(function () {
  var TEXT = 'إدارة الأكاديمية مطلعة على الرسائل النصية والصوتية.';
  var ID = 'qf-msg-notice';
  function place() {
    var box = document.querySelector('input[placeholder^="اكتب هنا"], textarea[placeholder^="اكتب هنا"], input[placeholder^="Write here"], textarea[placeholder^="Write here"]');
    if (!box) { var old = document.getElementById(ID); if (old) old.remove(); return; }
    var host = box.parentElement;
    if (!host) return;
    if (host.querySelector('#' + ID)) return;
    var p = document.createElement('div');
    p.id = ID;
    p.textContent = TEXT;
    p.style.cssText = 'font-size:12px;color:#6b7280;padding:4px 6px 0;text-align:center';
    host.appendChild(p);
  }
  var t = null;
  function schedule() { clearTimeout(t); t = setTimeout(place, 150); }
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', schedule);
  schedule();
})();
