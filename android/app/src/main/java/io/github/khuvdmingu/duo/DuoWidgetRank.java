package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import java.util.Locale;
import org.json.JSONObject;

/**
 * 위젯 「내 등급」 2x2 (12/9 저녁): 메달 + 등급 · CEFR / 상위 % / 다음 등급까지 막대 · 남은 단어 / 하루 변화.
 * 거르기 · 어휘량 재기 결과 화면(점수 연출)과 같은 숫자를 앱이 보낸다 (rankKey · rankTop · rankIn · rankPerDay …). 누르면 앱
 */
public class DuoWidgetRank extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    static String medal(String key) {
        switch (key) {
            case "bronze":
                return "🥉";
            case "silver":
                return "🥈";
            case "gold":
                return "🥇";
            case "diamond":
                return "💎";
            default:
                return "🌱";
        }
    }

    /** 12.0 → "12", 11.9 → "11.9" */
    static String num(double x) {
        return x == Math.rint(x) ? String.valueOf((long) x) : String.format(Locale.US, "%.1f", x);
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_rank);
        String key = d.optString("rankKey", "");
        if (key.isEmpty()) {
            v.setTextViewText(R.id.w_medal, "🌱");
            v.setTextViewText(R.id.w_tier, "내 등급");
            v.setTextViewText(R.id.w_top, "");
            v.setProgressBar(R.id.w_rbar, 100, 0, false);
            v.setTextViewText(R.id.w_rnext, WidgetData.ready(d) ? "어휘량 재기를 한 번 하면 등급이 보여요" : "앱을 열면 등급이 보여요");
            v.setTextViewText(R.id.w_rpace, "");
        } else {
            v.setTextViewText(R.id.w_medal, medal(key));
            v.setTextViewText(R.id.w_tier, d.optString("rankName", "") + " " + d.optString("rankCefr", ""));
            v.setTextViewText(R.id.w_top, d.isNull("rankTop") || !d.has("rankTop") ? "" : "상위 " + String.format(Locale.US, "%.1f", d.optDouble("rankTop", 0)) + "%");
            v.setProgressBar(R.id.w_rbar, 100, Math.max(0, Math.min(100, d.optInt("rankIn", 0))), false);
            String next = d.optString("rankNext", "");
            v.setTextViewText(R.id.w_rnext, next.isEmpty() ? "가장 높은 등급이에요" : next + "까지 " + String.format(Locale.US, "%,d", d.optInt("rankToNext", 0)) + "단어");
            double pd = d.isNull("rankPerDay") ? 0 : d.optDouble("rankPerDay", 0);
            if (Double.isNaN(pd) || pd == 0) {
                v.setTextViewText(R.id.w_rpace, "");
            } else {
                v.setTextViewText(R.id.w_rpace, "하루 " + (pd > 0 ? "+" : "−") + num(Math.abs(pd)) + "단어");
                v.setTextColor(R.id.w_rpace, pd > 0 ? 0xFF5FD08F : 0xFF9AA1AD);
            }
        }
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openApp(c));
        m.updateAppWidget(id, v);
    }
}
