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

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_cheer41);
        WidgetData.bindCharacter(v, d);
        v.setTextViewText(R.id.w_cheer, WidgetData.cheerLine(d));
        v.setTextViewText(R.id.w_line, "오늘 " + WidgetData.progress(d) + "% · 🔥 " + d.optInt("streak", 0) + "일");
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_kiwi, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_clawd, WidgetData.openApp(c));
        m.updateAppWidget(id, v);
    }
}
