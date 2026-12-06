package com.badran.mushaf;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.WebView;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;

public class AudioKeepService extends Service {
    static final String CH = "mushaf_audio";
    static final int ID = 6100;
    static MediaPlayer mp = null;      // native player that is playing now
    static MediaPlayer nxt = null;     // prepared player for the next ayah (gapless)
    static boolean nxtReady = false;
    static boolean nxtLinked = false;
    static MediaPlayer warm = null;    // paused, prepared copy of the ayah the page is playing
    static boolean warmReady = false;
    static int warmIdx = -1;
    static String warmUrl = "";
    static boolean playing = true;
    static MediaSession session = null;
    static String sub = "";
    static String title = "مصحف بدران";
    static WebView web;
    static AudioKeepService inst;
    static final List<String> q = new ArrayList<String>();
    static volatile int qi = 0;
    static volatile int qpos = 0;
    static volatile long qposAt = 0;
    static volatile boolean webPlaying = false;
    static volatile boolean nativeOn = false;
    static final Handler H = new Handler(Looper.getMainLooper());

    public static void attach(WebView w) { web = w; }

    @Override public IBinder onBind(Intent i) { return null; }

    static void js(final String s) {
        final WebView w = web;
        if (w == null) return;
        try {
            w.post(new Runnable() {
                public void run() {
                    w.evaluateJavascript("try{window.__qMedia&&window.__qMedia('" + s + "')}catch(e){}", null);
                }
            });
        } catch (Throwable t) { }
    }

    public static void start(Context c, String t, String s) {
        title = (t == null) ? "مصحف بدران" : t;
        sub = (s == null) ? "" : s;
        webPlaying = true;
        Intent i = new Intent(c, AudioKeepService.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Throwable t2) { }
    }

    public static void idle(Context c) {
        webPlaying = false;
        killWarm();
        if (nativeOn) return;
        stop(c);
    }

    public static void stop(Context c) {
        try { c.stopService(new Intent(c, AudioKeepService.class)); } catch (Throwable t) { }
    }

    public static void setQueue(String json) {
        try {
            if (json == null) json = "[]";
            JSONArray a = new JSONArray(json);
            ArrayList<String> l = new ArrayList<String>(a.length());
            for (int i = 0; i < a.length(); i++) {
                String u = a.optString(i, "");
                if (u == null || u.isEmpty() || !u.startsWith("http")) break;
                l.add(u);
            }
            synchronized (q) {
                q.clear();
                q.addAll(l);
                if (qi >= q.size()) qi = 0;
            }
            if (nativeOn) prepNext();
        } catch (Throwable t) { }
    }

    // i >= 0: new position. i == -1: the page went to the background (prepare a warm copy). i == -2: page is visible again.
    public static void setAt(int i, int pos, String t, String s) {
        if (i == -1) { qpos = Math.max(0, pos); qposAt = SystemClock.elapsedRealtime(); warmUp(); return; }
        if (i == -2) { killWarm(); return; }
        qi = Math.max(0, i);
        qpos = Math.max(0, pos);
        qposAt = SystemClock.elapsedRealtime();
        if (t != null && !t.isEmpty()) title = t;
        if (s != null) sub = s;
    }

    public static String takeoverState() {
        if (!nativeOn) return "";
        return "1|" + qi + "|" + positionOf() + "|" + title + "|" + sub;
    }

    public static void stopNative(Context c) { nativeRelease(); stop(c); }

    static int positionOf() {
        try {
            if (mp != null && nativeOn) { return mp.getCurrentPosition(); }
        } catch (Throwable t) { }
        return qpos;
    }

    static void rel(MediaPlayer m) {
        if (m == null) return;
        try { m.setOnCompletionListener(null); m.setOnErrorListener(null); m.setOnPreparedListener(null); m.reset(); } catch (Throwable t) { }
        try { m.release(); } catch (Throwable t) { }
    }

    static void killWarm() {
        final MediaPlayer m = warm;
        warm = null; warmReady = false; warmIdx = -1; warmUrl = "";
        if (m != null) H.post(new Runnable() { public void run() { rel(m); } });
    }

