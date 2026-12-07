package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** 응원 · 진도 (4x2): 왼쪽 큰 캐릭터, 오른쪽 연속 학습일 · 듣기 단추 · 응원 두 줄 · 오늘 진행 막대 · 복습/새 단어. 누르면 앱이 열린다 */
public class DuoWidgetCheer42 extends AppWidgetProvider {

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
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_cheer42);
        WidgetData.bindCharacter(v, d);
        int pct = WidgetData.progress(d);
        v.setTextViewText(R.id.w_streak, "🔥 " + d.optInt("streak", 0) + "일");
        v.setTextViewText(R.id.w_cheer, WidgetData.cheerLine(d));
        v.setProgressBar(R.id.w_progress, 100, pct, false);
        v.setTextViewText(R.id.w_pct, pct + "%");
        v.setTextViewText(R.id.w_due, "복습 " + d.optInt("due", 0));
        v.setTextViewText(R.id.w_new, "새 단어 " + d.optInt("newLeft", 0));
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_kiwi, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_clawd, WidgetData.openApp(c));
        // 듣기 단추: 앱을 열고 듣기 모드를 바로 시작 (듣기 위젯과 같은 동작)
        v.setOnClickPendingIntent(R.id.w_listen, WidgetData.openScreen(c, "listen-auto"));
        fit(v, WidgetData.size(m, id, 340, 190));
        m.updateAppWidget(id, v);
    }

    /** 크기에 맞추기: 4x2 (약 340×190dp) 기준. 낮으면 복습·새 단어 줄, 좁으면 캐릭터를 숨긴다 (응원 글은 autoSize) */
    static void fit(RemoteViews v, float[] s) {
        float k = WidgetData.scale(s, 340, 190, 0.8f, 1.35f);
        WidgetData.sp(v, R.id.w_streak, 16 * k);
        WidgetData.sp(v, R.id.w_pct, 14 * k);
        WidgetData.sp(v, R.id.w_due, 14 * k);
        WidgetData.sp(v, R.id.w_new, 14 * k);
        WidgetData.show(v, R.id.w_stats, s[1] >= 150);
        WidgetData.characterBox(v, 112 * k, Math.min(104 * k, s[1] - 32));
        if (s[0] < 250) WidgetData.hideCharacter(v);
    }
}
