package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** 듣기 위젯 (2x1): 누르면 앱이 열리고 듣기 모드가 바로 시작된다 (screen = "listen-auto") */
public class DuoWidgetListen extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_listen);
        int n = d.optInt("listenCount", 0);
        v.setTextViewText(R.id.w_listen_sub, n > 0 ? "최근 배운 단어 " + n + "개 읽어 줘요" : "단어·뜻·예문을 읽어 줘요");
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openScreen(c, "listen-auto"));
        v.setOnClickPendingIntent(R.id.w_listen_play, WidgetData.openScreen(c, "listen-auto"));
        m.updateAppWidget(id, v);
    }
}
