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
import java.io.FileInputStream;
import java.io.InputStream;
import org.json.JSONObject;

/**
 * 라디오 재생 서비스 (12/13): AI 팟캐스트 회차 한 편(긴 음성 파일 하나)을 화면을 꺼도, 앱을 내려도 튼다.
 * - 앱(src/features/radio/radioPlayer.ts)이 RadioPlayerPlugin.load 로 회차(받아 둔 파일 경로 또는 인터넷 주소)·자리·빠르기를 넘긴다.
 * - 잠금 화면·알림: 15초 뒤로 · 재생/멈춤 · 30초 앞으로, 위치 막대(MediaSession), 이어폰 단추, 이어폰을 빼면 멈춤.
 * - 들은 자리는 5초마다 prefs(duo_radio 의 last)에 적는다. 앱이 다시 열리면 RadioPlayer.state 로 받아 가고,
 *   라디오 위젯(DuoWidgetRadio)도 같은 회차면 이 자리를 보여 준다.
 * - 위젯 ▶ (ACT_TOGGLE): 서비스가 없으면 앱이 넘겨 둔 「이어 들을 회차」(prefs 의 widget)를 앱을 열지 않고 바로 튼다.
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
    private int ticks = 0;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Handler idle = new Handler(Looper.getMainLooper());

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (!playing) return;
            readPos();
            RadioPlayerPlugin.emitState();
            if (++ticks % 5 == 0) {
                remember();
                updateSession();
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
            ch.setDescription("라디오를 트는 동안 잠금 화면에서 멈추고 15초 뒤로 · 30초 앞으로 옮길 수 있어요");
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
        if (ep == null) {
            // 붙잡은 회차가 없으면 할 일이 없다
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
        Ep e = new Ep();
        e.id = id;
        e.src = src;
        e.title = w.optString("title", "");
        e.sub = w.optString("sub", w.optString("cat", ""));
        e.art = w.optString("thumb", "");
        e.pos = w.optDouble("pos", 0);
        e.speed = (float) w.optDouble("speed", prefs(this).getFloat("speed", 1f));
        return e;
    }

    /* ---------- 불러오기 · 틀기 · 멈추기 ---------- */

    private void load(Ep e) {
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
        if (!requestFocus()) return;
        idle.removeCallbacksAndMessages(null);
        pauseListenMode();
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
        foreground();
        updateSession();
        RadioPlayerPlugin.emitState();
        h.removeCallbacks(tick);
        h.postDelayed(tick, 1000);
    }

    private void pause() {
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

    private void armIdleStop() {
        idle.removeCallbacksAndMessages(null);
        idle.postDelayed(() -> {
            if (!playing) stopAll(true);
        }, IDLE_STOP_MS);
    }

    /** keep: 자리를 남기고 끝냄(알림 치움·오래 멈춤) / false: 「처음부터 다시」 */
    void stopAll(boolean keep) {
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
                        boolean was = playing;
                        pause();
                        pausedByFocus = was;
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
        } catch (Exception ignored) {
            // 다음에
        }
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
            if (!same) w.put("cat", ep.sub);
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
        MediaMetadata.Builder m = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, ep == null ? "라디오" : ep.title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, ep == null ? "" : ep.sub)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, "발목 잡히지마! 라디오");
        if (curDur > 0) m.putLong(MediaMetadata.METADATA_KEY_DURATION, (long) (curDur * 1000));
        if (art != null) m.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art);
        ms.setMetadata(m.build());
        int state = buffering && playing ? PlaybackState.STATE_BUFFERING : playing ? PlaybackState.STATE_PLAYING : error.isEmpty() ? PlaybackState.STATE_PAUSED : PlaybackState.STATE_ERROR;
        ms.setPlaybackState(new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_SEEK_TO | PlaybackState.ACTION_FAST_FORWARD | PlaybackState.ACTION_REWIND | PlaybackState.ACTION_STOP)
            // 안드로이드 13 이상 잠금 화면은 이 두 단추를 이전·다음 자리에 놓는다
            .addCustomAction(new PlaybackState.CustomAction.Builder(CA_BACK, "15초 뒤로", R.drawable.ic_radio_rew).build())
            .addCustomAction(new PlaybackState.CustomAction.Builder(CA_FWD, "30초 앞으로", R.drawable.ic_radio_ff).build())
            .setState(state, (long) (curPos * 1000), playing ? speed : 0f, SystemClock.elapsedRealtime())
            .build());
    }

    private PendingIntent act(String a, int code) {
        Intent i = new Intent(this, RadioService.class).setAction(a);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification build() {
        Notification.Builder b = new Notification.Builder(this, CH)
            .setSmallIcon(R.drawable.ic_stat_clawd)
            .setContentTitle(ep == null ? "라디오" : ep.title)
            .setContentText(ep == null ? "" : ep.sub)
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