    static void warmUp() {
        H.post(new Runnable() {
            public void run() {
                try {
                    if (nativeOn || !webPlaying) return;
                    String u;
                    synchronized (q) { if (qi < 0 || qi >= q.size()) return; u = q.get(qi); }
                    if (warm != null && u.equals(warmUrl) && warmIdx == qi) return;
                    rel(warm); warm = null; warmReady = false;
                    final MediaPlayer m = newPlayer();
                    m.setDataSource(u);
                    warm = m; warmUrl = u; warmIdx = qi;
                    m.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
                        public void onPrepared(MediaPlayer p) { if (p == warm) warmReady = true; }
                    });
                    m.setOnErrorListener(new MediaPlayer.OnErrorListener() {
                        public boolean onError(MediaPlayer p, int a, int b) {
                            if (p == warm) { warm = null; warmReady = false; warmIdx = -1; warmUrl = ""; }
                            rel(p); return true;
                        }
                    });
                    m.prepareAsync();
                } catch (Throwable t) { warm = null; warmReady = false; }
            }
        });
    }

    static MediaPlayer newPlayer() {
        MediaPlayer m = new MediaPlayer();
        m.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
        try { if (inst != null) m.setWakeMode(inst, android.os.PowerManager.PARTIAL_WAKE_LOCK); } catch (Throwable t) { }
        return m;
    }

    static void nativeRelease() {
        nativeOn = false;
        rel(mp); mp = null;
        rel(nxt); nxt = null; nxtReady = false; nxtLinked = false;
        killWarm();
    }

    static void bind(MediaPlayer m) {
        m.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
            public void onCompletion(MediaPlayer p) { if (inst != null) inst.onDone(p); }
        });
        m.setOnErrorListener(new MediaPlayer.OnErrorListener() {
            public boolean onError(MediaPlayer p, int a, int b) { if (inst != null) inst.onFail(p); return true; }
        });
    }

    void onFail(MediaPlayer p) {
        if (p == nxt) { rel(nxt); nxt = null; nxtReady = false; nxtLinked = false; return; }
        if (p != mp) return;
        int i = qi + 1;
        synchronized (q) { if (i < q.size()) { nativePlay(i, 0); return; } }
        nativeRelease(); stopSelf();
    }

    void onDone(MediaPlayer p) {
        if (p != mp) return;
        int i = qi + 1;
        synchronized (q) {
            if (i >= q.size()) { nativeRelease(); stopSelf(); return; }
        }
        if (nxt != null && nxtReady && nxtLinked) {
            MediaPlayer old = mp;
            mp = nxt; nxt = null; nxtReady = false; nxtLinked = false;
            qi = i; qpos = 0;
            try { if (!mp.isPlaying()) mp.start(); } catch (Throwable t) { }
            rel(old);
            refresh();
            prepNext();
        } else {
            nativePlay(i, 0);
        }
    }

    // Prepare the next ayah while the current one plays so the switch has no gap.
    static void prepNext() {
        H.post(new Runnable() {
            public void run() {
                try {
                    if (!nativeOn || mp == null) return;
                    int i = qi + 1;
                    String u;
                    synchronized (q) { if (i >= q.size()) return; u = q.get(i); }
                    rel(nxt); nxt = null; nxtReady = false; nxtLinked = false;
                    final MediaPlayer m = newPlayer();
                    m.setDataSource(u);
                    bind(m);
                    nxt = m;
                    m.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
                        public void onPrepared(MediaPlayer p) {
                            if (p != nxt) return;
                            nxtReady = true;
                            try { if (mp != null && nativeOn) { mp.setNextMediaPlayer(p); nxtLinked = true; } } catch (Throwable t) { nxtLinked = false; }
                        }
                    });
                    m.prepareAsync();
                } catch (Throwable t) { nxt = null; nxtReady = false; nxtLinked = false; }
            }
        });
    }

    void nativePlay(final int i, final int pos) {
        try {
            MediaPlayer m = null;
            String u;
            synchronized (q) {
                if (i < 0 || i >= q.size()) { nativeRelease(); stopSelf(); return; }
                u = q.get(i);
            }
            boolean usedWarm = false;
            if (warm != null && warmReady && warmIdx == i && u.equals(warmUrl)) {
                m = warm; warm = null; warmReady = false; warmIdx = -1; warmUrl = "";
                usedWarm = true;
            }
            MediaPlayer old = mp;
            rel(nxt); nxt = null; nxtReady = false; nxtLinked = false;
            if (!usedWarm) { m = newPlayer(); m.setDataSource(u); }
            qi = i; qpos = pos;
            mp = m;
            bind(m);
            nativeOn = true;
            final MediaPlayer fm = m;
            if (usedWarm) {
                m.setOnPreparedListener(null);
                startAt(fm, pos);
            } else {
                m.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
                    public void onPrepared(MediaPlayer p) { startAt(p, pos); }
                });
                m.prepareAsync();
            }
            if (old != null && old != m) rel(old);
            refresh();
        } catch (Throwable t) {
            nativeRelease(); stopSelf();
        }
    }

    void startAt(MediaPlayer p, int pos) {
        try {
            if (pos > 0) {
                p.setOnSeekCompleteListener(new MediaPlayer.OnSeekCompleteListener() {
                    public void onSeekComplete(MediaPlayer q2) {
                        try { q2.setOnSeekCompleteListener(null); q2.start(); } catch (Throwable t) { }
                        playing = true; refresh(); prepNext();
                    }
                });
                p.seekTo(pos);
            } else {
                p.start();
                playing = true; refresh(); prepNext();
            }
        } catch (Throwable t) { }
    }

    @Override public void onTaskRemoved(Intent intent) {
        try {
            if (webPlaying && !nativeOn) {
                int i = qi;
                int p = qpos;
                long dt = SystemClock.elapsedRealtime() - qposAt;
                if (qposAt > 0 && dt >= 0 && dt < 4000) p += (int) dt;
                synchronized (q) { if (i < 0 || i >= q.size()) { super.onTaskRemoved(intent); return; } }
                nativePlay(i, p);
            }
        } catch (Throwable t) { }
        super.onTaskRemoved(intent);
    }

    @Override public void onCreate() {
        super.onCreate();
        inst = this;
        try {
            MediaSession s = new MediaSession(this, "mushaf");
            session = s;
            s.setCallback(new MediaSession.Callback() {
                @Override public void onPlay() {
                    playing = true;
                    if (nativeOn) { try { mp.start(); } catch (Throwable t) { } } else js("play");
                    refresh();
                }
                @Override public void onPause() {
                    playing = false;
                    if (nativeOn) { try { mp.pause(); } catch (Throwable t) { } } else { webPlaying = false; js("pause"); }
                    refresh();
                }
                @Override public void onSkipToNext() {
                    if (nativeOn) nativePlay(qi + 1, 0); else js("next");
                }
                @Override public void onSkipToPrevious() {
                    if (nativeOn) nativePlay(Math.max(0, qi - 1), 0); else js("prev");
                }
                @Override public void onStop() {
                    if (!nativeOn) js("pause"); else { nativeRelease(); stopSelf(); }
                }
            });
            s.setActive(true);
            refresh();
        } catch (Throwable t) { }
    }

    static int iconId(Context c) {
        try { return c.getResources().getIdentifier("ic_launcher", "mipmap", c.getPackageName()); } catch (Throwable t) { return android.R.drawable.ic_media_play; }
    }

    static Notification build(Context c) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm.getNotificationChannel(CH) == null) {
                NotificationChannel ch = new NotificationChannel(CH, "تشغيل التلاوة", NotificationManager.IMPORTANCE_LOW);
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
            }
        }
        PendingIntent open = PendingIntent.getActivity(c, 71, new Intent().setClassName(c, "com.badran.mushaf.MainActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        b.setSmallIcon(iconId(c))
         .setContentTitle((title == null || title.isEmpty()) ? "مصحف بدران" : title)
         .setContentText((sub == null || sub.isEmpty()) ? "تلاوة" : sub)
         .setContentIntent(open).setOngoing(playing).setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PUBLIC);
        boolean z = playing;
        b.addAction(new Notification.Action.Builder(z ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play, z ? "إيقاف مؤقت" : "تشغيل", act(c, "toggle")).build());
        b.addAction(new Notification.Action.Builder(android.R.drawable.ic_media_previous, "السابقة", act(c, "prev")).build());
        b.addAction(new Notification.Action.Builder(android.R.drawable.ic_media_next, "التالية", act(c, "next")).build());
        b.addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel, "إيقاف", act(c, "stop")).build());
        if (session != null) {
            b.setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
        }
        return b.build();
    }

    static PendingIntent act(Context c, String a) {
        return PendingIntent.getService(c, a.hashCode(), new Intent(c, AudioKeepService.class).setAction(a), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    void refresh() {
        try {
            if (session == null) return;
            MediaMetadata.Builder mb = new MediaMetadata.Builder();
            mb.putString(MediaMetadata.METADATA_KEY_TITLE, title);
            mb.putString(MediaMetadata.METADATA_KEY_ARTIST, sub);
            mb.putString(MediaMetadata.METADATA_KEY_ALBUM, "مصحف بدران");
            session.setMetadata(mb.build());
            session.setPlaybackState(new PlaybackState.Builder().setActions(566L).setState(playing ? 3 : 2, positionOf(), 1.0f).build());
            ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(ID, build(this));
        } catch (Throwable t) { }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        try { startForeground(ID, build(this)); } catch (Throwable t) { }
        if ("toggle".equals(action)) {
            if (nativeOn) {
                try { if (mp.isPlaying()) { mp.pause(); playing = false; } else { mp.start(); playing = true; } } catch (Throwable t) { }
            } else {
                playing = !playing;
                if (!playing) webPlaying = false;
                js(playing ? "play" : "pause");
            }
            refresh();
        } else if ("prev".equals(action)) {
            if (nativeOn) nativePlay(Math.max(0, qi - 1), 0); else js("prev");
        } else if ("next".equals(action)) {
            if (nativeOn) nativePlay(qi + 1, 0); else js("next");
        } else if ("stop".equals(action)) {
            nativeRelease();
            webPlaying = false;
            playing = false;
            js("pause");
            stopSelf();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    @Override public void onDestroy() {
        nativeRelease();
        try { if (session != null) { session.setActive(false); session.release(); session = null; } } catch (Throwable t) { }
        try { stopForeground(true); } catch (Throwable t) { }
        if (inst == this) inst = null;
        super.onDestroy();
    }
}
