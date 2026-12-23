/* one small line under the chat composer (below the input row and its buttons):
   the academy administration can see text and voice messages. Never inside or over the input. */
(function () {
  var TEXT = 'إدارة الأكاديمية مطلعة على الرسائل النصية والصوتية.';
  var ID = 'qf-msg-notice';

  function findBox() {
    var sels = ['textarea[placeholder^="اكتب"]', 'input[placeholder^="اكتب"]', 'textarea[placeholder^="Write"]', 'input[placeholder^="Write"]'];
    for (var i = 0; i < sels.length; i++) {
      var e = document.querySelector(sels[i]);
      if (e) return e;
    }
    return null;
  }

  function place() {
    var box = findBox();
    var old = document.getElementById(ID);
    if (!box) { if (old) old.remove(); return; }
    var host = (box.closest && box.closest('.composer')) || box.parentElement;
    if (!host || !host.parentElement) return;
    if (old && old.parentElement === host.parentElement && old.previousElementSibling === host) return;
    if (old) old.remove();
    var p = document.createElement('div');
    p.id = ID;
    p.textContent = TEXT;
    p.style.cssText = 'font-size:12px;color:#6b7280;line-height:1.6;text-align:center;padding:6px 8px 2px;background:transparent';
    host.parentElement.insertBefore(p, host.nextSibling);
  }

  var t = null;
  function schedule() { clearTimeout(t); t = setTimeout(place, 150); }
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', schedule);
  setInterval(place, 1500);
  schedule();
})();
