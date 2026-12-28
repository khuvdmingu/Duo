package io.github.khuvdmingu.duo;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/**
 * 위젯 「한눈에」 (12/9 다시 짜기, 예전 「키위 대시보드」): 4x3 ~ 4x5, 기본 4x4.
 * 🔥 연속 + 등급 / 친구 + 응원 / 오늘 칸 / 단어 카드(누르면 뜻 → ✕ ✓) / 지금 할 일 큰 단추 / 듣기 · 지문 · 1분.
 * 겹치던 학습 단추 · 응원 자리를 한 번씩만 두었다. 낮게 줄이면 예문 → 친구 · 응원 → 오늘 칸 순으로 숨긴다
 */
public class DuoWidgetBig extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle o) {
        render(c, m, id); // 크기를 바꾸면 다시 맞춘다
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_big);
        WidgetData.bindCharacter(v, d);
        WidgetData.bindMood(v, d, WidgetData.dayMood(d));
        WidgetData.bindCard(c, v, d, WidgetData.CARD_EX);
        String rank = d.optString("rank", "");
        v.setTextViewText(R.id.w_streak, WidgetData.streakText(d, true));
        v.setTextViewText(R.id.w_rank, rank.isEmpty() ? "어휘량 재기 전" : rank);
        v.setTextViewText(R.id.w_cheer, WidgetData.cheerLine(d));
        v.setTextViewText(R.id.w_left, WidgetData.leftText(d));
        v.setProgressBar(R.id.w_progress, 100, WidgetData.progress(d), false);
        v.setTextViewText(R.id.w_cta_label, WidgetData.ctaLabel(d));
        // 단어 카드 오른쪽 위: 뜻을 보기 전엔 오늘 몇 개 알았나, 본 뒤엔 ✕ ✓
        JSONObject cw = WidgetData.currentWord(c, d);
        boolean revealed = cw != null && WidgetData.prefs(c).getBoolean("revealed", false);
        v.setTextViewText(R.id.w_tally, WidgetData.tallyShort(c));
        WidgetData.show(v, R.id.w_tally, !revealed);
        PendingIntent go = WidgetData.openScreen(c, WidgetData.ctaScreen(d));
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_hero, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_today, go);
        v.setOnClickPendingIntent(R.id.w_cta, go);
        v.setOnClickPendingIntent(R.id.w_listen, WidgetData.openScreen(c, "listen-auto"));
        v.setOnClickPendingIntent(R.id.w_reading, WidgetData.openScreen(c, "reading"));
        v.setOnClickPendingIntent(R.id.w_quick, WidgetData.openScreen(c, "quick"));
        // 높이에 맞추기 (4x4 ≈ 420dp 기준). 줄을 다 더하면 응원까지 359dp, 오늘까지 287dp 라 그보다 낮으면 뜻 한 줄이 잘렸다 (12/28).
        // 폰의 글씨를 키우면 글 줄만큼 더 필요하다
        float big = Math.max(0f, WidgetData.fontScale(c) - 1f);
        float h = WidgetData.size(m, id, 340, 420)[1];
        WidgetData.show(v, R.id.w_example, h >= 400 + 125 * big && cw != null && !cw.optString("ex", "").isEmpty());
        WidgetData.show(v, R.id.w_hero, h >= 365 + 90 * big);
        WidgetData.show(v, R.id.w_today, h >= 295 + 90 * big);
        m.updateAppWidget(id, v);
    }
}
