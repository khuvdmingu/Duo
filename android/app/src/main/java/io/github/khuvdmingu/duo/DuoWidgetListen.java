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
 * 듣기 위젯 (4x1, 12/7): 헤드폰 쓴 친구 · 남은 단어와 시간 · 빠르기 −/+ · 배경음악 · 재생.
 * 누르면 앱이 열리면서 듣기 모드가 바로 이어진다 (screen = "listen-auto").
 * 빠르기·배경음악은 위젯에서 바로 바꾸고(SharedPreferences), 앱이 열릴 때와 단어마다 읽어 맞춘다.
 * 좁게 줄이면 캐릭터 → −/+ (가운데 빠르기 글자를 누르면 차례로 바뀜) → 배경음악 → 빠르기 순으로 숨긴다.
 */
public class DuoWidgetListen extends AppWidgetProvider {
    static final String ACTION_SPEED = "io.github.khuvdmingu.duo.WIDGET_LISTEN_SPEED";
    static final String ACTION_BGM = "io.github.khuvdmingu.duo.WIDGET_LISTEN_BGM";
    static final String EXTRA_STEP = "step";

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
            float[] S = WidgetData.SPEEDS;
            int i = 0;
            for (int k = 0; k < S.length; k++) if (Math.abs(S[k] - cur) < Math.abs(S[i] - cur)) i = k;
            // step 0 = 차례로 (끝에서 처음으로)
            int n = step == 0 ? (i + 1) % S.length : Math.max(0, Math.min(S.length - 1, i + step));
            p.edit().putFloat("listenSpeed", S[n]).putLong("listenSpeedAt", System.currentTimeMillis()).apply();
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

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_listen);
        float[] s = WidgetData.size(m, id, 340, 72);
        float w = s[0];

        // 친구: Clawd·버섯이는 헤드폰 장면, 키위는 아직 걷기 장면. 「둘 다」면 날마다 번갈아
        String ch = d.optString("character", "kiwi");
        String who = "both".equals(ch) ? ((System.currentTimeMillis() / 86400000L) % 2 == 1 ? "clawd" : "kiwi") : ch;
        // 12/8: 소라게·책벌레·선인장·화분이는 듣기 장면이 생기기 전까지 Clawd 로
        if (!"kiwi".equals(who) && !"clawd".equals(who) && !"mushroom".equals(who)) who = "clawd";
        boolean chars = w >= 320;
        v.setViewVisibility(R.id.w_kiwi, chars && "kiwi".equals(who) ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_clawd, chars && "clawd".equals(who) ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_mushroom, chars && "mushroom".equals(who) ? View.VISIBLE : View.GONE);

        // 글: 듣던 판이 있으면 남은 단어 · 시간, 없으면 한 판 길이 · 단어 수
        int left = d.optInt("listenLeft", 0);
        String src = d.optString("listenSrc", "최근 배운 단어");
        if (left > 0) {
            v.setTextViewText(R.id.w_listen_title, left + "개 남음");
            v.setTextViewText(R.id.w_listen_sub, "약 " + Math.max(1, d.optInt("listenMin", 1)) + "분 · " + src);
        } else {
            int planned = d.optInt("listenPlanned", d.optInt("listenCount", 0));
            v.setTextViewText(R.id.w_listen_title, d.optInt("listenMinutes", 15) + "분 듣기");
            v.setTextViewText(R.id.w_listen_sub, planned > 0 ? planned + "단어 · " + src : "단어·뜻·예문을 읽어 줘요");
        }

        // 12/9: 듣던 판을 얼마나 들었는지 얇은 막대 (듣던 판이 없으면 숨김)
        int planTotal = d.optInt("listenPlanned", 0);
        boolean prog = left > 0 && planTotal > 0;
        WidgetData.show(v, R.id.w_listen_prog, prog);
        if (prog) v.setProgressBar(R.id.w_listen_prog, 100, Math.max(0, Math.min(100, Math.round((planTotal - left) * 100f / planTotal))), false);
        v.setTextViewText(R.id.w_speed, WidgetData.speedLabel(WidgetData.listenSpeed(c)));
        boolean bgm = WidgetData.bgmOn(c);
        WidgetData.show(v, R.id.w_bgm_on, bgm);
        WidgetData.show(v, R.id.w_bgm_off, !bgm);

        // 재생 단추 (12/8): 듣는 중이면 ⏸ 로 바로 멈추고, 멈춘 뒤엔 ▶ 로 그 자리부터 다시. 아직 시작 전이면 앱을 열어 시작
        boolean alive = ListenService.live != null;
        boolean playing = alive && ListenService.playing;
        v.setImageViewResource(R.id.w_listen_play_icon, playing ? R.drawable.ic_w_pause : R.drawable.ic_w_play);
        PendingIntent open = WidgetData.openScreen(c, alive ? "listen" : "listen-auto");
        v.setOnClickPendingIntent(R.id.w_root, open);
        if (alive) {
            Intent t = new Intent(c, ListenService.class).setAction(ListenService.ACT_TOGGLE);
            v.setOnClickPendingIntent(R.id.w_listen_play, PendingIntent.getForegroundService(c, 205, t, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        } else v.setOnClickPendingIntent(R.id.w_listen_play, open);
        v.setOnClickPendingIntent(R.id.w_speed_down, action(c, ACTION_SPEED, -1, 201));
        v.setOnClickPendingIntent(R.id.w_speed_up, action(c, ACTION_SPEED, 1, 202));
        v.setOnClickPendingIntent(R.id.w_speed, action(c, ACTION_SPEED, 0, 203));
        v.setOnClickPendingIntent(R.id.w_bgm, action(c, ACTION_BGM, 0, 204));

        // 크기에 맞추기: 4x1 (약 340×72dp) 기준
        float k = WidgetData.scale(s, 340, 72, 0.85f, 1.5f);
        WidgetData.show(v, R.id.w_speed_box, w >= 220);
        WidgetData.show(v, R.id.w_speed_down, w >= 280);
        WidgetData.show(v, R.id.w_speed_up, w >= 280);
        WidgetData.show(v, R.id.w_bgm, w >= 250);
        WidgetData.sp(v, R.id.w_listen_title, 16 * k);
        WidgetData.sp(v, R.id.w_listen_sub, 12 * k);
        WidgetData.sp(v, R.id.w_speed, 13 * k);
        WidgetData.box(v, R.id.w_kiwi, 52 * k, 48 * k);
        WidgetData.box(v, R.id.w_clawd, 52 * k, 48 * k);
        WidgetData.box(v, R.id.w_mushroom, 52 * k, 48 * k);
        m.updateAppWidget(id, v);
    }
}
