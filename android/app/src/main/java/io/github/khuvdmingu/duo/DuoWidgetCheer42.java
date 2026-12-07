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
        m.updateAppWidget(id, v);
    }
}
