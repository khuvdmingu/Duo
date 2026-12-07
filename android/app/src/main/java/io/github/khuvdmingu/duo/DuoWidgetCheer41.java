package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** 응원 · 진도 (4x1): 왼쪽 걷는 캐릭터, 응원 한 줄과 「오늘 62% · 🔥 5일」. 누르면 앱이 열린다 */
public class DuoWidgetCheer41 extends AppWidgetProvider {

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
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_cheer41);
        WidgetData.bindCharacter(v, d);
        v.setTextViewText(R.id.w_cheer, WidgetData.cheerLine(d));
        v.setTextViewText(R.id.w_line, "오늘 " + WidgetData.progress(d) + "% · 🔥 " + d.optInt("streak", 0) + "일");
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_kiwi, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_clawd, WidgetData.openApp(c));
        fit(v, WidgetData.size(m, id, 340, 72));
        m.updateAppWidget(id, v);
    }

    /** 크기에 맞추기: 4x1 (약 340×72dp) 기준. 두 줄 높이로 늘리면 응원을 두 줄까지 */
    static void fit(RemoteViews v, float[] s) {
        float k = WidgetData.scale(s, 340, 72, 0.85f, 1.6f);
        WidgetData.sp(v, R.id.w_cheer, 17 * k);
        WidgetData.sp(v, R.id.w_line, 13 * k);
        WidgetData.maxLines(v, R.id.w_cheer, s[1] >= 100 ? 2 : 1);
        WidgetData.characterBox(v, 64 * k, Math.min(56 * k, s[1] - 16));
        if (s[0] < 220) WidgetData.hideCharacter(v);
    }
}
