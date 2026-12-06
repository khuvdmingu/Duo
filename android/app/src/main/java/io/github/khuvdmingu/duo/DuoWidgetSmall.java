package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** 작은 위젯 「오늘」 (2x1): 연속 학습일, 남은 복습·새 단어, 응원 한 줄, 걷는 키위. 누르면 앱이 열린다 */
public class DuoWidgetSmall extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_small);
        WidgetData.bindCharacter(v, d);
        int due = d.optInt("due", 0);
        int fresh = d.optInt("newLeft", 0);
        v.setTextViewText(R.id.w_streak, "🔥 " + d.optInt("streak", 0) + "일");
        v.setTextViewText(R.id.w_due, String.valueOf(due));
        v.setTextViewText(R.id.w_new, String.valueOf(fresh));
        v.setTextViewText(R.id.w_cheer, due + fresh == 0 && d.has("streak") ? "오늘 몫 끝! 키위가 박수 쳐요" : d.optString("cheer", "앱을 열면 오늘 할 일이 보여요"));
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openApp(c));
        m.updateAppWidget(id, v);
    }
}
