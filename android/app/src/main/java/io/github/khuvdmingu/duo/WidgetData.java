package io.github.khuvdmingu.duo;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Iterator;
import java.util.Locale;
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

    // 앱(플러그인 스레드)과 듣기 서비스(메인 스레드)가 동시에 고쳐도 한쪽이 사라지지 않게 synchronized
    static synchronized void save(Context c, String json) {
        // 새 단어 목록이 오면 뜻 가리기부터 다시
        prefs(c).edit().putString("data", json).putBoolean("revealed", false).apply();
        try {
            mergeControls(c, new JSONObject(json));
        } catch (JSONException e) {
            // 그대로 둔다
        }
    }

    /** 일부만 바꾸기 (듣기 진행처럼 자주 바뀌는 값). 뜻 가리기 상태는 그대로 */
    static synchronized void patch(Context c, String json) {
        try {
            JSONObject d = load(c);
            JSONObject p = new JSONObject(json);
            for (Iterator<String> it = p.keys(); it.hasNext(); ) {
                String k = it.next();
                d.put(k, p.get(k));
            }
            prefs(c).edit().putString("data", d.toString()).apply();
            mergeControls(c, p);
        } catch (JSONException e) {
            // 그대로 둔다
        }
    }

    /* ---------- 듣기 빠르기 · 배경음악 (위젯에서도 바꾼다) ---------- */

    static final float[] SPEEDS = {0.7f, 0.8f, 0.9f, 1f, 1.1f, 1.2f, 1.3f, 1.5f};

    static float listenSpeed(Context c) {
        return prefs(c).getFloat("listenSpeed", 1f);
    }

    static boolean bgmOn(Context c) {
        return prefs(c).getBoolean("bgmOn", true);
    }

    static String speedLabel(float s) {
        return String.format(Locale.US, "%.1f×", s);
    }

    /** 앱이 넘긴 빠르기·배경음악이 위젯에서 바꾼 것보다 나중이면 받아들인다 (바꾼 때가 늦은 쪽이 이김) */
    static void mergeControls(Context c, JSONObject d) {
        SharedPreferences p = prefs(c);
        SharedPreferences.Editor e = p.edit();
        long sAt = d.optLong("listenSpeedAt", 0);
        if (d.has("listenSpeed") && sAt >= p.getLong("listenSpeedAt", 0)) e.putFloat("listenSpeed", (float) d.optDouble("listenSpeed", 1)).putLong("listenSpeedAt", sAt);
        long bAt = d.optLong("bgmAt", 0);
        if (d.has("bgmOn") && bAt >= p.getLong("bgmAt", 0)) e.putBoolean("bgmOn", d.optBoolean("bgmOn", true)).putLong("bgmAt", bAt);
        e.apply();
    }

    /* ---------- 크기에 맞추기 (12/7) ---------- */

    /**
     * 위젯의 지금 크기 (dp). 세로 화면 기준: 폭은 최소 폭, 높이는 최대 높이.
     * 런처가 알려 주지 않으면 기본값. 크기를 바꾸면 onAppWidgetOptionsChanged 로 다시 그린다.
     */
    static float[] size(AppWidgetManager m, int id, float defW, float defH) {
        Bundle o = m.getAppWidgetOptions(id);
        int w = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        int h = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        return new float[] {w > 0 ? w : defW, h > 0 ? h : defH};
    }

    /** 기준 크기에 견준 배율: 폭·높이 중 더 빡빡한 쪽, lo~hi 사이 */
    static float scale(float[] s, float baseW, float baseH, float lo, float hi) {
        float k = Math.min(s[0] / baseW, s[1] / baseH);
        return Math.max(lo, Math.min(hi, k));
    }

    /** 글자 크기 (sp, 0.5 단위) */
    static void sp(RemoteViews v, int id, float sp) {
        v.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_SP, Math.round(sp * 2) / 2f);
    }

    static void show(RemoteViews v, int id, boolean on) {
        v.setViewVisibility(id, on ? View.VISIBLE : View.GONE);
    }

    /** 칸 크기 (dp). 크기 바꾸기는 Android 12 부터라 그 전에는 XML 크기 그대로 */
    static void box(RemoteViews v, int id, float w, float h) {
        if (Build.VERSION.SDK_INT < 31) return;
        if (w > 0) v.setViewLayoutWidth(id, w, TypedValue.COMPLEX_UNIT_DIP);
        if (h > 0) v.setViewLayoutHeight(id, h, TypedValue.COMPLEX_UNIT_DIP);
    }

    static void maxLines(RemoteViews v, int id, int n) {
        v.setInt(id, "setMaxLines", n);
    }

    /** 좁을 때 캐릭터를 통째로 숨긴다 (bindCharacter 뒤에 부른다) */
    static void hideCharacter(RemoteViews v) {
        show(v, R.id.w_kiwi, false);
        show(v, R.id.w_clawd, false);
    }

    /** 캐릭터 상자 (키위·Clawd 두 장면 묶음 모두) */
    static void characterBox(RemoteViews v, float w, float h) {
        box(v, R.id.w_kiwi, w, h);
        box(v, R.id.w_clawd, w, h);
    }

    /** 키위 · Clawd 중 고른 캐릭터만 보이게 (두 장면 묶음이 같은 자리에 있다) */
    static void bindCharacter(RemoteViews v, JSONObject d) {
        String ch = d.optString("character", "kiwi");
        // 「둘 다」면 날마다 번갈아 (위젯 칸이 좁아 한 마리씩)
        // 픽셀 친구(Clawd·버섯이)는 위젯에서 Clawd 로, 「다 같이」면 날마다 번갈아
        // 12/8: 소라게·책벌레·선인장·화분이도 위젯 장면이 생기기 전까지는 Clawd 장면으로
        boolean pixel = !"kiwi".equals(ch) && !"both".equals(ch);
        boolean clawd = pixel || ("both".equals(ch) && (System.currentTimeMillis() / 86400000L) % 2 == 1);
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

    static void refreshListen(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetListen.class))) DuoWidgetListen.render(c, m, id);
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
