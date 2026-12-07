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
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.PlaybackParams;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import org.json.JSONObject;

/**
 * 듣기 모드 재생 서비스 (12/7): 화면을 꺼도, 앱을 내려도 계속 읽는다.
 * - 앱(ListenScreen)이 한 판의 단어마다 읽을 차례(steps)를 만들어 넘긴다 (ListenPlayerPlugin.start).
 * - 영어는 받아 둔 음성 파일 → 인터넷(Pages) 주소 → 폰 음성(TextToSpeech) 순, 한국어 뜻·해석은 폰 음성.
 * - 잠금 화면·알림의 이전/멈춤/다음, 이어폰 단추(MediaSession), 이어폰을 빼면 멈춤.
 * - 단어마다 빠르기·배경음악을 다시 읽는다 (위젯 − + · 음표 단추가 바꾼 값, WidgetData prefs).
 * - 들은 자리는 prefs 에 적고 위젯의 「남은 단어」도 바꾼다. 앱은 다시 열릴 때 ListenPlayer.state 로 맞춘다.
 */
public class ListenService extends Service {
    static final String CH = "listen";
    static final int NOTIF_ID = 7101;
    static final String ACT_START = "start";
    static final String ACT_TOGGLE = "toggle";
    static final String ACT_NEXT = "next";
    static final String ACT_PREV = "prev";
    static final String ACT_STOP = "stop";
    static final String ACT_SEEK = "seek";

    /* ---------- 한 판 (앱에서 받음) ---------- */

    static final class Step {
        String t; // say · pause
        String lang; // en · ko
        String text;
        float rel = 1f; // 빠르기 배율 (두 번째로 읽는 단어는 0.85)
        String path; // 받아 둔 파일
        String url; // 인터넷 주소
        String mark; // word · ko · ex · blank (화면 표시용)
        long ms;
    }

    static final class Item {
        String id, lemma, ko;
        float est;
        List<Step> steps = new ArrayList<>();
    }

    static final class Playlist {
        String session;
        List<Item> items = new ArrayList<>();
        int index;
        float bgmVol = 0.3f;
        List<String> bgmTracks = new ArrayList<>();
    }

    /** 앱이 넘긴 새 판 (onStartCommand 에서 가져간다) */
    static volatile Playlist pending;
    static volatile ListenService live;

    /* ---------- 지금 상태 (앱이 물어본다) ---------- */

    static volatile String session = "";
    static volatile int index = 0;
    static volatile int total = 0;
    static volatile boolean playing = false;
    static volatile boolean ended = false;
    static volatile String mark = "";

