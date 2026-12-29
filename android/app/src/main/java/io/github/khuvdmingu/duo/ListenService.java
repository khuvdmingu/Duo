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
import android.content.res.AssetFileDescriptor;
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
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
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
    static final String ACT_PAUSE = "pause";
    static final String ACT_RESUME = "resume";
    /** 위젯 「다음 곡」 (12/9): 배경음악만 다음 곡으로 */
    static final String ACT_BGM_NEXT = "bgmNext";
    /** 위젯 ▶ (12/12): 앱을 열지 않고, 앱이 미리 넘겨 둔 판(listen_ready.json)을 바로 읽는다 */
    static final String ACT_PLAY_READY = "playReady";
    static final String READY_FILE = "listen_ready.json";
    /** 멈춘 채로 이만큼 지나면 서비스를 끝낸다 (그 전까진 잠금 화면·이어폰으로 바로 이어 듣기) */
    static final long IDLE_STOP_MS = 10 * 60 * 1000L;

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
        /** 배경음악 크기 고정: 읽는 동안에도 안 줄인다 (설정 「음악 크기 고정」, 12/11) */
        boolean bgmSteady = false;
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
    /** 멈춘 뒤 끝내기 타이머 (h 를 비울 때 같이 지워지지 않게 따로) */
    private final Handler idle = new Handler(Looper.getMainLooper());
    private boolean ttsInitDone = false;
    private Locale ttsLang;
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
    private int bgmFails = 0;
    private float bgmGain = 1f;
    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(i.getAction())) {
                pausedByFocus = false; // 통화 중에 이어폰을 빼면 통화가 끝나도 스피커로 저절로 읽지 않는다
                pause();
            }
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
            ttsInitDone = true; // 실패해도 끝은 났다 (기다리지 않고 파일·인터넷 음성만으로 읽는다)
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
                pausedByFocus = false; // 직접 멈춘 거면 통화가 끝나도 저절로 다시 읽지 않는다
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
            Playlist p = pending;
            pending = null;
            startList(p);
            return START_NOT_STICKY;
        }
        // 위젯 ▶ (12/12): 읽던 판이 살아 있으면 이어 읽고, 없으면 앱이 미리 만들어 둔 판을 연다
        if (ACT_PLAY_READY.equals(a)) {
            if (pl != null) {
                pausedByFocus = false;
                resume();
                return START_NOT_STICKY;
            }
            Playlist r = loadReady(this);
            if (r != null) {
                startList(r);
                return START_NOT_STICKY;
            }
            // 그새 판이 사라졌으면(다른 날이 됨 등) 빈 알림으로 남지 않게 끝낸다. 다음 위젯 ▶ 는 앱을 연다
            WidgetData.refreshListen(this);
        }
        // 읽을 판이 없으면(앱이 정리된 뒤 위젯·남은 알림 단추로 깨어남 등) 빈 알림으로 남지 말고 끝낸다
        if (pl == null || ACT_STOP.equals(a)) {
            stopAll();
            return START_NOT_STICKY;
        }
        if (ACT_TOGGLE.equals(a) || ACT_PAUSE.equals(a) || ACT_RESUME.equals(a)) {
            boolean toPlay = ACT_TOGGLE.equals(a) ? !playing : ACT_RESUME.equals(a);
            pausedByFocus = false; // 직접 누른 거면 통화가 끝나도 저절로 바꾸지 않는다
            if (toPlay) resume();
            else pause();
        }
        else if (ACT_NEXT.equals(a)) seek(index + 1);
        else if (ACT_PREV.equals(a)) seek(index - 1);
        else if (ACT_SEEK.equals(a)) seek(intent.getIntExtra("index", index));
        else if (ACT_BGM_NEXT.equals(a)) {
            if (bgmOn) nextBgm();
            if (!playing) armIdleStop();
        }
        else if (!playing) armIdleStop(); // 알 수 없는 깨움: 멈춰 있던 거면 타이머만 다시
        return START_NOT_STICKY;
    }

    /** 새 판 읽기 시작 (앱의 start · 위젯 ▶ 둘 다) */
    private void startList(Playlist p) {
        // 읽던 판이 있으면 소리부터 끊는다 (새 판과 겹치지 않게)
        gen++;
        h.removeCallbacksAndMessages(null);
        idle.removeCallbacksAndMessages(null);
        releaseMp();
        if (tts != null) tts.stop();
        bgmFails = 0;
        pl = p;
        session = pl.session;
        total = pl.items.size();
        ended = false;
        index = Math.max(0, Math.min(total - 1, pl.index));
        playing = true;
        begin();
    }

    /* ---------- 재생 ---------- */

    private void begin() {
        if (pl == null || pl.items.isEmpty()) {
            stopAll();
            return;
        }
        idle.removeCallbacksAndMessages(null);
        if (!requestFocus()) {
            // 통화 중 등 소리를 못 받으면 멈춘 채로 둔다 (잠금 화면 ▶ 로 다시)
            pause();
            return;
        }
        wake.acquire(60 * 60 * 1000L);
        if (ttsInitDone) startWord();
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
        wake.acquire(60 * 60 * 1000L); // 한 시간 넘게 들어도 화면이 꺼진 채 계속 (단어마다 늘린다)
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
        if (s.path != null && (s.path.startsWith(ASSET) || new File(s.path).exists())) playMedia(s.path, s, g);
        else if (s.url != null && !s.url.isEmpty()) playMedia(s.url, s, g);
        else speak(s, g);
    }

    private void next() {
        stepIdx++;
        runStep();
    }

    /** 앱에 든 파일(assets)을 가리키는 앞글자: 품사마다 소리가 다른 단어 (src/speech/voiceFix.ts) */
    private static final String ASSET = "asset:";

    private void playMedia(String src, Step s, int g) {
        releaseMp();
        MediaPlayer p = new MediaPlayer();
        mp = p;
        try {
            p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            if (src.startsWith(ASSET)) {
                try (AssetFileDescriptor f = getAssets().openFd(src.substring(ASSET.length()))) {
                    p.setDataSource(f.getFileDescriptor(), f.getStartOffset(), f.getLength());
                }
            } else p.setDataSource(src);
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
        // 폰 음성이 없거나 읽을 글이 비었으면 다음 차례로 (같은 줄에서 바로 부르지 않고 한 박자 뒤에)
        if (!ttsReady || s.text == null || s.text.isEmpty()) {
            skipStep(g);
            return;
        }
        boolean ko = "ko".equals(s.lang);
        Locale want = ko ? Locale.KOREAN : Locale.US;
        if (!want.equals(ttsLang)) {
            tts.setLanguage(want); // 오래 걸리는 호출이라 언어가 바뀔 때만
            ttsLang = want;
        }
        // 앱의 폰 음성 눈금과 같게: 영어 0.9 × 빠르기, 한국어 1 × 빠르기
        tts.setSpeechRate(ko ? Math.max(0.6f, Math.min(1.6f, speed)) : 0.9f * speed * s.rel);
        Bundle b = new Bundle();
        b.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC);
        // 읽기 요청이 거절되면 끝 알림이 오지 않으니 직접 넘긴다 (멈춰 서지 않게)
        if (tts.speak(s.text, TextToSpeech.QUEUE_FLUSH, b, g + ":" + index + ":" + stepIdx) == TextToSpeech.ERROR) skipStep(g);
    }

    private void skipStep(int g) {
        h.post(() -> {
            if (g == gen && playing) {
                duck(false);
                next();
            }
        });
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
        // 멈춰도 포그라운드는 유지한다: 내려놓으면 1분쯤 뒤 시스템이 서비스를 끝내 잠금 화면 ▶ 가 안 되고,
        // 통화 뒤 다시 읽을 때 백그라운드라 포그라운드로 못 올라온다 (안드로이드 17 은 소리도 막힘).
        // 대신 오래 멈춰 있으면 스스로 끝낸다.
        armIdleStop();
    }

    private void armIdleStop() {
        idle.removeCallbacksAndMessages(null);
        idle.postDelayed(() -> {
            if (!playing) stopAll();
        }, IDLE_STOP_MS);
    }

    private void resume() {
        if (pl == null || playing) return;
        if (ended) index = 0;
        ended = false;
        playing = true;
        idle.removeCallbacksAndMessages(null);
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
        idle.removeCallbacksAndMessages(null);
        releaseMp();
        if (tts != null) tts.stop();
        stopBgm();
        if (wake.isHeld()) wake.release();
        abandonFocus();
        remember();
        ListenPlayerPlugin.emitState();
        if (Build.VERSION.SDK_INT >= 33) stopForeground(STOP_FOREGROUND_REMOVE);
        else stopForeground(true);
        cancelNotif(); // 예전 판에서 떼어 둔 알림도 같이 지운다
        stopSelf();
    }

    private void cancelNotif() {
        try {
            getSystemService(NotificationManager.class).cancel(NOTIF_ID);
        } catch (Exception ignored) {
            // 없으면 그만
        }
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
        // 내 음악(폰에서 넣은 곡)은 「/파일/경로|크기 맞춤」, 기본 곡은 번호
        final boolean own = id.startsWith("/");
        float g = 1f;
        String path = id;
        if (own && id.lastIndexOf('|') > 0) {
            path = id.substring(0, id.lastIndexOf('|'));
            try {
                g = Math.max(0.1f, Math.min(1f, Float.parseFloat(id.substring(id.lastIndexOf('|') + 1))));
            } catch (Exception ignored) {
                // 크기 맞춤 없이
            }
        }
        bgmGain = g;
        try {
            final File f = own ? new File(path) : bgmFile(id);
            if (!f.exists()) throw new Exception("no file");
            MediaPlayer p = new MediaPlayer();
            p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            p.setDataSource(f.getAbsolutePath());
            p.setOnCompletionListener(x -> {
                if (bgm == x) nextBgm();
            });
            // 못 여는 곡은 건너뛴다 (기본 곡은 깨진 캐시를 지움). 모든 곡이 안 되면 이번 판은 음악 없이 (무한 반복 막기)
            p.setOnErrorListener((x, w, e) -> {
                if (bgm == x) {
                    stopBgm();
                    //noinspection ResultOfMethodCallIgnored
                    if (!own) f.delete();
                    if (++bgmFails < pl.bgmTracks.size()) nextBgm();
                }
                return true;
            });
            p.setOnPreparedListener(x -> {
                bgmReady = true;
                bgmFails = 0;
                duck(mp != null);
                if (playing && bgmOn) x.start();
            });
            bgmReady = false;
            bgm = p;
            p.prepareAsync();
        } catch (Exception e) {
            bgm = null;
            if (++bgmFails < pl.bgmTracks.size()) h.post(this::nextBgm);
        }
    }

    /** 앱 안 배경음악(public/bgm/<id>.ogg)을 캐시 파일로 꺼내 둔다 (압축된 자산도 열 수 있게) */
    private File bgmFile(String id) throws Exception {
        File dir = new File(getCacheDir(), "bgm");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        File f = new File(dir, id + ".ogg");
        if (f.exists() && f.length() > 0) return f;
        // 다 쓴 뒤에 이름을 바꾼다 (중간에 끊겨 반쯤 쓴 파일을 계속 쓰지 않게)
        File tmp = new File(dir, id + ".ogg.part");
        try (InputStream in = getAssets().open("public/bgm/" + id + ".ogg"); OutputStream out = new FileOutputStream(tmp)) {
            byte[] buf = new byte[32 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        }
        if (!tmp.renameTo(f)) throw new Exception("bgm cache");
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

    /** 읽는 동안 배경음악을 줄인다 (크기 고정이면 그대로) */
    private void duck(boolean on) {
        if (bgm == null || pl == null) return;
        float v = pl.bgmVol * bgmGain * (on && !pl.bgmSteady ? 0.4f : 1f);
        try {
            bgm.setVolume(v, v);
        } catch (Exception ignored) {
            // 준비 전
        }
    }

    /* ---------- 오디오 포커스 (전화·다른 앱 소리) ---------- */

    /** @return 소리를 받았나 (통화 중이면 거절될 수 있다) */
    private boolean requestFocus() {
        if (focus == null) {
            focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .setOnAudioFocusChangeListener(f -> {
                    if (f == AudioManager.AUDIOFOCUS_LOSS) {
                        // 다른 앱이 소리를 가져감: 멈추고 저절로 다시 읽지 않는다
                        pausedByFocus = false;
                        pause();
                    } else if (f == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT || f == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
                        // 전화·길 안내 등 잠깐: 말소리라 줄여 읽지 않고 멈췄다가, 끝나면 이어 읽는다
                        if (playing) pausedByFocus = true;
                        pause();
                    } else if (f == AudioManager.AUDIOFOCUS_GAIN && pausedByFocus) {
                        pausedByFocus = false;
                        resume();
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

    private void remember() {
        // 읽는 판이 없이 깨어났다 끝날 때(앱이 정리된 뒤 위젯 단추) 빈 값으로 듣던 자리를 지우지 않는다 (12/28). 위젯의 단추만 ▶ 로 돌린다
        if (pl == null) {
            WidgetData.refreshListen(this);
            return;
        }
        WidgetData.prefs(this).edit().putString("listenSession", session).putInt("listenIdx", index).putBoolean("listenEnded", ended).apply();
        float sec = 0;
        float all = 0;
        int from = ended ? pl.items.size() : index;
        for (int i = 0; i < pl.items.size(); i++) {
            all += pl.items.get(i).est;
            if (i >= from) sec += pl.items.get(i).est;
        }
        try {
            JSONObject p = new JSONObject();
            p.put("listenLeft", Math.max(0, pl.items.size() - from));
            p.put("listenMin", Math.max(ended ? 0 : 1, Math.round(sec / 60f)));
            // 12/9 듣기 위젯: 남은 시간 / 총 시간, 지금 읽는 단어와 뜻
            p.put("listenTotalMin", Math.max(1, Math.round(all / 60f)));
            Item cur = !ended && index >= 0 && index < pl.items.size() ? pl.items.get(index) : null;
            p.put("listenWord", cur == null ? "" : cur.lemma);
            p.put("listenKo", cur == null || cur.ko == null ? "" : cur.ko.split("[;,]")[0].trim());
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
            .putString(MediaMetadata.METADATA_KEY_ALBUM, "듣기 모드, " + (index + 1) + " / " + total)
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
            .setSmallIcon(R.drawable.ic_stat_clawd)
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
        // 시스템이 끝낸 경우에도 앱 화면이 멈춤으로 맞추게
        ListenPlayerPlugin.emitState();
        h.removeCallbacksAndMessages(null);
        idle.removeCallbacksAndMessages(null);
        cancelNotif();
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

    /* ---------- 앱이 넘긴 판 읽기 · 남겨 두기 (12/12 위젯 ▶ 를 앱 없이) ---------- */

    /** 앱이 넘긴 한 판 {session, index, items[{id, lemma, ko, est, steps[]}], bgm{volume, steady, tracks[]}} */
    static Playlist parse(JSONObject o) throws JSONException {
        Playlist pl = new Playlist();
        pl.session = o.optString("session", "");
        pl.index = o.optInt("index", 0);
        JSONObject bgm = o.optJSONObject("bgm");
        if (bgm != null) {
            pl.bgmVol = (float) bgm.optDouble("volume", 0.3);
            pl.bgmSteady = bgm.optBoolean("steady", false);
            JSONArray tracks = bgm.optJSONArray("tracks");
            if (tracks != null) {
                List<String> ts = new ArrayList<>();
                for (int i = 0; i < tracks.length(); i++) ts.add(tracks.getString(i));
                pl.bgmTracks = shuffled(ts);
            }
        }
        JSONArray items = o.optJSONArray("items");
        if (items == null) return pl;
        for (int i = 0; i < items.length(); i++) {
            JSONObject io = items.getJSONObject(i);
            Item it = new Item();
            it.id = io.optString("id");
            it.lemma = io.optString("lemma");
            it.ko = io.optString("ko");
            it.est = (float) io.optDouble("est", 8);
            JSONArray steps = io.optJSONArray("steps");
            if (steps != null)
                for (int k = 0; k < steps.length(); k++) {
                    JSONObject so = steps.getJSONObject(k);
                    Step s = new Step();
                    s.t = so.optString("t", "say");
                    s.lang = so.optString("lang", "en");
                    s.text = so.optString("text", "");
                    s.rel = (float) so.optDouble("rel", 1);
                    s.path = so.has("path") ? so.optString("path") : null;
                    s.url = so.has("url") ? so.optString("url") : null;
                    s.mark = so.optString("mark", "");
                    s.ms = so.optLong("ms", 0);
                    it.steps.add(s);
                }
            pl.items.add(it);
        }
        return pl;
    }

    /** 판 이름 앞 10글자가 그 판의 날짜 (listenPlan.ts sessionOf: 「2026-12-12:recent:103:…」) */
    private static String dayOf(String session) {
        return session != null && session.length() >= 10 ? session.substring(0, 10) : "";
    }

    /** 앱이 넘긴 판을 파일로 남긴다: 읽기 시작한 판(start)과 미리 만든 다음 판(prepare) */
    static synchronized void saveReady(Context c, JSONObject o, int count) {
        // 다 쓴 뒤에 바꿔 넣는다 (12/28 Duet A6: 쓰는 도중에 위젯 ▶ 를 누르거나 앱이 꺼지면 잘린 판이 남아 조용히 꺼졌다)
        File tmp = new File(c.getFilesDir(), READY_FILE + ".tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            out.write(o.toString().getBytes(StandardCharsets.UTF_8));
            out.getFD().sync();
        } catch (Exception e) {
            return;
        }
        if (!tmp.renameTo(new File(c.getFilesDir(), READY_FILE))) return;
        String s = o.optString("session", "");
        WidgetData.prefs(c).edit().putString("readySession", s).putString("readyDay", dayOf(s)).putInt("readyCount", count).apply();
    }

    /** 위젯 ▶ 로 앱 없이 바로 읽을 판이 있나: 남겨 둔 판이 있고 아직 끝까지 안 들었으면 */
    static boolean readyPlayable(Context c) {
        android.content.SharedPreferences p = WidgetData.prefs(c);
        String rs = p.getString("readySession", "");
        // 12/19 WB1: 날짜는 따지지 않는다. 예전엔 오늘 판만 읽어서, 자정이 지나면 위젯이 다시 그려지기 전(최대 30분)
        // 첫 ▶ 가 서비스만 깨웠다가 조용히 꺼졌다. 어제 다 못 들은 판도 이어 듣고, 다 들은 판만 막는다
        // (앱을 열면 홈이 오늘 판을 새로 만들어 넘긴다 — listenPlan.ts prepareForWidget)
        if (rs.isEmpty()) return false;
        if (!new File(c.getFilesDir(), READY_FILE).exists()) return false;
        if (!rs.equals(p.getString("listenSession", ""))) return true;
        return !p.getBoolean("listenEnded", false) && p.getInt("listenIdx", 0) < p.getInt("readyCount", 0);
    }

    /** 남겨 둔 판 (듣다 멈춘 판이면 멈춘 자리부터) */
    private static synchronized Playlist loadReady(Context c) {
        if (!readyPlayable(c)) return null;
        try {
            byte[] b = Files.readAllBytes(new File(c.getFilesDir(), READY_FILE).toPath());
            Playlist r = parse(new JSONObject(new String(b, StandardCharsets.UTF_8)));
            android.content.SharedPreferences p = WidgetData.prefs(c);
            if (r.session.equals(p.getString("listenSession", ""))) r.index = p.getInt("listenIdx", r.index);
            return r.items.isEmpty() ? null : r;
        } catch (Exception e) {
            return null;
        }
    }
}
