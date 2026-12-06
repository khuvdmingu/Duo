package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import org.json.JSONObject;

/**
 * 중간 위젯 「오늘의 단어」 (4x2): 걷는 키위 + 배우는 중인 단어 하나.
 * 단어를 한 번 누르면 뜻이 보이고, 한 번 더 누르면 다음 단어로 넘어간다 (인출 연습).
 * 위에는 등급·상위 %, 아래에는 연속 학습일·복습·새 단어, 누르면 앱이 열린다.
 * 「단어 한 줄」(4x1)·「키위 대시보드」(4x5)도 같은 단어·같은 누름 상태를 쓴다.
 */
public class DuoWidgetWord extends AppWidgetProvider {
    static final String ACTION_TAP = "io.github.khuvdmingu.duo.WIDGET_WORD_TAP";

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        if (!ACTION_TAP.equals(intent.getAction())) return;
        SharedPreferences p = WidgetData.prefs(c);
        boolean revealed = p.getBoolean("revealed", false);
        int idx = p.getInt("idx", 0);
        if (revealed) {
            idx++;
            revealed = false;
        } else {
            revealed = true;
        }
        p.edit().putBoolean("revealed", revealed).putInt("idx", idx).apply();
        WidgetData.refreshAll(c);
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_word);
        WidgetData.bindWord(c, v, d, false);
        v.setTextViewText(R.id.w_rank, d.optString("rank", ""));
        v.setTextViewText(R.id.w_streak, "🔥 " + d.optInt("streak", 0) + "일");
        v.setTextViewText(R.id.w_due, String.valueOf(d.optInt("due", 0)));
        v.setTextViewText(R.id.w_new, String.valueOf(d.optInt("newLeft", 0)));
        v.setOnClickPendingIntent(R.id.w_wordbox, WidgetData.tap(c));
        v.setOnClickPendingIntent(R.id.w_open, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_kiwi, WidgetData.openApp(c));
        m.updateAppWidget(id, v);
    }
}
