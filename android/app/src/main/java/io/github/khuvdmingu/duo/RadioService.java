package io.github.khuvdmingu.duo;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 라디오 재생 서비스 (12/13): AI 팟캐스트 회차 한 편(긴 음성 파일 하나)을 화면을 꺼도, 앱을 내려도 튼다.
 * - 앱(src/features/radio/radioPlayer.ts)이 RadioPlayerPlugin.load 로 회차(받아 둔 파일 경로 또는 인터넷 주소)·자리·빠르기를 넘긴다.
 * - 잠금 화면·알림: 15초 뒤로 · 재생/멈춤 · 30초 앞으로, 위치 막대(MediaSession), 이어폰 단추, 이어폰을 빼면 멈춤.
 * - 들은 자리는 5초마다 prefs(duo_radio 의 last)에 적는다. 앱이 다시 열리면 RadioPlayer.state 로 받아 가고,
 *   라디오 위젯(DuoWidgetRadio)도 같은 회차면 이 자리를 보여 준다.
 * - 위젯 ▶ (ACT_TOGGLE): 서비스가 없으면 앱이 넘겨 둔 「이어 들을 회차」(prefs 의 widget)를 앱을 열지 않고 바로 튼다.
 * - 위젯 단추 (12/13 2차): ⏯ · 15초 뒤로 · 30초 앞으로 · ⏹ 정지(자리 남기고 끝) · ⏭ 다음 회차(같은 카테고리 다음 차례, 없으면 다음 회차).
 *   다음 회차는 APK 안 public/radio/episodes.json 에서 고르고, 받아 둔 파일(files/radio/)이 있으면 그걸로 튼다.
 *   서비스가 없을 때 15초·30초는 서비스를 띄우지 않고 저장된 자리만 옮긴다 (DuoWidgetRadio → nudgeSaved).
 * - 회차마다 들은 자리를 posMap 에 남긴다 → 앱이 열리면 RadioPlayer.state 의 recent 로 받아 간다 (위젯으로 회차를 넘긴 경우도).
 * - 인터넷 주소로 온 회차는 먼저 files/radio/ 에 받아서 그 파일로 튼다 (12/15): MediaPlayer 는 HTTP 로 받는 ogg/opus 에서
 *   자리 이동을 못 해서(위젯 ▶ · ⏭ 로 안 받은 회차를 틀면 15초·30초·목차가 안 먹었다). 받기에 실패하면 예전처럼 인터넷으로.
 *   받는 동안 알림에 %, 앱에는 state.fetch(0~1). 앱(radioFiles.ts)도 같은 파일을 알아본다.
 * - 듣기 모드(ListenService)가 읽고 있으면 멈추게 한다. 오래(10분) 멈춰 있으면 스스로 끝낸다.
 * 메서드는 모두 메인 스레드에서 (onStartCommand · MediaPlayer 콜백 · Handler). 플러그인은 static 상태만 읽는다.
 */
public class RadioService extends Service {
    static final String CH = "radio";
    static final int NOTIF_ID = 7201;
    static final String PREFS = "duo_radio";
    static final String ACT_LOAD = "radio.load";
    static final String ACT_PLAY = "radio.play";
    static final String ACT_PAUSE = "radio.pause";
    static final String ACT_TOGGLE = "radio.toggle";
    static final String ACT_BACK = "radio.back";
    static final String ACT_FWD = "radio.fwd";
    static final String ACT_SEEK = "radio.seek";
    static final String ACT_SPEED = "radio.speed";
    /** 앱의 「처음부터 다시」: 멈추고 남긴 자리도 지운다 */
    static final String ACT_STOP = "radio.stop";
    /** 멈춘 알림을 밀어서 치움: 자리는 남기고 끝낸다 */
    static final String ACT_DISMISS = "radio.dismiss";
    /** 다음 회차 (위젯 ⏭) */
    static final String ACT_NEXT = "radio.next";
    static final String DEFAULT_AUDIO_BASE = "https://github.com/khuvdmingu/Duo/releases/download/radio/";
    static final String SUB_TAIL = ", 발목 잡히지마! 라디오";
    static final String CA_BACK = "back15";
    static final String CA_FWD = "fwd30";
    static final int BACK_SEC = 15;
    static final int FWD_SEC = 30;
    static final long IDLE_STOP_MS = 10 * 60 * 1000L;

    /** 앱이 넘긴 회차 */
    static final class Ep {
        String id = "";
        String src = "";
        String title = "";
        String sub = "";
        String art = "";
        double pos = 0;
        float speed = 1f;
        boolean play = false;
        /** 음성 파일 크기 (받아 둔 파일이 다 받은 것인지 볼 때). 모르면 0 */
        long bytes = 0;
    }

    static volatile Ep pending;
    static volatile RadioService live;
    // 플러그인 · 위젯이 읽는 상태 (메인 스레드가 적는다)
    static volatile String curId = "";
    static volatile double curPos = 0;
    static volatile double curDur = 0;
    static volatile boolean playing = false;
    static volatile boolean ended = false;
    static volatile boolean buffering = false;
    static volatile String error = "";
    /** 음성을 받는 중이면 0~1, 아니면 -1 */
    static volatile float fetchRatio = -1f;
    /** 회차를 바꾸거나 끝낼 때마다 올려서, 받던 것이 끝나도 옛 회차를 틀지 않게 */
    private static volatile int loadGen = 0;

