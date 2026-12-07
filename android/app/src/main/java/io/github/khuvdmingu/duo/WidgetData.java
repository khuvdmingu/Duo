package io.github.khuvdmingu.duo;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * 홈 화면 위젯이 쓰는 데이터.
 * 앱(웹 쪽)이 열릴 때마다 WidgetBridgePlugin.update 로 JSON 을 넘기면 여기 저장하고 위젯을 다시 그린다.
 * JSON 모양은 src/native/widget.ts 의 WidgetPayload 와 같다.
 */
final class WidgetData {
    static final String PREFS = "duo_widget";
    static final String EXTRA_SCREEN = "duo_screen";

    private WidgetData() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void save(Context c, String json) {
        // 새 단어 목록이 오면 뜻 가리기부터 다시
        prefs(c).edit().putString("data", json).putBoolean("revealed", false).apply();
    }

    /** 키위 · Clawd 중 고른 캐릭터만 보이게 (두 장면 묶음이 같은 자리에 있다) */
    static void bindCharacter(RemoteViews v, JSONObject d) {
        String ch = d.optString("character", "kiwi");
        // 「둘 다」면 날마다 번갈아 (위젯 칸이 좁아 한 마리씩)
        // 픽셀 친구(Clawd·버섯이)는 위젯에서 Clawd 로, 「다 같이」면 날마다 번갈아
        boolean clawd = "clawd".equals(ch) || "mushroom".equals(ch) || ("both".equals(ch) && (System.currentTimeMillis() / 86400000L) % 2 == 1);
        v.setViewVisibility(R.id.w_kiwi, clawd ? android.view.View.GONE : android.view.View.VISIBLE);
        v.setViewVisibility(R.id.w_clawd, clawd ? android.view.View.VISIBLE : android.view.View.GONE);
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
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetLine.class))) DuoWidgetLine.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetBig.class))) DuoWidgetBig.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetListen.class))) DuoWidgetListen.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetWord3.class))) DuoWidgetWord3.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetCheer41.class))) DuoWidgetCheer41.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetCheer42.class))) DuoWidgetCheer42.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetCheer22.class))) DuoWidgetCheer22.render(c, m, id);
    }

    /** 오늘 진행 0~100 (오늘 목표를 채웠으면 100) */
    static int progress(JSONObject d) {
        if (d.optBoolean("doneToday", false)) return 100;
        return Math.max(0, Math.min(100, d.optInt("progress", 0)));
    }

    /** 응원 · 진도 위젯의 응원 한 줄: 앱이 넘긴 cheer 가 있으면 그대로, 없으면 오늘 진행으로 만든다 */
    static String cheerLine(JSONObject d) {
        String cheer = d.optString("cheer", "").trim();
        if (!cheer.isEmpty()) return cheer;
        if (!d.has("streak")) return "앱을 열면 오늘 진도가 보여요";
        int p = progress(d);
        if (p >= 100) return "오늘 몫 끝! 멋져요";
        if (p > 0) return "조금만 더! 거의 다 왔어요";
        return "한 판만 하고 가요";
    }

    /** 오늘의 단어 채우기 (단어·품사·뜻, 큰 위젯은 예문까지). 누름 상태(revealed·idx)는 위젯끼리 같이 쓴다 */
    static void bindWord(Context c, RemoteViews v, JSONObject d, boolean example) {
        SharedPreferences p = prefs(c);
        JSONArray words = d.optJSONArray("words");
        if (words == null || words.length() == 0) {
            v.setTextViewText(R.id.w_lemma, "Duo");
            v.setTextViewText(R.id.w_pos, "");
            v.setTextViewText(R.id.w_meaning, "앱을 열면 오늘의 단어가 나와요");
            if (example) v.setTextViewText(R.id.w_example, "");
            return;
        }
        JSONObject w = words.optJSONObject(Math.floorMod(p.getInt("idx", 0), words.length()));
        boolean revealed = p.getBoolean("revealed", false);
        v.setTextViewText(R.id.w_lemma, w == null ? "" : w.optString("lemma"));
        v.setTextViewText(R.id.w_pos, w == null ? "" : w.optString("pos"));
        v.setTextViewText(R.id.w_meaning, revealed && w != null ? w.optString("ko") : "눌러서 뜻 보기");
        if (example) {
            String ex = w == null ? "" : w.optString("ex", "");
            String exKo = w == null ? "" : w.optString("exKo", "");
            v.setTextViewText(R.id.w_example, revealed && !exKo.isEmpty() ? ex + "\n" + exKo : ex);
        }
    }

    /** 단어를 누르면: 뜻 보기 → 다음 단어 */
    static PendingIntent tap(Context c) {
        Intent tap = new Intent(c, DuoWidgetWord.class).setAction(DuoWidgetWord.ACTION_TAP);
        return PendingIntent.getBroadcast(c, 1, tap, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** 위젯을 누르면 앱 열기 */
    static PendingIntent openApp(Context c) {
        return openScreen(c, null);
    }

    /** 앱을 열고 바로 그 화면으로 (study · quick · reading · listen) */
    static PendingIntent openScreen(Context c, String screen) {
        Intent i = new Intent(c, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (screen != null) i.putExtra(EXTRA_SCREEN, screen);
        int code = screen == null ? 0 : 10 + Math.abs(screen.hashCode() % 1000);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
