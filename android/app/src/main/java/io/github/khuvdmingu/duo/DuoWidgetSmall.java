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

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle o) {
        render(c, m, id); // 크기를 바꾸면 다시 맞춘다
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
        fit(v, WidgetData.size(m, id, 170, 72));
        m.updateAppWidget(id, v);
    }

    /** 크기에 맞추기: 2x1 (약 170×72dp) 기준. 한 줄 높이면 응원 글은 숨기고, 아주 좁으면 캐릭터도 숨긴다 */
    static void fit(RemoteViews v, float[] s) {
        float k = WidgetData.scale(s, 170, 72, 0.85f, 1.5f);
        WidgetData.sp(v, R.id.w_streak, 16 * k);
        WidgetData.sp(v, R.id.w_due, 14 * k);
        WidgetData.sp(v, R.id.w_new, 14 * k);
        WidgetData.sp(v, R.id.w_cheer, 12 * k);
        WidgetData.show(v, R.id.w_cheer, s[1] >= 90);
        WidgetData.characterBox(v, 52 * k, Math.min(44 * k, s[1] - 16));
        if (s[0] < 150) WidgetData.hideCharacter(v);
    }
}
