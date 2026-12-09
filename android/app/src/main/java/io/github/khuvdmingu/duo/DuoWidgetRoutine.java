package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/**
 * 감각 위젯 「바로 가기」 4x2 (12/9 저녁): 배경이 비치는 어두운 판에 검은 동그라미 넷.
 * 학습 시작(남은 수) · 1분 퀴즈 · 듣기(들을 분) · 지문 한 편(다음 지문). 누르면 그 화면을 바로 연다
 */
public class DuoWidgetRoutine extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle o) {
        render(c, m, id);
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_art_routine);
        boolean today = WidgetData.fresh(d);
        int left = WidgetData.leftCount(d);
        String study;
        if (!WidgetData.ready(d)) study = "학습\n시작";
        else if (today && d.optBoolean("doneToday", false)) study = "오늘 몫\n끝 ✓";
        else if (today && d.optInt("overdue", 0) > 0) study = "밀린 복습\n" + d.optInt("overdue", 0) + "개";
        else if (today && left > 0) study = (d.optInt("progress", 0) > 0 ? "이어서\n" : "학습 시작\n") + left + "개";
        else study = "학습\n시작";
        v.setTextViewText(R.id.wa_r1_t, study);
        v.setTextViewText(R.id.wa_r2_t, "1분\n퀴즈");
        int min = d.optInt("listenMin", 0);
        v.setTextViewText(R.id.wa_r3_t, min > 0 ? "듣기 이어서\n" + min + "분 남음" : "듣기\n" + Math.max(1, d.optInt("listenMinutes", 10)) + "분");
        String title = d.optString("readingTitle", "");
        v.setTextViewText(R.id.wa_r4_t, title.isEmpty() ? "지문\n한 편" : "지문 한 편\n" + title);
        v.setOnClickPendingIntent(R.id.wa_r1, WidgetData.openScreen(c, "study"));
        v.setOnClickPendingIntent(R.id.wa_r2, WidgetData.openScreen(c, "quick"));
        v.setOnClickPendingIntent(R.id.wa_r3, WidgetData.openScreen(c, "listen-auto"));
        v.setOnClickPendingIntent(R.id.wa_r4, WidgetData.openScreen(c, "reading"));
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openApp(c));
        m.updateAppWidget(id, v);
    }
}
