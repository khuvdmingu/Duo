package io.github.khuvdmingu.duo;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * 홈 화면 위젯이 쓰는 데이터.
 * 앱(웹 쪽)이 열릴 때마다 WidgetBridgePlugin.update 로 JSON 을 넘기면 여기 저장하고 위젯을 다시 그린다.
 * JSON 모양은 src/native/widget.ts 의 WidgetPayload 와 같다.
 */
final class WidgetData {
    static final String PREFS = "duo_widget";

    private WidgetData() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void save(Context c, String json) {
        // 새 단어 목록이 오면 뜻 가리기부터 다시
        prefs(c).edit().putString("data", json).putBoolean("revealed", false).apply();
    }

    static JSONObject load(Context c) {
        try {
            return new JSONObject(prefs(c).getString("data", "{}"));
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    static void refreshAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetSmall.class))) DuoWidgetSmall.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetWord.class))) DuoWidgetWord.render(c, m, id);
    }

    /** 위젯을 누르면 앱 열기 */
    static PendingIntent openApp(Context c) {
        Intent i = new Intent(c, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
