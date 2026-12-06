package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** 한 줄 위젯 「단어 한 줄」 (4x1): 걷는 키위 · 단어·품사·뜻(누르면 뜻 → 다음) · 연속 학습일 */
public class DuoWidgetLine extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_line);
        WidgetData.bindCharacter(v, d);
        WidgetData.bindWord(c, v, d, false);
        v.setTextViewText(R.id.w_streak, "🔥 " + d.optInt("streak", 0));
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_wordbox, WidgetData.tap(c));
        m.updateAppWidget(id, v);
    }
}
