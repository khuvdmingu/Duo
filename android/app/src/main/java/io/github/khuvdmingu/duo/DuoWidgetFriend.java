package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import java.util.Calendar;
import org.json.JSONObject;

/**
 * 위젯 「친구」 1x1 (12/9 저녁): 고른 친구 + 🔥 연속.
 * 오늘 공부를 시작했거나 아직 낮이면 신난 장면(widget_friend), 저녁 6시가 지나도록 공부 전이면
 * 어두운 바탕에 조는 친구 + 「배고파요」(widget_friend_nap). 30분마다 다시 그려서 저녁이 되면 바뀐다.
 * 누르면 지금 할 일(학습 · 밀린 복습 · 다 했으면 지문)로
 */
public class DuoWidgetFriend extends AppWidgetProvider {
    static final int HUNGRY_FROM = 18;

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle o) {
        render(c, m, id);
    }

    /** 저녁(18시~새벽 4시)인데 오늘 공부 전 */
    static boolean hungry(JSONObject d) {
        if (!WidgetData.ready(d) || WidgetData.studiedToday(d)) return false;
        int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        return h >= HUNGRY_FROM || h < 4;
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        boolean hungry = hungry(d);
        RemoteViews v = new RemoteViews(c.getPackageName(), hungry ? R.layout.widget_friend_nap : R.layout.widget_friend);
        WidgetData.bindCharacter(v, d);
        // 배고픈 판(widget_friend_nap)은 조는 장면 그대로. 낮 판만 기분 장면 (12/11)
        if (!hungry) WidgetData.bindMood(v, d, WidgetData.dayMood(d));
        int n = d.optInt("streak", 0);
        String t;
        if (!WidgetData.ready(d)) t = "앱 열기";
        else if (WidgetData.streakAtRisk(d)) t = "자정 전!"; // 12/10: 밤 10시 넘도록 오늘 몫 전
        else if (hungry) t = WidgetData.hungryLine(true);
        else if (WidgetData.fresh(d) && d.optBoolean("doneToday", false)) t = "🔥 " + n + " ✓";
        else t = n > 0 ? "🔥 " + n : "🔥 시작";
        v.setTextViewText(R.id.w_streak, t);
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openScreen(c, WidgetData.ctaScreen(d)));
        m.updateAppWidget(id, v);
    }
}
