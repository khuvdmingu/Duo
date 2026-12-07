package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** 응원 · 진도 (2x2): 위에 캐릭터, 오늘 진행 % 크게, 연속 학습일 작게. 누르면 앱이 열린다 */
public class DuoWidgetCheer22 extends AppWidgetProvider {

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
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_cheer22);
        WidgetData.bindCharacter(v, d);
        v.setTextViewText(R.id.w_pct, WidgetData.progress(d) + "%");
        v.setTextViewText(R.id.w_streak, "🔥 " + d.optInt("streak", 0) + "일");
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_kiwi, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_clawd, WidgetData.openApp(c));
        fit(v, WidgetData.size(m, id, 165, 185));
        m.updateAppWidget(id, v);
    }

    /** 크기에 맞추기: 2x2 (약 165×185dp) 기준. 캐릭터는 남는 칸 가운데 (그림도 서 있는 자세가 가운데 오게 잘라 둠) */
    static void fit(RemoteViews v, float[] s) {
        float k = WidgetData.scale(s, 165, 185, 0.8f, 1.6f);
        WidgetData.sp(v, R.id.w_pct, 32 * k);
        WidgetData.sp(v, R.id.w_streak, 14 * k);
        WidgetData.show(v, R.id.w_streak, s[1] >= 130);
    }
}
