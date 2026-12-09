package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/**
 * 위젯 「시험 D-day」 2x1 (12/9 저녁): DET 시험까지 남은 날 (시험일이 없거나 지났으면 목표일까지) + 🔥 연속 + 하루 새 단어 수.
 * 남은 날은 앱이 보낸 날부터 오늘까지 지난 날을 빼서 센다 (앱을 며칠 안 열어도 맞게). 누르면 지금 할 일로
 */
public class DuoWidgetDday extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    /** 앱이 보낸 날(day)부터 오늘까지 지난 날 */
    static int daysSince(String day) {
        if (day == null || day.length() != 10) return 0;
        try {
            java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US);
            long a = f.parse(day).getTime();
            long b = f.parse(WidgetData.today()).getTime();
            return (int) Math.max(0, Math.round((b - a) / 86400000.0));
        } catch (java.text.ParseException e) {
            return 0;
        }
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_dday);
        if (!d.has("dday") || d.isNull("dday")) {
            v.setTextViewText(R.id.w_dlabel, WidgetData.ready(d) ? "시험 날짜를 정하면" : "앱을 열면");
            v.setTextViewText(R.id.w_dday, "D-day");
        } else {
            int n = d.optInt("dday", 0) - daysSince(d.optString("day", ""));
            v.setTextViewText(R.id.w_dlabel, d.optString("ddayLabel", "DET 시험까지"));
            v.setTextViewText(R.id.w_dday, n > 0 ? "D-" + n : n == 0 ? "D-DAY" : "D+" + (-n));
        }
        v.setTextViewText(R.id.w_streak, WidgetData.streakText(d, false));
        int daily = d.optInt("dailyNew", 0);
        v.setTextViewText(R.id.w_dsub, daily > 0 ? "하루 새 단어 " + daily + "개" : "");
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openScreen(c, WidgetData.ctaScreen(d)));
        m.updateAppWidget(id, v);
    }
}
