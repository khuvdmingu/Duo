package io.github.khuvdmingu.duo;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

/**
 * 듣기 위젯 (12/9 다시 짜기). 크기마다 모양이 바뀐다:
 *   2x1 widget_listen_s · 2x2 widget_listen_q · 4x1 widget_listen · 4x2 widget_listen_m (왼쪽 한 칸 친구).
 * - 지금 읽는 단어와 뜻을 보여 준다 (소리와 글자를 같이). 막대 대신 「남은 시간 / 총 시간」 (사용자 12/9).
 * - 음악 앱처럼 ⏮ ⏯ ⏭. 단추는 앱을 열지 않고 서비스에 바로 (멈춤·계속·이전·다음 단어).
 *   12/12: 시작 전이어도 ▶ 는 앱을 안 연다 — 앱이 미리 넘겨 둔 판(ListenService.READY_FILE)을 서비스가 바로 읽는다.
 *   미리 만든 판이 없을 때만 앱을 열어 바로 시작한다 (screen = "listen-auto").
 * - 빠르기 · 배경음악은 2x2 · 4x2 (빠르기 글자를 누르면 차례로), 「다음 곡」은 4x2.
 * - 12/12 사용자 「버튼이 작고 불편」: 단추를 크게(▶ 56~64dp, ⏮ ⏭ 48dp 이상), 단추 밖 빈 곳(바탕)을 누르면 앱이 열린다.
 * 빠르기·배경음악은 위젯에서 바로 바꾸고(SharedPreferences), 앱이 열릴 때와 단어마다 읽어 맞춘다.
 */