    private Playlist pl;
    private final Handler h = new Handler(Looper.getMainLooper());
    private int gen = 0; // 멈추거나 넘길 때마다 올려서 진행 중인 콜백을 끊는다
    private int stepIdx = 0;
    private float speed = 1f;
    private MediaPlayer mp;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private Runnable afterTtsInit;
    private MediaSession ms;
    private PowerManager.WakeLock wake;
    private AudioManager am;
    private AudioFocusRequest focus;
    private boolean pausedByFocus = false;
    private MediaPlayer bgm;
    private boolean bgmReady = false;
    private boolean bgmOn = false;
    private int bgmIdx = 0;
    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(i.getAction())) pause();
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        live = this;
        am = (AudioManager) getSystemService(AUDIO_SERVICE);
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "duo:listen");
        wake.setReferenceCounted(false);
        tts = new TextToSpeech(this, st -> {
            ttsReady = st == TextToSpeech.SUCCESS;
            if (afterTtsInit != null) {
                Runnable r = afterTtsInit;
                afterTtsInit = null;
                h.post(r);
            }
        });
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override
            public void onStart(String id) {}

            @Override
            public void onDone(String id) {
                h.post(() -> stepDone(id));
            }

            @Override
            public void onError(String id) {
                h.post(() -> stepDone(id));
            }
        });
        ms = new MediaSession(this, "duo-listen");
        ms.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                resume();
            }

            @Override
            public void onPause() {
                pause();
            }

            @Override
            public void onSkipToNext() {
                seek(index + 1);
            }

            @Override
            public void onSkipToPrevious() {
                seek(index - 1);
            }

            @Override
            public void onStop() {
                stopAll();
            }
        });
        ms.setActive(true);
        IntentFilter nf = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(noisy, nf, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(noisy, nf);
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "듣기 모드", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("듣기 모드로 읽는 동안 잠금 화면에서 멈추고 넘길 수 있어요");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent == null ? null : intent.getAction();
        // 포그라운드 서비스는 시작하고 곧바로 알림을 띄워야 한다
        foreground();
        if (ACT_START.equals(a) && pending != null) {
            pl = pending;
            pending = null;
            session = pl.session;
            total = pl.items.size();
            ended = false;
            index = Math.max(0, Math.min(total - 1, pl.index));
            playing = true;
            begin();
        } else if (ACT_TOGGLE.equals(a)) {
            if (playing) pause();
            else resume();
        } else if (ACT_NEXT.equals(a)) seek(index + 1);
        else if (ACT_PREV.equals(a)) seek(index - 1);
        else if (ACT_SEEK.equals(a)) seek(intent.getIntExtra("index", index));
        else if (ACT_STOP.equals(a)) stopAll();
        else if (pl == null) stopAll();
        return START_NOT_STICKY;
    }

    /* ---------- 재생 ---------- */

    private void begin() {
        if (pl == null || pl.items.isEmpty()) {
            stopAll();
            return;
        }
        requestFocus();
        wake.acquire(60 * 60 * 1000L);
        if (ttsReady) startWord();
        else afterTtsInit = this::startWord;
    }

    private void startWord() {
        if (!playing || pl == null) return;
        if (index >= pl.items.size()) {
            finish();
            return;
        }
        gen++;
        stepIdx = 0;
        // 위젯에서 바꾼 빠르기·배경음악
        speed = WidgetData.listenSpeed(this);
        syncBgm();
        remember();
        updateSession();
        notifyNow();
        ListenPlayerPlugin.emitState();
        runStep();
    }

    private void runStep() {
        if (!playing || pl == null) return;
        Item it = pl.items.get(index);
        if (stepIdx >= it.steps.size()) {
            index++;
            startWord();
            return;
        }
        Step s = it.steps.get(stepIdx);
        final int g = gen;
        if (s.mark != null && !s.mark.isEmpty() && !s.mark.equals(mark)) {
            mark = s.mark;
            ListenPlayerPlugin.emitState();
        }
        if ("pause".equals(s.t)) {
            h.postDelayed(() -> {
                if (g == gen) next();
            }, s.ms);
            return;
        }
        duck(true);
        if (s.path != null && new File(s.path).exists()) playMedia(s.path, s, g);
        else if (s.url != null && !s.url.isEmpty()) playMedia(s.url, s, g);
        else speak(s, g);
    }

    private void next() {
        stepIdx++;
        runStep();
    }

    private void playMedia(String src, Step s, int g) {
        releaseMp();
        MediaPlayer p = new MediaPlayer();
        mp = p;
        try {
            p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            p.setDataSource(src);
            p.setOnPreparedListener(x -> {
                if (g != gen) return;
                try {
                    x.setPlaybackParams(new PlaybackParams().setSpeed(Math.max(0.5f, Math.min(2f, speed * s.rel))));
                } catch (Exception ignored) {
                    // 빠르기를 못 바꾸는 기기면 보통 빠르기로
                }
                x.start();
            });
            p.setOnCompletionListener(x -> {
                if (g != gen) return;
                releaseMp();
                duck(false);
                next();
            });
            p.setOnErrorListener((x, w, e) -> {
                if (g == gen) {
                    releaseMp();
                    speak(s, g); // 파일·인터넷이 안 되면 폰 음성으로
                }
                return true;
            });
            p.prepareAsync();
        } catch (Exception e) {
            releaseMp();
            speak(s, g);
        }
    }

    private void speak(Step s, int g) {
        if (!ttsReady) {
            next();
            return;
        }
        boolean ko = "ko".equals(s.lang);
        tts.setLanguage(ko ? Locale.KOREAN : Locale.US);
        // 앱의 폰 음성 눈금과 같게: 영어 0.9 × 빠르기, 한국어 1 × 빠르기
        tts.setSpeechRate(ko ? Math.max(0.6f, Math.min(1.6f, speed)) : 0.9f * speed * s.rel);
        Bundle b = new Bundle();
        b.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC);
        tts.speak(s.text == null ? "" : s.text, TextToSpeech.QUEUE_FLUSH, b, g + ":" + index + ":" + stepIdx);
    }

    private void stepDone(String id) {
        if (!(gen + ":" + index + ":" + stepIdx).equals(id)) return;
        duck(false);
        next();
    }

    private void pause() {
        if (!playing) return;
        playing = false;
        gen++;
        h.removeCallbacksAndMessages(null);
        releaseMp();
        if (tts != null) tts.stop();
        if (bgm != null && bgm.isPlaying()) bgm.pause();
        if (wake.isHeld()) wake.release();
        remember();
        updateSession();
        notifyNow();
        ListenPlayerPlugin.emitState();
        // 멈춘 동안에는 알림을 밀어서 지울 수 있게
        if (Build.VERSION.SDK_INT >= 33) stopForeground(STOP_FOREGROUND_DETACH);
        else stopForeground(false);
    }

    private void resume() {
        if (pl == null || playing) return;
        if (ended) index = 0;
        ended = false;
        playing = true;
        foreground();
        begin();
    }

    private void seek(int i) {
        if (pl == null) return;
        int k = Math.max(0, Math.min(pl.items.size() - 1, i));
        boolean was = playing;
        gen++;
        h.removeCallbacksAndMessages(null);
        releaseMp();
        if (tts != null) tts.stop();
        index = k;
        ended = false;
        if (was) startWord();
        else {
            remember();
            updateSession();
            notifyNow();
            ListenPlayerPlugin.emitState();
        }
    }

    private void finish() {
        playing = false;
        ended = true;
        index = Math.max(0, total - 1);
        mark = "";
        remember();
        ListenPlayerPlugin.emitState();
        stopAll();
    }

    void stopAll() {
        playing = false;
        gen++;
        h.removeCallbacksAndMessages(null);
        releaseMp();
        if (tts != null) tts.stop();
        stopBgm();
        if (wake.isHeld()) wake.release();
        abandonFocus();
        remember();
        ListenPlayerPlugin.emitState();
        if (Build.VERSION.SDK_INT >= 33) stopForeground(STOP_FOREGROUND_REMOVE);
        else stopForeground(true);
        stopSelf();
    }

    private void releaseMp() {
        if (mp != null) {
            try {
                mp.release();
            } catch (Exception ignored) {
                // 이미 풀림
            }
            mp = null;
        }
    }

    /* ---------- 배경음악 (앱 안 곡을 서비스가 직접 튼다) ---------- */

    /** 위젯 음표 단추: 바로 켜고 끈다 (멈춰 있으면 다음에 틀 때) */
    void bgmChanged() {
        h.post(() -> {
            if (playing) syncBgm();
            else if (!WidgetData.bgmOn(this)) stopBgm();
        });
    }

    private void syncBgm() {
        boolean on = WidgetData.bgmOn(this) && pl != null && !pl.bgmTracks.isEmpty();
        bgmOn = on;
        if (!on) {
            stopBgm();
            return;
        }
        if (bgm == null) nextBgm();
        else if (bgmReady && !bgm.isPlaying()) {
            try {
                bgm.start(); // 멈췄던 곡 이어서
            } catch (Exception e) {
                nextBgm();
            }
        }
    }

    private void nextBgm() {
        stopBgm();
        if (pl == null || pl.bgmTracks.isEmpty()) return;
        String id = pl.bgmTracks.get(bgmIdx++ % pl.bgmTracks.size());
        try {
            File f = bgmFile(id);
            MediaPlayer p = new MediaPlayer();
            p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            p.setDataSource(f.getAbsolutePath());
            p.setOnCompletionListener(x -> nextBgm());
            p.setOnPreparedListener(x -> {
                bgmReady = true;
                duck(mp != null);
                if (playing && bgmOn) x.start();
            });
            bgmReady = false;
            bgm = p;
            p.prepareAsync();
        } catch (Exception e) {
            bgm = null;
        }
    }

    /** 앱 안 배경음악(public/bgm/<id>.ogg)을 캐시 파일로 꺼내 둔다 (압축된 자산도 열 수 있게) */
    private File bgmFile(String id) throws Exception {
        File dir = new File(getCacheDir(), "bgm");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        File f = new File(dir, id + ".ogg");
        if (f.exists() && f.length() > 0) return f;
        try (InputStream in = getAssets().open("public/bgm/" + id + ".ogg"); OutputStream out = new FileOutputStream(f)) {
            byte[] buf = new byte[32 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        }
        return f;
    }

    private void stopBgm() {
        bgmReady = false;
        if (bgm != null) {
            try {
                bgm.release();
            } catch (Exception ignored) {
                // 이미 풀림
            }
            bgm = null;
        }
    }

    /** 읽는 동안 배경음악을 줄인다 */
    private void duck(boolean on) {
        if (bgm == null || pl == null) return;
        float v = pl.bgmVol * (on ? 0.4f : 1f);
        try {
            bgm.setVolume(v, v);
        } catch (Exception ignored) {
            // 준비 전
        }
    }

    /* ---------- 오디오 포커스 (전화·다른 앱 소리) ---------- */

    private void requestFocus() {
        if (focus == null) {
            focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .setOnAudioFocusChangeListener(f -> {
                    if (f == AudioManager.AUDIOFOCUS_LOSS || f == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                        pausedByFocus = playing;
                        pause();
                    } else if (f == AudioManager.AUDIOFOCUS_GAIN && pausedByFocus) {
                        pausedByFocus = false;
                        resume();
                    }
                })
                .build();
        }
        am.requestAudioFocus(focus);
    }

    private void abandonFocus() {
        if (focus != null) am.abandonAudioFocusRequest(focus);
    }

    /* ---------- 들은 자리 · 위젯 ---------- */

    private void remember() {
        WidgetData.prefs(this).edit().putString("listenSession", session).putInt("listenIdx", index).putBoolean("listenEnded", ended).apply();
        if (pl == null) return;
        float sec = 0;
        int from = ended ? pl.items.size() : index;
        for (int i = from; i < pl.items.size(); i++) sec += pl.items.get(i).est;
        try {
            JSONObject p = new JSONObject();
            p.put("listenLeft", Math.max(0, pl.items.size() - from));
            p.put("listenMin", Math.max(ended ? 0 : 1, Math.round(sec / 60f)));
            WidgetData.patch(this, p.toString());
            WidgetData.refreshListen(this);
        } catch (Exception ignored) {
            // 위젯은 다음에
        }
    }

    /* ---------- 알림 · 잠금 화면 ---------- */

    private void updateSession() {
        if (pl == null || pl.items.isEmpty()) return;
        Item it = pl.items.get(Math.min(index, pl.items.size() - 1));
        ms.setMetadata(new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, it.lemma)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, it.ko)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, "듣기 모드 · " + (index + 1) + " / " + total)
            .build());
        ms.setPlaybackState(new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_STOP)
            .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f)
            .build());
    }

    private PendingIntent act(String a, int code) {
        Intent i = new Intent(this, ListenService.class).setAction(a);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification build() {
        String title = "듣기 모드";
        String text = "";
        if (pl != null && !pl.items.isEmpty()) {
            Item it = pl.items.get(Math.min(index, pl.items.size() - 1));
            title = it.lemma;
            text = it.ko;
        }
        Notification.Builder b = new Notification.Builder(this, CH)
            .setSmallIcon(R.drawable.ic_stat_kiwi)
            .setContentTitle(title)
            .setContentText(text)
            .setSubText(total > 0 ? (index + 1) + " / " + total : null)
            .setContentIntent(WidgetData.openScreen(this, "listen"))
            .setDeleteIntent(act(ACT_STOP, 305))
            .setOngoing(playing)
            .setShowWhen(false)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(new Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_media_previous), "이전", act(ACT_PREV, 301)).build())
            .addAction(new Notification.Action.Builder(Icon.createWithResource(this, playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play), playing ? "멈춤" : "재생", act(ACT_TOGGLE, 302)).build())
            .addAction(new Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_media_next), "다음", act(ACT_NEXT, 303)).build())
            .setStyle(new Notification.MediaStyle().setMediaSession(ms.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
        return b.build();
    }

    private void foreground() {
        Notification n = build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NOTIF_ID, n);
        } catch (Exception e) {
            // 백그라운드에서 다시 올리기가 막히면 알림만 바꾸고 계속 읽는다
            notifyNow();
        }
    }

    private void notifyNow() {
        getSystemService(NotificationManager.class).notify(NOTIF_ID, build());
    }

    @Override
    public void onDestroy() {
        live = null;
        playing = false;
        // 위젯 재생 단추를 ▶(앱 열어 시작)로 되돌린다
        WidgetData.refreshListen(this);
        h.removeCallbacksAndMessages(null);
        releaseMp();
        stopBgm();
        if (tts != null) tts.shutdown();
        if (wake.isHeld()) wake.release();
        abandonFocus();
        ms.release();
        try {
            unregisterReceiver(noisy);
        } catch (Exception ignored) {
            // 이미 풀림
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    /** 배경음악 곡 순서 섞기 */
    static List<String> shuffled(List<String> in) {
        List<String> out = new ArrayList<>(in);
        Collections.shuffle(out);
        return out;
    }
}
