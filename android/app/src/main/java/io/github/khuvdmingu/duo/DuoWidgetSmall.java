package io.github.khuvdmingu.duo;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/**
 * 위젯 「오늘」 (12/9 다시 짜기): 예전 「오늘」(2x1)과 「응원 · 진도」 3종(4x1 · 4x2 · 2x2)을 하나로 합쳤다.
 * 크기마다 모양이 바뀐다: 2x1 widget_today_s · 2x2 _q · 4x1 _w · 4x2 _m.
 * 모두: 친구 · 🔥 연속 · 오늘 막대. 어디를 눌러도 「지금 할 일」(학습 · 밀린 복습 · 다 했으면 지문)로 간다.
 * 4x2 만 응원 두 줄(친구 아래) · 남은 수 · 오늘의 단어 · 큰 단추 · 듣기 단추가 있고 친구를 누르면 앱 홈.
 * 고르는 화면에서 2x2 로 바로 놓을 수 있게 DuoWidgetToday2 (같은 그리기, 기본 2x2)도 둔다 (12/9 저녁)
 * 친구 크기는 레이아웃에 정해 둔 크기 그대로 (위젯을 키워도 커지지 않게, 12/9 사용자 「너무 크다」)
 */
public class DuoWidgetSmall extends AppWidgetProvider {
    static final int S = 0, Q = 1, W = 2, M = 3;
    static final int[] LAYOUT = {R.layout.widget_today_s, R.layout.widget_today_q, R.layout.widget_today_w, R.layout.widget_today_m};

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle o) {
        render(c, m, id); // 크기를 바꾸면 그 크기 모양으로
    }

    /** 폭 250dp(4칸)·높이 110dp(2칸) 기준으로 모양 고르기 */
    static int variant(float[] s) {
        boolean wide = s[0] >= 250;
        boolean tall = s[1] >= 110;
        return wide ? (tall ? M : W) : (tall ? Q : S);
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        float[] s = WidgetData.size(m, id, 340, 190);
        int var = variant(s);
        RemoteViews v = new RemoteViews(c.getPackageName(), LAYOUT[var]);
        WidgetData.bindCharacter(v, d);
        WidgetData.bindMood(v, d, WidgetData.dayMood(d));
        PendingIntent go = WidgetData.openScreen(c, WidgetData.ctaScreen(d));
        v.setOnClickPendingIntent(R.id.w_root, go);
        v.setTextViewText(R.id.w_streak, WidgetData.streakText(d, var == M));
        v.setProgressBar(R.id.w_progress, 100, WidgetData.progress(d), false);
        if (var == S || var == Q) v.setTextViewText(R.id.w_left, WidgetData.shortLeft(d));
        if (var == W || var == M) v.setTextViewText(R.id.w_cheer, WidgetData.cheerLine(d));
        if (var == M) {
            v.setTextViewText(R.id.w_left, WidgetData.leftText(d));
            v.setTextViewText(R.id.w_tword, WidgetData.todayWord(d));
            v.setTextViewText(R.id.w_cta_label, WidgetData.ctaLabel(d));
            v.setOnClickPendingIntent(R.id.w_cta, go);
            v.setOnClickPendingIntent(R.id.w_friend, WidgetData.openApp(c));
            // 듣기 단추: 앱을 열고 듣기 모드를 바로 시작 (듣기 위젯과 같은 동작)
            v.setOnClickPendingIntent(R.id.w_listen, WidgetData.openScreen(c, "listen-auto"));
        }
        // 아주 좁게 줄이면 친구를 숨겨 글 자리를 남긴다
        if ((var == S && s[0] < 150) || (var == W && s[0] < 220)) WidgetData.hideCharacter(v);
        m.updateAppWidget(id, v);
    }
}