    private Ep ep;
    private MediaPlayer mp;
    private boolean prepared = false;
    private boolean playWhenReady = false;
    private double startAt = 0;
    /** 옮기는 중인 자리 (seekTo 가 끝나기 전엔 getCurrentPosition 이 옛 자리를 줘서, 화면이 잠깐 되돌아가지 않게 이걸 내보낸다) */
    private double seekingTo = -1;
    private float speed = 1f;
    private Bitmap art;
    private MediaSession ms;
    private AudioManager am;
    private AudioFocusRequest focus;
    private boolean pausedByFocus = false;
    /** 이어 틀 회차를 받는 동안 폰이 잠들지 않게 (트는 동안은 MediaPlayer 가 깨워 둔다) */
    private PowerManager.WakeLock awake;
    private int ticks = 0;
    /** A2: 마지막으로 MediaSession 에 보낸 메타데이터 (회차·제목·부제·길이·그림). 같으면 다시 보내지 않는다 */
    private String metaKey = null;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Handler idle = new Handler(Looper.getMainLooper());

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (!playing) return;
            readPos();
            RadioPlayerPlugin.emitTick();
            if (++ticks % 5 == 0) {
                remember(); // 위젯 시계(m:ss)·막대는 여기서 한 번 그린다
                updateSession(false); // A2: 같은 tick 에 위젯을 두 번 그리지 않는다
            }
            h.postDelayed(this, 1000);
        }
    };

    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(i.getAction())) {
                pausedByFocus = false;
                pause();
            }
        }
    };

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** 앱이 넘긴 「이어 들을 회차」 (위젯이 보여 주고 ▶ 로 튼다) */
    static JSONObject widgetData(Context c) {
        try {
            return new JSONObject(prefs(c).getString("widget", "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    /** 마지막으로 튼 회차와 자리 (서비스가 끝난 뒤 앱이 받아 간다) */
    static JSONObject lastData(Context c) {
        try {
            return new JSONObject(prefs(c).getString("last", "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        live = this;
        am = (AudioManager) getSystemService(AUDIO_SERVICE);
        speed = prefs(this).getFloat("speed", 1f);
        ms = new MediaSession(this, "duo-radio");
        ms.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                play();
            }

            @Override
            public void onPause() {
                pausedByFocus = false;
                pause();
            }

            @Override
            public void onSeekTo(long t) {
                seek(t / 1000.0);
            }

            @Override
            public void onFastForward() {
                seek(pos() + FWD_SEC);
            }

            @Override
            public void onRewind() {
                seek(pos() - BACK_SEC);
            }

            @Override
            public void onSkipToNext() {
                seek(pos() + FWD_SEC);
            }

            @Override
            public void onSkipToPrevious() {
                seek(pos() - BACK_SEC);
            }

            @Override
            public void onCustomAction(String action, Bundle extras) {
                if (CA_BACK.equals(action)) seek(pos() - BACK_SEC);
                else if (CA_FWD.equals(action)) seek(pos() + FWD_SEC);
            }

            @Override
            public void onStop() {
                pausedByFocus = false;
                pause();
            }
        });
        ms.setActive(true);
        IntentFilter nf = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(noisy, nf, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(noisy, nf);
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "라디오", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("라디오를 트는 동안 잠금 화면에서 멈추고 15초 뒤로, 30초 앞으로 옮길 수 있어요");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent == null ? null : intent.getAction();
        // 포그라운드 서비스는 시작하고 곧바로 알림을 띄워야 한다
        foreground();
        if (ACT_LOAD.equals(a)) {
            Ep e = pending;
            pending = null;
            if (e != null) load(e);
            else if (ep == null) stopAll(true);
            return START_NOT_STICKY;
        }
        if (ACT_PLAY.equals(a) || ACT_TOGGLE.equals(a)) {
            if (ep == null) {
                // 위젯 ▶ · 쉬다 끝난 뒤 앱의 ▶: 넘겨 둔 이어 들을 회차를 바로
                Ep saved = savedEp();
                if (saved == null) {
                    stopAll(true);
                    return START_NOT_STICKY;
                }
                saved.play = true;
                load(saved);
            } else if (ACT_TOGGLE.equals(a) && (playing || playWhenReady)) {
                pausedByFocus = false;
                pause();
            } else play();
            return START_NOT_STICKY;
        }
        if (ACT_NEXT.equals(a)) {
            // 위젯 ⏭: 앱이 넘긴 이어 틀 차례의 다음 회차, 바로 튼다
            Ep n = nextEp(this, ep != null ? ep.id : widgetData(this).optString("id", ""));
            if (n == null) {
                if (ep == null) stopAll(true);
                return START_NOT_STICKY;
            }
            n.play = true;
            load(n);
            return START_NOT_STICKY;
        }
        if (ep == null) {
            // 붙잡은 회차가 없으면 할 일이 없다 (15초 · 30초는 저장된 자리만 옮긴다)
            if (ACT_BACK.equals(a)) nudgeSaved(this, -BACK_SEC);
            else if (ACT_FWD.equals(a)) nudgeSaved(this, FWD_SEC);
            stopAll(!ACT_STOP.equals(a));
            return START_NOT_STICKY;
        }
        if (ACT_PAUSE.equals(a)) {
            pausedByFocus = false;
            pause();
        } else if (ACT_BACK.equals(a)) seek(pos() - BACK_SEC);
        else if (ACT_FWD.equals(a)) seek(pos() + FWD_SEC);
        else if (ACT_SEEK.equals(a)) seek(intent.getDoubleExtra("pos", pos()));
        else if (ACT_SPEED.equals(a)) setSpeed(intent.getFloatExtra("speed", speed));
        else if (ACT_STOP.equals(a)) {
            prefs(this).edit().remove("last").apply();
            stopAll(false);
        } else if (ACT_DISMISS.equals(a)) stopAll(true);
        return START_NOT_STICKY;
    }

    /** 위젯에 넘겨 둔 회차 (주소가 있어야 튼다) */
    private Ep savedEp() {
        JSONObject w = widgetData(this);
        String id = w.optString("id", "");
        String src = w.optString("src", "");
        if (id.isEmpty() || src.isEmpty()) return null;
        if (src.startsWith("/") && !new File(src).isFile()) {
            // 받아 둔 파일을 라디오 화면에서 지웠다: 같은 회차를 인터넷 주소로 (12/28: 위젯 ▶ 가 계속 실패했다)
            try {
                JSONObject cat = new JSONObject(readAsset(this, "public/radio/episodes.json"));
                JSONArray arr = cat.optJSONArray("episodes");
                for (int i = 0; arr != null && i < arr.length(); i++) {
                    JSONObject o = arr.optJSONObject(i);
                    if (o != null && id.equals(o.optString("id"))) src = epFrom(this, cat, o).src;
                }
            } catch (Exception ignored) {
                // 목록을 못 읽으면 있던 주소 그대로
            }
        }
        Ep e = new Ep();
        e.id = id;
        e.src = src;
        e.title = w.optString("title", "");
        e.sub = w.optString("sub", w.optString("cat", ""));
        e.art = w.optString("thumb", "");
        e.pos = w.optDouble("pos", 0);
        e.speed = (float) w.optDouble("speed", prefs(this).getFloat("speed", 1f));
        e.bytes = w.optLong("bytes", 0);
        return e;
    }

    /* ---------- 불러오기 · 틀기 · 멈추기 ---------- */

    private void load(Ep e) {
        if (ep != null && fetchRatio >= 0 && e.id.equals(ep.id)) {
            // 같은 회차를 받는 중: 자리 · 틀지만 맞춘다 (다 받으면 그 자리부터)
            startAt = Math.max(0, e.pos);
            curPos = startAt;
            if (e.play) play();
            else RadioPlayerPlugin.emitState();
            return;
        }
        if (ep != null && mp != null && e.id.equals(ep.id) && e.src.equals(ep.src)) {
            // 같은 회차: 자리 · 빠르기만 맞춘다
            ep.title = e.title;
            ep.sub = e.sub;
            if (Math.abs(pos() - e.pos) > 2) seek(e.pos);
            if (e.speed > 0) setSpeed(e.speed);
            if (e.play) play();
            else {
                updateSession();
                notifyNow();
                RadioPlayerPlugin.emitState();
            }
            return;
        }
        if (ep != null) {
            readPos();
            remember();
        }
        h.removeCallbacks(tick);
        releaseMp();
        ep = e;
        if (e.speed > 0) speed = Math.max(0.5f, Math.min(2f, e.speed));
        startAt = Math.max(0, e.pos);
        prepared = false;
        playWhenReady = e.play;
        playing = e.play;
        ended = false;
        buffering = true;
        error = "";
        curId = e.id;
        curPos = startAt;
        JSONObject last = lastData(this);
        curDur = e.id.equals(last.optString("id")) ? last.optDouble("dur", 0) : 0;
        art = loadArt(this, e.art, 512);
        if (e.play) requestFocus();
        // 위젯도 지금 트는 회차로
        patchWidget(true);
        saveLast();
        updateSession();
        notifyNow();
        RadioPlayerPlugin.emitState();

        // 인터넷 주소면: 다 받은 파일이 있으면 그걸로, 없으면 먼저 받아서 (스트림은 자리 이동이 안 된다)
        File local = localFor(this, e);
        if (local != null) e.src = local.getAbsolutePath();
        if (!e.src.startsWith("/")) {
            final int g = ++loadGen;
            final Ep want = e;
            fetchRatio = 0f;
            notifyNow();
            RadioPlayerPlugin.emitState();
            new Thread(() -> {
                File f = fetch(want, g);
                h.post(() -> {
                    if (g != loadGen || ep != want) return;
                    fetchRatio = -1f;
                    if (f != null) want.src = f.getAbsolutePath();
                    prepare(want);
                });
            }, "duo-radio-fetch").start();
            return;
        }
        loadGen++;
        prepare(e);
    }

    /** 다 받아 둔 파일 (files/radio/<이름>, 크기를 알면 같아야) */
    static File localFor(Context c, Ep e) {
        if (e.src.startsWith("/")) return null;
        File f = new File(new File(c.getFilesDir(), "radio"), fileName(e.src));
        if (f.isFile() && f.length() >= 64 * 1024 && (e.bytes <= 0 || f.length() == e.bytes)) return f;
        return null;
    }

    static String fileName(String src) {
        String n = src.substring(src.lastIndexOf('/') + 1);
        int q = n.indexOf('?');
        return q >= 0 ? n.substring(0, q) : n;
    }

    /** 받기 (다른 스레드): .part 로 받고 크기가 맞으면 이름을 바꾼다. 넘김 주소와 비공개 저장소 토큰은 PrivateAccess 가 맡는다. 실패면 null */
    private File fetch(Ep e, int g) {
        File dir = new File(getFilesDir(), "radio");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        String name = fileName(e.src);
        File out = new File(dir, name);
        // 받기마다 다른 임시 파일 (Duet N9): 같은 회차를 빨리 다시 고르면 옛 받기의 finally 가 새 받기의 .part 를 지웠다
        File part = new File(dir, name + "." + g + ".part");
        HttpURLConnection c = null;
        try {
            c = PrivateAccess.open(this, e.src, 15000, 30000);
            long total = c.getContentLengthLong();
            if (total <= 0) total = e.bytes;
            long done = 0;
            long lastUi = 0;
            try (InputStream in = c.getInputStream(); FileOutputStream os = new FileOutputStream(part)) {
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) {
                    if (g != loadGen) return null;
                    os.write(buf, 0, n);
                    done += n;
                    long now = SystemClock.uptimeMillis();
                    if (total > 0 && now - lastUi > 700) {
                        lastUi = now;
                        final float r = Math.min(1f, (float) done / total);
                        h.post(() -> {
                            if (g != loadGen) return;
                            fetchRatio = r;
                            notifyNow();
                            RadioPlayerPlugin.emitState();
                        });
                    }
                }
            }
            long len = part.length();
            if (len < 64 * 1024 || (total > 0 && len != total)) return null;
            //noinspection ResultOfMethodCallIgnored
            out.delete();
            return part.renameTo(out) ? out : null;
        } catch (Exception ex) {
            return null;
        } finally {
            if (c != null) c.disconnect();
            //noinspection ResultOfMethodCallIgnored
            part.delete();
        }
    }

    /** MediaPlayer 를 만들어 준비한다 (파일이면 자리 이동이 된다) */
    private void prepare(Ep e) {
        MediaPlayer p = new MediaPlayer();
        mp = p;
        p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        p.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
        p.setOnPreparedListener(x -> {
            if (x != mp) return;
            prepared = true;
            buffering = false;
            curDur = Math.max(0, x.getDuration() / 1000.0);
            if (startAt > 0.5) {
                seekingTo = startAt;
                x.seekTo((long) (startAt * 1000), MediaPlayer.SEEK_CLOSEST);
            }
            if (playWhenReady) {
                playWhenReady = false;
                play();
            } else {
                playing = false;
                updateSession();
                notifyNow();
                RadioPlayerPlugin.emitState();
                armIdleStop();
            }
        });
        p.setOnCompletionListener(x -> {
            if (x == mp) complete();
        });
        p.setOnSeekCompleteListener(x -> {
            if (x != mp) return;
            seekingTo = -1;
            readPos();
            RadioPlayerPlugin.emitState();
        });
        p.setOnErrorListener((x, what, extra) -> {
            if (x != mp) return true;
            failed();
            return true;
        });
        p.setOnInfoListener((x, what, extra) -> {
            if (x != mp) return false;
            if (what == MediaPlayer.MEDIA_INFO_BUFFERING_START) buffering = true;
            else if (what == MediaPlayer.MEDIA_INFO_BUFFERING_END) buffering = false;
            else return false;
            RadioPlayerPlugin.emitState();
            return false;
        });
        try {
            if (e.src.startsWith("/")) {
                // 받아 둔 파일 (파일 기술자는 setDataSource 가 복사해 가니 바로 닫아도 된다)
                try (FileInputStream in = new FileInputStream(e.src)) {
                    p.setDataSource(in.getFD());
                }
            } else p.setDataSource(this, Uri.parse(e.src));
            p.prepareAsync();
        } catch (Exception ex) {
            failed();
        }
    }

    private void failed() {
        stayAwake(false);
        readPos();
        error = "load";
        playing = false;
        playWhenReady = false;
        buffering = false;
        prepared = false;
        h.removeCallbacks(tick);
        releaseMp();
        updateSession();
        notifyNow();
        RadioPlayerPlugin.emitState();
        armIdleStop();
    }

    private void play() {
        if (ep == null) return;
        if (!requestFocus()) {
            // 통화 중이라 소리를 못 얻음: 「재생 중」으로 남지 않게 멈춘 것으로 둔다 (12/28 Duet A4)
            pause();
            return;
        }
        idle.removeCallbacksAndMessages(null);
        pauseListenMode();
        if (fetchRatio >= 0) {
            // 받는 중: 다 받으면 튼다
            playWhenReady = true;
            playing = true;
            buffering = true;
            foreground();
            RadioPlayerPlugin.emitState();
            return;
        }
        if (mp == null) {
            // 오류 뒤 다시 누름: 그 자리부터 다시 불러온다
            Ep e = ep;
            e.pos = curPos;
            e.play = true;
            ep = null;
            load(e);
            return;
        }
        if (!prepared) {
            playWhenReady = true;
            playing = true;
            buffering = true;
            foreground();
            RadioPlayerPlugin.emitState();
            return;
        }
        try {
            if (ended) {
                seekingTo = 0;
                mp.seekTo(0L, MediaPlayer.SEEK_CLOSEST);
            }
            mp.start();
            applySpeed();
        } catch (Exception ex) {
            failed();
            return;
        }
        ended = false;
        playing = true;
        buffering = false;
        error = "";
        stayAwake(false);
        foreground();
        updateSession();
        RadioPlayerPlugin.emitState();
        h.removeCallbacks(tick);
        h.postDelayed(tick, 1000);
    }

    private void pause() {
        stayAwake(false);
        playWhenReady = false;
        if (mp != null && prepared) {
            try {
                if (mp.isPlaying()) mp.pause();
            } catch (Exception ignored) {
                // 이미 멈춤
            }
        }
        playing = false;
        buffering = false;
        h.removeCallbacks(tick);
        readPos();
        remember();
        updateSession();
        notifyNow();
        RadioPlayerPlugin.emitState();
        // 멈춰도 포그라운드는 유지한다 (잠금 화면 ▶ · 통화 뒤 이어 듣기). 대신 오래 멈춰 있으면 끝낸다
        armIdleStop();
    }

    private void seek(double sec) {
        double d = curDur;
        double t = Math.max(0, d > 1 ? Math.min(d - 0.5, sec) : sec);
        ended = false;
        // 트는 중이어도 바로 옮긴다 (스크립트 줄 · 목차 · 단어 시각 · 시크바 · 잠금 화면 막대)
        if (mp != null && prepared) {
            try {
                seekingTo = t;
                mp.seekTo((long) (t * 1000), MediaPlayer.SEEK_CLOSEST);
            } catch (Exception ignored) {
                seekingTo = -1;
            }
        } else startAt = t;
        curPos = t;
        remember();
        updateSession();
        notifyNow();
        RadioPlayerPlugin.emitState();
    }

    private void setSpeed(float s) {
        speed = Math.max(0.5f, Math.min(2f, s));
        prefs(this).edit().putFloat("speed", speed).apply();
        if (playing && prepared) applySpeed();
        updateSession();
    }

    /** 멈춘 플레이어에 빠르기를 넣으면 저절로 틀어지는 기기가 있어, 트는 중에만 넣는다 */
    private void applySpeed() {
        if (mp == null || !prepared) return;
        try {
            if (mp.isPlaying()) mp.setPlaybackParams(mp.getPlaybackParams().setSpeed(speed));
        } catch (Exception ignored) {
            // 빠르기를 못 바꾸는 기기는 1배로
        }
    }

    private void complete() {
        playing = false;
        ended = true;
        buffering = false;
        h.removeCallbacks(tick);
        curPos = curDur;
        saveLast();
        // 이어 틀기 (12/25): 화면이 꺼져 있으면 앱은 늦거나 멈춰 있어서, 앱이 넘긴 차례의 다음 회차를 서비스가 바로 튼다
        Ep n = ep != null && prefs(this).getBoolean("autoNext", false) ? queuedEp(this, ep.id) : null;
        if (n != null) {
            // 앱이 끝난 회차를 「들음」으로 적게 먼저 알린다
            RadioPlayerPlugin.emitState();
            n.play = true;
            stayAwake(true);
            load(n);
            return;
        }
        // 다 들은 회차는 위젯의 「이어 듣기」에서 뺀다 (다음 회차는 앱이 정한다)
        JSONObject w = widgetData(this);
        if (ep != null && ep.id.equals(w.optString("id"))) {
            try {
                JSONObject empty = new JSONObject();
                empty.put("id", "");
                empty.put("count", w.optInt("count", 0));
                empty.put("next", "");
                prefs(this).edit().putString("widget", empty.toString()).apply();
            } catch (Exception ignored) {
                // 그대로
            }
        }
        DuoWidgetRadio.refresh(this);
        abandonFocus();
        updateSession();
        notifyNow();
        RadioPlayerPlugin.emitState();
        armIdleStop();
    }

    private void stayAwake(boolean on) {
        try {
            if (on) {
                if (awake == null) {
                    awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "duo:radio-next");
                    awake.setReferenceCounted(false);
                }
                // 느린 인터넷에서도 한 편(5~11MB)을 받을 만큼만
                awake.acquire(5 * 60 * 1000L);
            } else if (awake != null && awake.isHeld()) awake.release();
        } catch (Exception ignored) {
            // 못 깨워 둬도 받기는 한다
        }
    }

    private void armIdleStop() {
        idle.removeCallbacksAndMessages(null);
        idle.postDelayed(() -> {
            if (!playing) stopAll(true);
        }, IDLE_STOP_MS);
    }

    /** keep: 자리를 남기고 끝냄(알림 치움·오래 멈춤) / false: 「처음부터 다시」 */
    void stopAll(boolean keep) {
        stayAwake(false);
        if (keep && ep != null) {
            readPos();
            remember();
        }
        playing = false;
        playWhenReady = false;
        buffering = false;
        h.removeCallbacksAndMessages(null);
        idle.removeCallbacksAndMessages(null);
        releaseMp();
        abandonFocus();
        ep = null;
        curId = "";
        RadioPlayerPlugin.emitState();
        if (Build.VERSION.SDK_INT >= 33) stopForeground(STOP_FOREGROUND_REMOVE);
        else stopForeground(true);
        cancelNotif();
        stopSelf();
    }

    private void releaseMp() {
        prepared = false;
        seekingTo = -1;
        // 받던 것도 끊는다 (다른 회차 · 끝냄)
        loadGen++;
        fetchRatio = -1f;
        if (mp != null) {
            try {
                mp.release();
            } catch (Exception ignored) {
                // 이미 풀림
            }
            mp = null;
        }
    }

    double pos() {
        readPos();
        return curPos;
    }

    private void readPos() {
        if (seekingTo >= 0) {
            curPos = seekingTo;
            return;
        }
        if (mp != null && prepared) {
            try {
                curPos = mp.getCurrentPosition() / 1000.0;
            } catch (Exception ignored) {
                // 그대로
            }
        }
    }

    /** 듣기 모드가 읽고 있으면 멈춘다 (소리가 겹치지 않게) */
    private void pauseListenMode() {
        if (ListenService.live == null) return;
        try {
            startService(new Intent(this, ListenService.class).setAction(ListenService.ACT_PAUSE));
        } catch (Exception ignored) {
            // 못 멈추면 오디오 포커스가 멈춘다
        }
    }

    /* ---------- 오디오 포커스 (전화·다른 앱 소리) ---------- */

    private boolean requestFocus() {
        if (focus == null) {
            focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .setOnAudioFocusChangeListener(f -> {
                    if (f == AudioManager.AUDIOFOCUS_LOSS) {
                        // 다른 앱이 소리를 가져감: 멈추고 저절로 다시 틀지 않는다
                        pausedByFocus = false;
                        pause();
                    } else if (f == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT || f == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
                        // 전화·길 안내 등 잠깐: 말소리라 줄이지 않고 멈췄다가, 끝나면 이어 튼다
                        // 길 안내로 멈춘 뒤 전화가 오면 신호가 두 번 온다: 이미 멈춘 때는 표시를 지우지 않는다 (12/28, ListenService 와 같게)
                        if (playing) pausedByFocus = true;
                        pause();
                    } else if (f == AudioManager.AUDIOFOCUS_GAIN && pausedByFocus) {
                        pausedByFocus = false;
                        play();
                    }
                })
                .build();
        }
        return am.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_FAILED;
    }

    private void abandonFocus() {
        if (focus != null) am.abandonAudioFocusRequest(focus);
    }

    /* ---------- 들은 자리 · 위젯 ---------- */

    private void saveLast() {
        if (ep == null) return;
        try {
            JSONObject o = new JSONObject();
            o.put("id", ep.id);
            o.put("src", ep.src);
            o.put("pos", ended ? curDur : curPos);
            o.put("dur", curDur);
            o.put("ended", ended);
            o.put("at", System.currentTimeMillis());
            prefs(this).edit().putString("last", o.toString()).apply();
            putPos(this, ep.id, ended ? curDur : curPos, curDur, ended);
        } catch (Exception ignored) {
            // 다음에
        }
    }

    /* ---------- 회차마다 들은 자리 (posMap) ---------- */

    static JSONObject posMap(Context c) {
        try {
            return new JSONObject(prefs(c).getString("posMap", "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    static synchronized void putPos(Context c, String id, double pos, double dur, boolean ended) {
        try {
            JSONObject m = posMap(c);
            JSONObject o = new JSONObject();
            o.put("pos", pos);
            o.put("dur", dur);
            o.put("ended", ended);
            o.put("at", System.currentTimeMillis());
            m.put(id, o);
            // 오래된 것부터 30개만 남긴다
            if (m.length() > 30) {
                String oldest = null;
                long t = Long.MAX_VALUE;
                for (Iterator<String> it = m.keys(); it.hasNext(); ) {
                    String k = it.next();
                    long at = m.optJSONObject(k) == null ? 0 : m.optJSONObject(k).optLong("at", 0);
                    if (at < t) {
                        t = at;
                        oldest = k;
                    }
                }
                if (oldest != null) m.remove(oldest);
            }
            prefs(c).edit().putString("posMap", m.toString()).apply();
        } catch (Exception ignored) {
            // 다음에
        }
    }

    /** 서비스가 없을 때 위젯 15초 · 30초: 저장된 자리만 옮긴다 (다음 ▶ 가 그 자리부터) */
    static synchronized void nudgeSaved(Context c, double d) {
        try {
            JSONObject w = widgetData(c);
            String id = w.optString("id", "");
            if (id.isEmpty()) return;
            double dur = w.optDouble("dur", 0);
            double p = Math.max(0, w.optDouble("pos", 0) + d);
            if (dur > 1) p = Math.min(dur - 1, p);
            w.put("pos", Math.round(p));
            w.put("at", System.currentTimeMillis());
            prefs(c).edit().putString("widget", w.toString()).apply();
            putPos(c, id, p, dur, false);
            JSONObject l = lastData(c);
            if (id.equals(l.optString("id"))) {
                l.put("pos", p);
                l.put("ended", false);
                l.put("at", System.currentTimeMillis());
                prefs(c).edit().putString("last", l.toString()).apply();
            }
        } catch (Exception ignored) {
            // 그대로
        }
        DuoWidgetRadio.refresh(c);
    }

    /* ---------- 다음 회차 (APK 안 회차 목록에서) ---------- */

    static String readAsset(Context c, String path) throws Exception {
        try (InputStream in = c.getAssets().open(path)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    /** 앱이 넘긴 「이어 틀 차례」(shelf.ts 의 queueAfter)에서 지금 회차 다음 것. 그 뒤로 다 들은 회차는 건너뛴다. 없으면 null */
    static Ep queuedEp(Context c, String curId) {
        try {
            JSONArray q = new JSONArray(prefs(c).getString("queue", "[]"));
            if (q.length() == 0) return null;
            int from = 0;
            for (int i = 0; i < q.length(); i++) if (q.optString(i).equals(curId)) from = i + 1;
            JSONObject cat = new JSONObject(readAsset(c, "public/radio/episodes.json"));
            JSONArray arr = cat.optJSONArray("episodes");
            if (arr == null) return null;
            JSONObject heard = posMap(c);
            for (int i = from; i < q.length(); i++) {
                String id = q.optString(i);
                JSONObject p = heard.optJSONObject(id);
                if (id.isEmpty() || id.equals(curId) || (p != null && p.optBoolean("ended"))) continue;
                for (int k = 0; k < arr.length(); k++) {
                    JSONObject o = arr.optJSONObject(k);
                    if (o != null && id.equals(o.optString("id"))) return epFrom(c, cat, o);
                }
            }
        } catch (Exception ignored) {
            // 아래 옛 차례로
        }
        return null;
    }

    /** 다음 회차: 앱이 넘긴 차례, 없으면(앱을 아직 안 열었으면) 같은 카테고리의 중요도 순. 회차가 하나뿐이면 null */
    static Ep nextEp(Context c, String curId) {
        Ep queued = queuedEp(c, curId);
        if (queued != null) return queued;
        try {
            JSONObject cat = new JSONObject(readAsset(c, "public/radio/episodes.json"));
            JSONArray arr = cat.optJSONArray("episodes");
            if (arr == null || arr.length() == 0) return null;
            List<JSONObject> eps = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++) eps.add(arr.getJSONObject(i));
            Collections.sort(eps, (x, y) -> {
                int p = Integer.compare(x.optInt("priority", 99), y.optInt("priority", 99));
                if (p != 0) return p;
                int d = y.optString("createdAt").compareTo(x.optString("createdAt"));
                return d != 0 ? d : x.optString("id").compareTo(y.optString("id"));
            });
            int at = -1;
            for (int i = 0; i < eps.size(); i++) if (eps.get(i).optString("id").equals(curId)) at = i;
            JSONObject pick = null;
            if (at < 0) pick = eps.get(0);
            else {
                String k = eps.get(at).optString("category");
                for (int i = at + 1; i < eps.size() && pick == null; i++) if (k.equals(eps.get(i).optString("category"))) pick = eps.get(i);
                if (pick == null) pick = eps.get((at + 1) % eps.size());
                if (pick.optString("id").equals(curId)) return null;
            }
            return epFrom(c, cat, pick);
        } catch (Exception e) {
            return null;
        }
    }

    static Ep epFrom(Context c, JSONObject cat, JSONObject o) {
        Ep e = new Ep();
        e.id = o.optString("id");
        String audio = o.optString("audio");
        String name = audio.substring(audio.lastIndexOf('/') + 1);
        int q = name.indexOf('?');
        if (q >= 0) name = name.substring(0, q);
        // 앱이 받아 둔 파일 (Filesystem Directory.Data = files/radio/) — 다 받은 것만
        File f = new File(new File(c.getFilesDir(), "radio"), name);
        long bytes = o.optLong("bytes", 0);
        e.bytes = bytes;
        if (f.isFile() && f.length() > 64 * 1024 && (bytes <= 0 || f.length() == bytes)) e.src = f.getAbsolutePath();
        else e.src = audio.startsWith("http") ? audio : cat.optString("audioBase", DEFAULT_AUDIO_BASE) + audio;
        e.title = o.optString("title");
        String label = "📻 라디오";
        JSONArray cats = cat.optJSONArray("categories");
        if (cats != null) {
            for (int i = 0; i < cats.length(); i++) {
                JSONObject k = cats.optJSONObject(i);
                if (k != null && o.optString("category").equals(k.optString("key", k.optString("id")))) label = k.optString("icon", k.optString("emoji", "📻")) + " " + k.optString("label");
            }
        }
        e.sub = label + SUB_TAIL;
        String thumb = o.optString("thumb", "");
        e.art = thumb.isEmpty() ? "" : "public/radio/thumbs/" + thumb.substring(thumb.lastIndexOf('/') + 1);
        // 이 서비스가 듣던 자리가 있으면 거기부터 (다 들었으면 처음부터)
        JSONObject pm = posMap(c).optJSONObject(e.id);
        if (pm != null && !pm.optBoolean("ended") && pm.optDouble("pos", 0) < pm.optDouble("dur", 1e9) - 20) e.pos = pm.optDouble("pos", 0);
        e.speed = prefs(c).getFloat("speed", 1f);
        return e;
    }

    private void remember() {
        if (ep == null) return;
        saveLast();
        patchWidget(false);
    }

    /** 위젯 자료를 지금 회차로 (full: 제목·썸네일까지 바꿈 — 새 회차를 틀 때) */
    private void patchWidget(boolean full) {
        if (ep == null) return;
        try {
            JSONObject w = widgetData(this);
            boolean same = ep.id.equals(w.optString("id"));
            if (!same && !full) return;
            if (!same) {
                int count = w.optInt("count", 0);
                w = new JSONObject();
                w.put("count", count);
            }
            w.put("id", ep.id);
            w.put("src", ep.src);
            w.put("title", ep.title);
            w.put("sub", ep.sub);
            if (!same) w.put("cat", ep.sub.replace(SUB_TAIL, ""));
            w.put("thumb", ep.art);
            w.put("pos", Math.round(curPos));
            if (curDur > 0) w.put("dur", Math.round(curDur));
            w.put("speed", (double) speed);
            w.put("at", System.currentTimeMillis());
            prefs(this).edit().putString("widget", w.toString()).apply();
        } catch (Exception ignored) {
            // 위젯은 다음에
        }
        DuoWidgetRadio.refresh(this);
    }

    /** APK 안 썸네일 (public/radio/thumbs/…webp) */
    static Bitmap loadArt(Context c, String asset, int max) {
        if (asset == null || asset.isEmpty()) return null;
        try (InputStream in = c.getAssets().open(asset)) {
            Bitmap b = BitmapFactory.decodeStream(in);
            if (b == null) return null;
            if (b.getWidth() <= max && b.getHeight() <= max) return b;
            return Bitmap.createScaledBitmap(b, max, max, true);
        } catch (Exception e) {
            return null;
        }
    }

    /* ---------- 알림 · 잠금 화면 ---------- */

    private void updateSession() {
        updateSession(true);
    }

    /** widget: 위젯도 다시 그릴지 (5초 tick 은 remember() 가 이미 그려서 false) */
    private void updateSession(boolean widget) {
        String title = ep == null ? "라디오" : ep.title;
        String sub = ep == null ? "" : ep.sub;
        long durMs = curDur > 0 ? (long) (curDur * 1000) : 0;
        // A2: 메타데이터(512px 그림 포함)는 바뀔 때만 보낸다. 자리는 아래 PlaybackState 로 시스템이 스스로 움직인다
        String key = (ep == null ? "" : ep.id) + "\n" + title + "\n" + sub + "\n" + durMs + "\n" + (art == null ? 0 : System.identityHashCode(art));
        if (!key.equals(metaKey)) {
            metaKey = key;
            MediaMetadata.Builder m = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, sub)
                .putString(MediaMetadata.METADATA_KEY_ALBUM, "발목 잡히지마! 라디오");
            if (durMs > 0) m.putLong(MediaMetadata.METADATA_KEY_DURATION, durMs);
            if (art != null) m.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art);
            ms.setMetadata(m.build());
        }
        int state = buffering && playing ? PlaybackState.STATE_BUFFERING : playing ? PlaybackState.STATE_PLAYING : error.isEmpty() ? PlaybackState.STATE_PAUSED : PlaybackState.STATE_ERROR;
        ms.setPlaybackState(new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_SEEK_TO | PlaybackState.ACTION_FAST_FORWARD | PlaybackState.ACTION_REWIND | PlaybackState.ACTION_STOP)
            // 안드로이드 13 이상 잠금 화면은 이 두 단추를 이전·다음 자리에 놓는다
            .addCustomAction(new PlaybackState.CustomAction.Builder(CA_BACK, "15초 뒤로", R.drawable.ic_radio_rew).build())
            .addCustomAction(new PlaybackState.CustomAction.Builder(CA_FWD, "30초 앞으로", R.drawable.ic_radio_ff).build())
            .setState(state, (long) (curPos * 1000), playing ? speed : 0f, SystemClock.elapsedRealtime())
            .build());
        // 위젯 ⏯ 그림 · 자리도 잠금 화면 · 알림과 같은 상태로 (멈춤·재생·건너뛰기·버퍼링·오류 경로는 그대로 그린다)
        if (widget) DuoWidgetRadio.refresh(this);
    }

    private PendingIntent act(String a, int code) {
        Intent i = new Intent(this, RadioService.class).setAction(a);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification build() {
        Notification.Builder b = new Notification.Builder(this, CH)
            .setSmallIcon(R.drawable.ic_stat_clawd)
            .setContentTitle(ep == null ? "라디오" : ep.title)
            .setContentText(ep == null ? "" : fetchRatio >= 0 ? "음성을 받는 중 " + Math.round(fetchRatio * 100) + "%" : ep.sub)
            .setContentIntent(WidgetData.openScreen(this, ep == null ? "radio" : "radio-open:" + ep.id))
            .setDeleteIntent(act(ACT_DISMISS, 405))
            .setOngoing(playing)
            .setShowWhen(false)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(new Notification.Action.Builder(Icon.createWithResource(this, R.drawable.ic_radio_rew), "15초 뒤로", act(ACT_BACK, 401)).build())
            .addAction(new Notification.Action.Builder(Icon.createWithResource(this, playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play), playing ? "멈춤" : "재생", act(ACT_TOGGLE, 402)).build())
            .addAction(new Notification.Action.Builder(Icon.createWithResource(this, R.drawable.ic_radio_ff), "30초 앞으로", act(ACT_FWD, 403)).build())
            .setStyle(new Notification.MediaStyle().setMediaSession(ms.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
        if (art != null) b.setLargeIcon(art);
        return b.build();
    }

    private void foreground() {
        Notification n = build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NOTIF_ID, n);
        } catch (Exception e) {
            // 백그라운드에서 다시 올리기가 막히면 알림만 바꾸고 계속 튼다
            notifyNow();
        }
    }

    private void notifyNow() {
        try {
            getSystemService(NotificationManager.class).notify(NOTIF_ID, build());
        } catch (Exception ignored) {
            // 알림 권한이 없으면 그만
        }
    }

    private void cancelNotif() {
        try {
            getSystemService(NotificationManager.class).cancel(NOTIF_ID);
        } catch (Exception ignored) {
            // 없으면 그만
        }
    }

    @Override
    public void onDestroy() {
        stayAwake(false);
        live = null;
        playing = false;
        buffering = false;
        curId = "";
        h.removeCallbacksAndMessages(null);
        idle.removeCallbacksAndMessages(null);
        releaseMp();
        abandonFocus();
        cancelNotif();
        ms.release();
        try {
            unregisterReceiver(noisy);
        } catch (Exception ignored) {
            // 이미 풀림
        }
        // 시스템이 끝낸 경우에도 앱 화면 · 위젯이 멈춤으로 맞추게
        RadioPlayerPlugin.emitState();
        DuoWidgetRadio.refresh(this);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
