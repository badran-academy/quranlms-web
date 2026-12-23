/* call recording (audio only) — admin records a 1:1 call from inside the academy app.
   Loaded from index.html. Nothing runs unless the signed-in user is an academy admin. */
(function () {
  var SUPA = 'https://cepwwgtnfefljgwmrwma.supabase.co';
  var KEY = 'sb_publishable_DMd9EaBCYomsCtVw2Xfv7g_u66hJ01q';
  var BUCKET = 'call-recordings';
  var st = { call: null, mr: null, chunks: [], t0: 0, timer: null, stream: null, sending: false };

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
  function hdr() {
    var s = session();
    return { apikey: KEY, Authorization: 'Bearer ' + (s ? s.access_token : KEY), 'Content-Type': 'application/json' };
  }
  async function rest(path, opts) {
    var r = await fetch(SUPA + '/rest/v1/' + path, Object.assign({ headers: hdr() }, opts || {}));
    if (!r.ok) throw new Error('rest ' + r.status);
    var t = await r.text();
    return t ? JSON.parse(t) : null;
  }
  async function whoami() {
    var s = session();
    if (!s) return null;
    try {
      var r = await rest('memberships?select=role,academy_id&profile_id=eq.' + s.user.id);
      if (!r || !r.length) return null;
      var admin = r.filter(function (m) { return m.role === 'admin' || m.role === 'owner'; })[0];
      return admin || null;
    } catch (e) { return null; }
  }
  function fmt(ms) {
    var t = Math.floor(ms / 1000);
    return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  }
  function bar() {
    var el = document.getElementById('qf-recbar');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'qf-recbar';
    el.setAttribute('dir', 'rtl');
    el.style.cssText = 'position:fixed;z-index:2147483000;bottom:14px;right:14px;display:flex;gap:8px;align-items:center;' +
      'background:#fff;border:1px solid #d9d3c2;border-radius:14px;padding:8px 10px;box-shadow:0 6px 18px rgba(0,0,0,.18);' +
      'font-family:inherit;font-size:14px;color:#1f2937';
    document.body.appendChild(el);
    return el;
  }
  function render(msg) {
    var el = bar();
    if (!st.mr) {
      el.innerHTML = '<button id="qf-rec-start" style="background:#166534;color:#fff;border:0;border-radius:10px;padding:7px 12px;font-size:14px;cursor:pointer">● تسجيل</button>' +
        (msg ? '<span style="color:#b91c1c">' + msg + '</span>' : '');
      el.querySelector('#qf-rec-start').onclick = start;
    } else {
      el.innerHTML = '<span style="display:inline-flex;align-items:center;gap:6px;color:#b91c1c;font-weight:700">' +
        '<span style="width:10px;height:10px;border-radius:50%;background:#dc2626;display:inline-block"></span> جاري التسجيل <span id="qf-rec-t">0:00</span></span>' +
        '<button id="qf-rec-stop" style="background:#b91c1c;color:#fff;border:0;border-radius:10px;padding:7px 12px;font-size:14px;cursor:pointer">إيقاف</button>';
      el.querySelector('#qf-rec-stop').onclick = stop;
    }
  }
  function tick() {
    var t = document.getElementById('qf-rec-t');
    if (t && st.mr) t.textContent = fmt(Date.now() - st.t0);
  }

  // ---- capture both sides of the call ----
  // The mic alone is only the admin's voice. We keep a handle on every RTCPeerConnection the app
  // creates, take the remote audio track from each one, and mix mic + remote into one stream.
  var peers = [];
  (function () {
    var Native = window.RTCPeerConnection || window.webkitRTCPeerConnection;
    if (!Native || Native.__qlmsMix) return;
    var Wrapped = function (a, b) { var pc = new Native(a, b); try { peers.push(pc); } catch (e) {} return pc; };
    Wrapped.prototype = Native.prototype;
    Wrapped.__qlmsMix = true;
    if (window.RTCPeerConnection) window.RTCPeerConnection = Wrapped;
    if (window.webkitRTCPeerConnection) window.webkitRTCPeerConnection = Wrapped;
  })();

  async function buildMix() {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    var ctx = new Ctx();
    try { await ctx.resume(); } catch (e) {}
    var dest = ctx.createMediaStreamDestination();
    var mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    ctx.createMediaStreamSource(mic).connect(dest);
    var seen = [];
    function addRemote(stream) {
      if (!stream) return;
      var tracks = stream.getAudioTracks ? stream.getAudioTracks() : [];
      if (!tracks.length) return;
      var key = tracks.map(function (t) { return t.id; }).join(',');
      if (seen.indexOf(key) >= 0) return;
      seen.push(key);
      try { ctx.createMediaStreamSource(new MediaStream(tracks)).connect(dest); } catch (e) {}
    }
    peers.forEach(function (pc) {
      try {
        pc.getReceivers().forEach(function (r) {
          if (r && r.track && r.track.kind === 'audio' && r.track.readyState === 'live') addRemote(new MediaStream([r.track]));
        });
      } catch (e) {}
      try {
        pc.addEventListener('track', function (ev) {
          addRemote(ev.streams && ev.streams[0] ? ev.streams[0] : new MediaStream([ev.track]));
        });
      } catch (e) {}
    });
    return { ctx: ctx, dest: dest, mic: mic };
  }

  async function start() {
    if (st.mr) return;
    var mix;
    try {
      mix = await buildMix();
    } catch (e) { render('مفيش إذن ميكروفون'); return; }
    st.mix = mix;
    st.stream = mix.mic;
    var mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm', 'audio/mp4']
      .filter(function (m) { return window.MediaRecorder && MediaRecorder.isTypeSupported(m); })[0];
    st.chunks = []; st.t0 = Date.now();
    st.mr = new MediaRecorder(mix.dest.stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : { audioBitsPerSecond: 32000 });
    st.mr.ondataavailable = function (e) { if (e.data && e.data.size) st.chunks.push(e.data); };
    st.mr.onstop = function () {
      try { st.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      try { st.mix.ctx.close(); } catch (e) {}
      finish();
    };
    st.mr.start(2000);
    st.timer = setInterval(tick, 500);
    render();
    setFlag(true);
  }
  function stop() {
    if (!st.mr) return;
    try { st.mr.stop(); } catch (e) {}
    clearInterval(st.timer);
    render();
  }
  async function setFlag(on) {
    if (!st.call) return;
    try {
      await rest('call_rec_state?on_conflict=room_key', {
        method: 'POST',
        headers: Object.assign(hdr(), { Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify({ room_key: st.roomKey, academy_id: st.acad, recording: !!on, started_at: on ? new Date().toISOString() : null, updated_at: new Date().toISOString() })
      });
    } catch (e) {}
  }
  async function finish() {
    var blob = new Blob(st.chunks, { type: (st.mr && st.mr.mimeType) || 'audio/webm' });
    var ms = Date.now() - st.t0;
    st.mr = null; st.chunks = [];
    setFlag(false);
    if (!blob.size || ms < 1500 || !st.acad) { render('التسجيل قصير جدًا'); setTimeout(function () { render(); }, 2500); return; }
    render('جاري الرفع…');
    var name = st.acad + '/' + (st.call && st.call.call_id ? st.call.call_id : 'room') + '-' + Date.now() + '.webm';
    try {
      var up = await fetch(SUPA + '/storage/v1/object/' + BUCKET + '/' + name, {
        method: 'POST', headers: { apikey: KEY, Authorization: hdr().Authorization, 'Content-Type': blob.type || 'audio/webm', 'x-upsert': 'false' }, body: blob
      });
      if (!up.ok) throw new Error('upload ' + up.status);
      await rest('call_recordings', {
        method: 'POST',
        headers: Object.assign(hdr(), { Prefer: 'return=minimal' }),
        body: JSON.stringify({
          academy_id: st.acad,
          call_id: (st.call && st.call.call_id) || null,
          participants: st.parts,
          started_at: new Date(st.t0).toISOString(),
          duration_sec: Math.round(ms / 1000),
          byte_size: blob.size,
          storage_path: name,
          status: 'ready'
        })
      });
      render('اتحفظ التسجيل');
      setTimeout(function () { render(); }, 2500);
    } catch (e) { render('الرفع فشل'); setTimeout(function () { render(); }, 3000); }
  }
  var acad = null, parts = [];
  async function onRoom(d) {
    d = d || {};
    var m = await whoami();
    if (!m) return;                       // students and teachers never get the button
    acad = m.academy_id; st.acad = acad;
    parts = [{ role: 'admin', name: 'المدير' }];
    if (d.student_name) parts.push({ role: 'student', name: d.student_name });
    st.parts = parts;
    st.call = { call_id: d.call_id || null, student_name: d.student_name || '' };
    st.roomKey = d.call_id ? String(d.call_id) : ('room:' + (d.student_name || 'call'));
    render();
    addMenuLink();
  }
  // the app announces a call two ways: qlms-room for room calls, qlms-p2p for direct calls
  // (audio and video). Both carry the same call_id, so the record button works on either.
  window.addEventListener('qlms-room', function (ev) {
    var d = (ev && ev.detail) || {};
    onRoom({ call_id: d.call_id || null, student_name: d.student_name || '' });
  });
  window.addEventListener('qlms-p2p', function (ev) {
    var d = (ev && ev.detail) || {};
    onRoom({ call_id: d.call_id || null, student_name: d.peer_name || '' });
  });
  function addMenuLink() {
    if (document.getElementById('qf-rec-link')) return;
    var nav = document.querySelector('nav, aside, .sidebar, .menu') || null;
    var host = nav || document.body;
    var a = document.createElement('a');
    a.id = 'qf-rec-link';
    a.href = './recordings.html';
    a.textContent = '🎙️ تسجيلات المكالمات';
    a.style.cssText = 'display:block;margin:6px 0;padding:8px 10px;border-radius:10px;background:#efece0;color:#1f2937;text-decoration:none;font-size:14px';
    host.appendChild(a);
  }
  // the room closes: stop and save whatever was recorded
  window.addEventListener('pagehide', function () { if (st.mr) stop(); });
})();
