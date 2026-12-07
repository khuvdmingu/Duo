package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/**
 * 큰 위젯 「키위 대시보드」 (4x5): 연속 학습일·등급, 걷는 키위와 응원, 오늘 할 일 막대,
 * 오늘의 단어(누르면 뜻·예문 해석 → 다음 단어), 1분·학습 시작 단추 (앱을 연다)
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
        WidgetData.bindWord(c, v, d, true);
        int due = d.optInt("due", 0);
        int fresh = d.optInt("newLeft", 0);
        String rank = d.optString("rank", "");
        v.setTextViewText(R.id.w_streak, "🔥 " + d.optInt("streak", 0) + "일");
        v.setTextViewText(R.id.w_rank, rank.isEmpty() ? "어휘량 재기 전" : rank);
        v.setTextViewText(R.id.w_cheer, d.optString("cheer", "앱을 열면 오늘 할 일이 보여요"));
        v.setTextViewText(R.id.w_due, "복습 " + due);
        v.setTextViewText(R.id.w_new, "새 단어 " + fresh);
        v.setProgressBar(R.id.w_progress, 100, Math.max(0, Math.min(100, d.optInt("progress", 0))), false);
        v.setTextViewText(R.id.w_start_label, d.optBoolean("doneToday", false) ? "조금 더 하기" : "오늘 학습 시작");
        v.setOnClickPendingIntent(R.id.w_open, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_kiwi, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_clawd, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_wordbox, WidgetData.tap(c));
        v.setOnClickPendingIntent(R.id.w_quick, WidgetData.openScreen(c, "quick"));
        v.setOnClickPendingIntent(R.id.w_start, WidgetData.openScreen(c, "study"));
        fit(v, WidgetData.size(m, id, 340, 420));
        m.updateAppWidget(id, v);
    }

    /** 크기에 맞추기: 4x4 (약 340×420dp) 기준. 낮아지면 예문 → 캐릭터·응원 → 오늘 할 일 순으로 숨긴다 */
    static void fit(RemoteViews v, float[] s) {
        float k = WidgetData.scale(s, 340, 420, 0.85f, 1.3f);
        float h = s[1];
        WidgetData.sp(v, R.id.w_streak, 16 * k);
        WidgetData.sp(v, R.id.w_rank, 12 * k);
        WidgetData.sp(v, R.id.w_cheer, 17 * k);
        WidgetData.sp(v, R.id.w_due, 13 * k);
        WidgetData.sp(v, R.id.w_new, 13 * k);
        WidgetData.sp(v, R.id.w_lemma, 26 * k);
        WidgetData.sp(v, R.id.w_meaning, 15 * k);
        WidgetData.sp(v, R.id.w_example, 13 * k);
        WidgetData.sp(v, R.id.w_start_label, 14 * k);
        WidgetData.show(v, R.id.w_example, h >= 400);
        WidgetData.maxLines(v, R.id.w_example, h >= 480 ? 3 : 2);
        WidgetData.show(v, R.id.w_hero, h >= 330);
        WidgetData.show(v, R.id.w_today, h >= 260);
        WidgetData.characterBox(v, 104 * k, 84 * k);
    }
}
