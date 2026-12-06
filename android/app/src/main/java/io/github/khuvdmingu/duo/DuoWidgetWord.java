package io.github.khuvdmingu.duo;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 중간 위젯 「오늘의 단어」: 키위 + 배우는 중인 단어 하나.
 * 단어를 한 번 누르면 뜻이 보이고, 한 번 더 누르면 다음 단어로 넘어간다 (인출 연습).
 * 오른쪽에는 등급·상위 %·연속 학습일, 누르면 앱이 열린다.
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
        SharedPreferences p = WidgetData.prefs(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_word);

        JSONArray words = d.optJSONArray("words");
        if (words == null || words.length() == 0) {
            v.setTextViewText(R.id.w_lemma, "Duo");
            v.setTextViewText(R.id.w_pos, "");
            v.setTextViewText(R.id.w_meaning, "앱을 열면 오늘의 단어가 나와요");
        } else {
            JSONObject w = words.optJSONObject(Math.floorMod(p.getInt("idx", 0), words.length()));
            boolean revealed = p.getBoolean("revealed", false);
            v.setTextViewText(R.id.w_lemma, w == null ? "" : w.optString("lemma"));
            v.setTextViewText(R.id.w_pos, w == null ? "" : w.optString("pos"));
            v.setTextViewText(R.id.w_meaning, revealed && w != null ? w.optString("ko") : "눌러서 뜻 보기");
        }
        v.setTextViewText(R.id.w_rank, d.optString("rank", ""));
        v.setTextViewText(R.id.w_streak, "🔥 " + d.optInt("streak", 0) + "일");

        Intent tap = new Intent(c, DuoWidgetWord.class).setAction(ACTION_TAP);
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, tap, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        v.setOnClickPendingIntent(R.id.w_wordbox, pi);
        v.setOnClickPendingIntent(R.id.w_open, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_kiwi, WidgetData.openApp(c));
        m.updateAppWidget(id, v);
    }
}