public class DuoWidgetListen extends AppWidgetProvider {
    static final String ACTION_SPEED = "io.github.khuvdmingu.duo.WIDGET_LISTEN_SPEED";
    static final String ACTION_BGM = "io.github.khuvdmingu.duo.WIDGET_LISTEN_BGM";
    static final String EXTRA_STEP = "step";
    static final int S = 0, Q = 1, W = 2, M = 3;
    static final int[] LAYOUT = {R.layout.widget_listen_s, R.layout.widget_listen_q, R.layout.widget_listen, R.layout.widget_listen_m};

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) {
        render(c, m, id);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        String a = intent.getAction();
        SharedPreferences p = WidgetData.prefs(c);
        if (ACTION_SPEED.equals(a)) {
            int step = intent.getIntExtra(EXTRA_STEP, 1);
            float cur = WidgetData.listenSpeed(c);
            float[] S_ = WidgetData.SPEEDS;
            int i = 0;
            for (int k = 0; k < S_.length; k++) if (Math.abs(S_[k] - cur) < Math.abs(S_[i] - cur)) i = k;
            // step 0 = 차례로 (끝에서 처음으로)
            int n = step == 0 ? (i + 1) % S_.length : Math.max(0, Math.min(S_.length - 1, i + step));
            p.edit().putFloat("listenSpeed", S_[n]).putLong("listenSpeedAt", System.currentTimeMillis()).apply();
            WidgetData.refreshListen(c);
        } else if (ACTION_BGM.equals(a)) {
            p.edit().putBoolean("bgmOn", !WidgetData.bgmOn(c)).putLong("bgmAt", System.currentTimeMillis()).apply();
            // 듣는 중이면 다음 단어까지 기다리지 않고 바로 켜고 끈다 (12/8)
            ListenService s = ListenService.live;
            if (s != null) s.bgmChanged();
            WidgetData.refreshListen(c);
        }
    }

    static PendingIntent action(Context c, String act, int step, int code) {
        Intent i = new Intent(c, DuoWidgetListen.class).setAction(act).putExtra(EXTRA_STEP, step);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** 듣기 서비스에 바로 (멈춤·이전·다음·다음 곡) */
    static PendingIntent service(Context c, String act, int code) {
        Intent t = new Intent(c, ListenService.class).setAction(act);
        return PendingIntent.getForegroundService(c, code, t, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** 폭 250dp(4칸)·높이 110dp(2칸) 기준 */
    static int variant(float[] s) {
        boolean wide = s[0] >= 250;
        boolean tall = s[1] >= 110;
        return wide ? (tall ? M : W) : (tall ? Q : S);
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        float[] s = WidgetData.size(m, id, 340, 72);
        int var = variant(s);
        RemoteViews v = new RemoteViews(c.getPackageName(), LAYOUT[var]);
        boolean alive = ListenService.live != null;
        boolean playing = alive && ListenService.playing;

        // 친구: Clawd·버섯이는 헤드폰 장면, 키위는 걷기 장면. 「둘 다」면 날마다 번갈아 (2x1 은 친구 없음)
        if (var != S) {
            String ch = d.optString("character", "kiwi");
            String who = "both".equals(ch) ? ((System.currentTimeMillis() / 86400000L) % 2 == 1 ? "clawd" : "kiwi") : ch;
            // 소라게·책벌레·선인장·화분이는 듣기 장면이 생기기 전까지 Clawd 로
            if (!"kiwi".equals(who) && !"clawd".equals(who) && !"mushroom".equals(who)) who = "clawd";
            // 4x1 은 단추가 커져서(12/12) 넓을 때만 친구를 둔다 (글 칸이 너무 좁아지지 않게)
            boolean chars = var != W || s[0] >= 340;
            v.setViewVisibility(R.id.w_kiwi, chars && "kiwi".equals(who) ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.w_clawd, chars && "clawd".equals(who) ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.w_mushroom, chars && "mushroom".equals(who) ? View.VISIBLE : View.GONE);
        }

        // 글: 듣는 중이면 지금 단어 · 뜻, 듣다 멈춘 판이 남았으면 「이어 듣기」, 아니면 한 판 길이
        int left = d.optInt("listenLeft", 0);
        int min = d.optInt("listenMin", 0);
        int totalMin = d.optInt("listenTotalMin", 0);
        int planMin = d.optInt("listenMinutes", 15);
        int plannedN = d.optInt("listenPlanned", 0);
        String word = d.optString("listenWord", "");
        String ko = d.optString("listenKo", "");
        String src = d.optString("listenSrc", "최근 배운 단어");
        // 12/12: 앱이 판을 미리 만들어 둬도(남은 단어 = 판 전체) 아직 안 들었으면 「이어 듣기」가 아니라 새 판
        boolean resumable = left > 0 && (plannedN <= 0 || left < plannedN);
        String title, sub, time;
        if (alive && !word.isEmpty()) {
            title = word;
            sub = ko;
            time = "남은 " + Math.max(1, min) + "분 / " + Math.max(1, totalMin > 0 ? totalMin : planMin) + "분";
        } else if (resumable) {
            title = "이어 듣기";
            sub = left + "개 남음 · " + src;
            time = "남은 " + Math.max(1, min) + "분 / " + Math.max(1, totalMin > 0 ? totalMin : planMin) + "분";
        } else {
            int planned = d.optInt("listenPlanned", d.optInt("listenCount", 0));
            title = planMin + "분 듣기";
            sub = planned > 0 ? planned + "단어 · " + src : "단어 · 뜻 · 예문을 읽어 줘요";
            time = "총 " + planMin + "분";
        }
        v.setTextViewText(R.id.w_listen_title, title);
        if (var != S) v.setTextViewText(R.id.w_listen_sub, sub);
        v.setTextViewText(R.id.w_time, time);

        // 단추 (12/12 사용자 「버튼이 작고 불편, 재생은 앱 안 들어가고」):
        // ▶ 는 앱을 열지 않는다 — 읽는 중이면 멈춤·계속, 아니면 앱이 미리 넘겨 둔 판을 서비스가 바로 읽는다.
        // 미리 만든 판이 없을 때만(오늘 앱을 한 번도 안 염 등) 예전처럼 앱을 열어 바로 시작.
        // 단추 밖 빈 곳(위젯 바탕)을 누르면 앱이 열린다.
        boolean ready = !alive && ListenService.readyPlayable(c);
        PendingIntent open = WidgetData.openScreen(c, alive ? "listen" : "listen-auto");
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openScreen(c, "listen"));
        v.setImageViewResource(R.id.w_listen_play_icon, playing ? R.drawable.ic_w_pause : R.drawable.ic_w_play);
        v.setOnClickPendingIntent(R.id.w_listen_play, alive ? service(c, ListenService.ACT_TOGGLE, 205) : ready ? service(c, ListenService.ACT_PLAY_READY, 209) : open);
        if (var != S) {
            String label = alive ? (playing ? "멈춤" : "계속 듣기") : resumable ? "이어 듣기" : "듣기 시작";
            v.setTextViewText(R.id.w_listen_play_label, label);
            // 4x1 · 2x2 는 ⏮ ⏭ 가 있을 땐 ▶ 칸이 좁아 그림만 (시작 전엔 ⏮ ⏭ 가 없어 「듣기 시작」 글까지)
            WidgetData.show(v, R.id.w_listen_play_label, var == M || !alive);
            WidgetData.show(v, R.id.w_prev, alive);
            WidgetData.show(v, R.id.w_next, alive);
            if (alive) {
                v.setOnClickPendingIntent(R.id.w_prev, service(c, ListenService.ACT_PREV, 206));
                v.setOnClickPendingIntent(R.id.w_next, service(c, ListenService.ACT_NEXT, 207));
            }
        }
        if (var == Q || var == M) {
            v.setTextViewText(R.id.w_speed, WidgetData.speedLabel(WidgetData.listenSpeed(c)));
            v.setOnClickPendingIntent(R.id.w_speed, action(c, ACTION_SPEED, 0, 203));
            boolean bgm = WidgetData.bgmOn(c);
            WidgetData.show(v, R.id.w_bgm_on, bgm);
            WidgetData.show(v, R.id.w_bgm_off, !bgm);
            v.setOnClickPendingIntent(R.id.w_bgm, action(c, ACTION_BGM, 0, 204));
        }
        if (var == M) {
            // 남은 시간 막대: 듣는 중이거나 듣다 멈춘 판이 있을 때만
            boolean going = (alive && !word.isEmpty()) || resumable;
            int total = Math.max(1, totalMin > 0 ? totalMin : planMin);
            WidgetData.show(v, R.id.w_lprog, going);
            if (going) v.setProgressBar(R.id.w_lprog, 100, Math.max(3, Math.min(100, Math.round(100f * (total - Math.max(0, min)) / total))), false);
            // 다음 곡: 듣는 중이고 배경음악이 켜져 있을 때만. 폭이 좁으면(340dp 아래) 윗줄이 넘치지 않게 숨긴다
            boolean song = alive && WidgetData.bgmOn(c) && s[0] >= 340;
            WidgetData.show(v, R.id.w_song, song);
            if (song) v.setOnClickPendingIntent(R.id.w_song, service(c, ListenService.ACT_BGM_NEXT, 208));
        }
        m.updateAppWidget(id, v);
    }
}
