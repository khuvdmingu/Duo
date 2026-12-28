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
    static final String EXTRA_KEY = "duo_key";

    private WidgetData() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    // 앱(플러그인 스레드)과 듣기 서비스(메인 스레드)가 동시에 고쳐도 한쪽이 사라지지 않게 synchronized
    static synchronized void save(Context c, String json) {
        // 듣기 서비스가 단어마다 적는 값(지금 단어 · 뜻 · 총 시간)은 앱이 보낸 데이터에 없으면 그대로 둔다 (12/9)
        try {
            JSONObject nu = new JSONObject(json);
            JSONObject old = load(c);
            for (String k : new String[] {"listenWord", "listenKo", "listenTotalMin"}) if (!nu.has(k) && old.has(k)) nu.put(k, old.get(k));
            json = nu.toString();
        } catch (JSONException e) {
            // 그대로 저장
        }
        // 새 단어 목록이 오면 뜻 가리기부터 다시
        SharedPreferences p = prefs(c);
        SharedPreferences.Editor e1 = p.edit().putString("data", json).putBoolean("revealed", false).putInt("qPick", -1);
        // 이미 고른 뜻 고르기 문제는 다음 것으로 넘긴다 (12/25: 앱을 열면 방금 푼 문제가 다시 나왔다)
        if (p.getInt("qPick", -1) != -1) e1.putInt("qIdx", p.getInt("qIdx", 0) + 1);
        e1.apply();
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

    /** 폰 설정의 글씨 배율 (1 = 보통) */
    static float fontScale(Context c) {
        return c.getResources().getConfiguration().fontScale;
    }

    /** 자리가 정해진 위젯에서 글씨를 이만큼까지만 키운다. 더 키우면 단추가 밀려나 잘린다 */
    static final float MAX_FONT = 1.3f;

    /** 글자 크기 (sp). 폰의 글씨 배율이 MAX_FONT 를 넘으면 그만큼에서 멈춘다 */
    static void capSp(Context c, RemoteViews v, int id, float sp) {
        float f = fontScale(c);
        v.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_SP, f > MAX_FONT ? sp * MAX_FONT / f : sp);
    }

    /** 방금(0.5초 안) 누른 것인가. 앱 안의 두 번 누르기 막기(0.3초)와 같은 뜻이고, 위젯은 다시 그려지는 데 더 걸려서 조금 길다 */
    static boolean tooSoon(long at) {
        long dt = System.currentTimeMillis() - at;
        return dt >= 0 && dt < 500;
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

    /* A1: 장면(ViewFlipper)은 GONE 이어도 런처 창이 보이는 동안 계속 넘어간다 (AOSP ViewFlipper 는 창 보임만 본다).
     * 숨긴 장면은 넘김 간격을 길게 늘려 거의 서게 하고, 보이는 장면은 layout 과 같은 110ms 로 되돌린다.
     * 늘린 간격을 너무 길게 두면, 같은 위젯이 다시 그려져(reapply) 숨긴 장면이 보이게 될 때 이미 걸어 둔 다음 넘김까지 멈춰 보인다.
     * 그래서 하루가 아니라 3초로 둔다 (그런 경우에도 3초 안에 다시 돈다). 대상 id 는 모두 widget_kiwi*·widget_clawd* 의 ViewFlipper 다 */
    static final int FLIP_MS = 110;
    static final int FLIP_PARKED_MS = 3000;

    /** 장면 하나를 보이거나 숨기고, 넘김 간격도 같이 맞춘다. 레이아웃에 없는 id 는 RemoteViews 가 그냥 넘어간다 */
    static void scene(RemoteViews v, int id, boolean on) {
        show(v, id, on);
        v.setInt(id, "setFlipInterval", on ? FLIP_MS : FLIP_PARKED_MS);
    }

    /** 좁을 때 캐릭터를 통째로 숨긴다 (bindCharacter 뒤에 부른다) */
    static void hideCharacter(RemoteViews v) {
        scene(v, R.id.w_kiwi, false);
        scene(v, R.id.w_clawd, false);
        for (int id : MOODS) scene(v, id, false);
    }

    /** 캐릭터 상자 (키위·Clawd 두 장면 묶음 모두) */
    static void characterBox(RemoteViews v, float w, float h) {
        box(v, R.id.w_kiwi, w, h);
        box(v, R.id.w_clawd, w, h);
        for (int id : MOODS) box(v, id, w, h);
    }

    /* ---------- Clawd 기분 장면 (12/11, scripts/widget-clawd.py) ----------
     * 레이아웃마다 Clawd 기본 장면(w_clawd) 옆에 기분 장면을 겹쳐 두고, 지금 상태에 맞는 하나만 보인다.
     * 레이아웃에 없는 장면 id 는 RemoteViews 가 그냥 넘어간다. 키위를 고른 사람에겐 기분 장면을 모두 숨긴다 */
    static final int[] MOODS = {R.id.w_cl_think, R.id.w_cl_cheer, R.id.w_cl_oops, R.id.w_cl_worry};

    /**
     * 「둘 다」 캐릭터가 바뀌는 날: 이 폰 시간대의 날짜로 (Duet N8). 예전엔 UTC 날짜라 한국에서는 아침 9시에 바뀌었다
     */
    static boolean oddLocalDay() {
        long now = System.currentTimeMillis();
        return ((now + java.util.TimeZone.getDefault().getOffset(now)) / 86400000L) % 2 == 1;
    }

    /** 위젯에 Clawd 가 나오나 (bindCharacter 와 같은 규칙) */
    static boolean isClawd(JSONObject d) {
        String ch = d.optString("character", "clawd");
        if ("kiwi".equals(ch)) return false;
        if (!"both".equals(ch)) return true;
        return oddLocalDay();
    }

    /** mood = 0 이면 기본 장면(w_clawd), 아니면 그 기분 장면 하나. bindCharacter 뒤 · hideCharacter 앞에 부른다 */
    static void bindMood(RemoteViews v, JSONObject d, int mood) {
        boolean cl = isClawd(d);
        for (int id : MOODS) scene(v, id, cl && id == mood);
        if (cl) scene(v, R.id.w_clawd, mood == 0);
    }

    /** 오늘 위젯들의 기분: 오늘 몫을 채웠으면 만세, 밤 10시 넘도록 안 했으면 초조, 아니면 기본 */
    static int dayMood(JSONObject d) {
        if (!ready(d)) return 0;
        if (fresh(d) && d.optBoolean("doneToday", false)) return R.id.w_cl_cheer;
        if (streakAtRisk(d)) return R.id.w_cl_worry;
        return 0;
    }

    /** 키위 · Clawd 중 고른 캐릭터만 보이게 (두 장면 묶음이 같은 자리에 있다) */
    static void bindCharacter(RemoteViews v, JSONObject d) {
        String ch = d.optString("character", "clawd");
        // 「둘 다」면 날마다 번갈아 (위젯 칸이 좁아 한 마리씩)
        // 픽셀 친구(Clawd·버섯이)는 위젯에서 Clawd 로, 「다 같이」면 날마다 번갈아
        // 12/8: 소라게·책벌레·선인장·화분이도 위젯 장면이 생기기 전까지는 Clawd 장면으로
        boolean pixel = !"kiwi".equals(ch) && !"both".equals(ch);
        boolean clawd = pixel || ("both".equals(ch) && oddLocalDay());
        scene(v, R.id.w_kiwi, !clawd);
        scene(v, R.id.w_clawd, clawd);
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
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetBig.class))) DuoWidgetBig.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetListen.class))) DuoWidgetListen.render(c, m, id);
        // 12/9 저녁: 크기별로 고르는 화면에 바로 보이게 따로 둔 위젯들
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetToday2.class))) DuoWidgetSmall.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetWordSq.class))) DuoWidgetWord.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetFriend.class))) DuoWidgetFriend.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetDday.class))) DuoWidgetDday.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetRank.class))) DuoWidgetRank.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetQuiz.class))) DuoWidgetQuiz.render(c, m, id);
        // 감각 위젯 (12/9 저녁)
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetStreakArt.class))) DuoWidgetStreakArt.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetPoster.class))) DuoWidgetPoster.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetRoutine.class))) DuoWidgetRoutine.render(c, m, id);
    }

    /** 단어 카드가 있는 위젯만 (알았어 · 몰랐어 · 뜻 보기 뒤) */
    static void refreshWords(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetWord.class))) DuoWidgetWord.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetBig.class))) DuoWidgetBig.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetWordSq.class))) DuoWidgetWord.render(c, m, id);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetPoster.class))) DuoWidgetPoster.render(c, m, id);
    }

    static void refreshQuiz(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetQuiz.class))) DuoWidgetQuiz.render(c, m, id);
    }

    static void refreshListen(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetListen.class))) DuoWidgetListen.render(c, m, id);
    }

    /* ---------- 모든 위젯 공통 글 (12/9 다시 짜기: 같은 정보는 어디서나 같은 글) ---------- */

    /** 앱을 한 번이라도 열어 데이터가 왔나 */
    static boolean ready(JSONObject d) {
        return d.has("streak");
    }

    /** 오늘 진행 0~100 (오늘 목표를 채웠으면 100) */
    static int progress(JSONObject d) {
        // 자정이 지나면 어제 진행이라 0 (Duet N2: 예전엔 다음 날 아침까지 100%·「오늘 몫 끝」)
        if (!fresh(d)) return 0;
        if (d.optBoolean("doneToday", false)) return 100;
        return Math.max(0, Math.min(100, d.optInt("progress", 0)));
    }

    /** 지금 연속 일수: 마지막으로 이어진 날이 어제보다 앞이면 끊겨서 0 (12/25). 그날(streakDay)이 없는 옛 데이터면 보낸 값 그대로 */
    static int streak(JSONObject d) {
        return DuoWidgetDday.daysSince(d.optString("streakDay", "")) > 1 ? 0 : d.optInt("streak", 0);
    }

    /** 연속 학습: 늘 같은 글. 0일이면 「오늘 시작」 */
    static String streakText(JSONObject d, boolean long_) {
        int n = streak(d);
        if (n <= 0) return "🔥 오늘 시작";
        return long_ ? "🔥 " + n + "일 연속" : "🔥 " + n + "일";
    }

    static int leftCount(JSONObject d) {
        return Math.max(0, d.optInt("due", 0)) + Math.max(0, d.optInt("newLeft", 0));
    }

    /** 남은 것 (막대 아래·오늘 칸) */
    static String leftText(JSONObject d) {
        if (!ready(d) || !fresh(d)) return "앱을 열면 오늘 할 일이 보여요"; // 날이 바뀌면 남은 수도 어제 값 (Duet N2)
        if (d.optBoolean("doneToday", false)) return "오늘 몫 끝, 더 하면 덤";
        int over = d.optInt("overdue", 0);
        int fresh = d.optInt("newLeft", 0);
        if (over > 0) return "밀린 복습 " + over + ", 새 단어 " + fresh;
        return "복습 " + d.optInt("due", 0) + ", 새 단어 " + fresh;
    }

    /** 작은 위젯용 짧은 글 */
    static String shortLeft(JSONObject d) {
        if (!ready(d) || !fresh(d)) return "앱을 열어 주세요"; // Duet N2
        if (d.optBoolean("doneToday", false)) return "오늘 몫 끝!";
        // 남은 것이 없어도 한 장도 안 풀었으면 끝낸 날이 아니다 (12/28)
        if (leftCount(d) == 0) return d.optInt("progress", 0) > 0 ? "오늘 몫 끝!" : "오늘 복습 없음";
        return leftCount(d) + "개 남음";
    }

    /** 응원 한 줄: 앱이 정한 문구(고른 친구 이름으로) 하나를 모든 위젯이 같이 쓴다 */
    static String cheerLine(JSONObject d) {
        String cheer = d.optString("cheer", "").trim();
        // 앱이 정한 응원은 그날 것만 (어제 「오늘 몫 끝」 응원이 다음 날 아침에 남지 않게, Duet N2)
        if (!cheer.isEmpty() && fresh(d)) return cheer;
        if (!ready(d)) return "앱을 열면 오늘 진도가 보여요";
        int p = progress(d);
        if (p >= 100) return "오늘 몫 끝! 멋져요";
        if (p > 0) return "조금만 더! 거의 다 왔어요";
        return "한 판만 하고 가요";
    }

    /** 큰 단추 하나: 학습 시작 → 이어서 하기 → 밀린 복습 → 다 했으면 지문 한 편 */
    static String ctaLabel(JSONObject d) {
        if (!ready(d)) return "앱 열기";
        if (!fresh(d)) return "학습 시작"; // 날이 바뀌면 어제 남은 수는 모른다 (Duet N2)
        if (d.optBoolean("doneToday", false)) return "지문 한 편 읽기";
        int over = d.optInt("overdue", 0);
        int n = leftCount(d);
        if (over > 0) return "밀린 복습 " + over + "개";
        if (n == 0) return "지문 한 편 읽기";
        if (d.optInt("progress", 0) > 0) return "이어서 하기, " + n + "개";
        return "학습 시작, " + n + "개";
    }

    /** 큰 단추가 여는 화면 (study · reading) */
    static String ctaScreen(JSONObject d) {
        if (!ready(d)) return null;
        if (!fresh(d)) return "study"; // Duet N2: 어제 다 했어도 오늘은 학습부터
        if (d.optBoolean("doneToday", false) || leftCount(d) == 0) return "reading";
        return "study";
    }

    /* ---------- 단어 카드 (단어 카드 · 한눈에 위젯이 같은 단어 · 같은 누름 상태) ---------- */

    static final int CARD_HINT = 1; // 오른쪽 > (4x1)
    static final int CARD_REVEAL = 2; // 「뜻 보기」 단추 줄 (4x2 · 4x3)
    static final int CARD_EX = 4; // 예문
    static final int CARD_EXKO = 8; // 예문 해석 + 예문 칸 (4x3)
    static final int INK = 0xFFECEEF2;
    static final int MUTED = 0xFF9AA1AD;
    static final int ACCENT = 0xFF8C9EFF;

    static JSONObject currentWord(Context c, JSONObject d) {
        JSONArray words = d.optJSONArray("words");
        if (words == null || words.length() == 0) return null;
        return words.optJSONObject(Math.floorMod(prefs(c).getInt("idx", 0), words.length()));
    }

    /** 예문 속 단어를 앱 색으로 (대소문자 무시, 첫 번째만) */
    static CharSequence markLemma(String ex, String lemma) {
        if (ex.isEmpty() || lemma.isEmpty()) return ex;
        int i = ex.toLowerCase(Locale.ROOT).indexOf(lemma.toLowerCase(Locale.ROOT));
        if (i < 0) return ex;
        android.text.SpannableString sp = new android.text.SpannableString(ex);
        sp.setSpan(new android.text.style.ForegroundColorSpan(ACCENT), i, i + lemma.length(), android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        sp.setSpan(new android.text.style.StyleSpan(android.graphics.Typeface.BOLD), i, i + lemma.length(), android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        return sp;
    }

    /**
     * 단어 카드 채우기. f 는 그 레이아웃에 있는 칸 (없는 칸을 건드리면 위젯이 통째로 안 그려지니 꼭 맞춰 준다).
     * 앞면: 단어 · 품사 · 「눌러서 뜻 보기」 → 누르면 뜻(+예문 해석)과 ✕ 몰랐어 · ✓ 알았어 → 고르면 다음 단어
     */
    static void bindCard(Context c, RemoteViews v, JSONObject d, int f) {
        JSONObject w = currentWord(c, d);
        boolean revealed = w != null && prefs(c).getBoolean("revealed", false);
        String lemma = w == null ? "Duo" : w.optString("lemma");
        String pos = w == null ? "" : w.optString("pos");
        v.setTextViewText(R.id.w_lemma, lemma);
        v.setTextViewText(R.id.w_pos, pos);
        show(v, R.id.w_pos, !pos.isEmpty());
        String front = (f & CARD_REVEAL) != 0 ? "뜻을 떠올려 보세요" : "눌러서 뜻 보기";
        v.setTextViewText(R.id.w_meaning, w == null ? "앱을 열면 오늘의 단어가 나와요" : revealed ? w.optString("ko") : front);
        v.setTextColor(R.id.w_meaning, revealed ? INK : MUTED);
        show(v, R.id.w_answers, revealed);
        if ((f & CARD_HINT) != 0) show(v, R.id.w_hint, w != null && !revealed);
        if ((f & CARD_REVEAL) != 0) show(v, R.id.w_reveal, w != null && !revealed);
        String ex = w == null ? "" : w.optString("ex", "");
        if ((f & CARD_EX) != 0) {
            v.setTextViewText(R.id.w_example, markLemma(ex, lemma));
            if ((f & CARD_EXKO) == 0) show(v, R.id.w_example, !ex.isEmpty());
        }
        if ((f & CARD_EXKO) != 0) {
            String exKo = w == null ? "" : w.optString("exKo", "");
            v.setTextViewText(R.id.w_example_ko, revealed ? exKo : "예문 해석은 뜻을 본 뒤에");
            show(v, R.id.w_example_ko, !revealed || !exKo.isEmpty());
            show(v, R.id.w_excard, !ex.isEmpty());
        }
        v.setOnClickPendingIntent(R.id.w_wordbox, tap(c));
        if ((f & CARD_REVEAL) != 0) v.setOnClickPendingIntent(R.id.w_reveal, tap(c));
        v.setOnClickPendingIntent(R.id.w_no, answer(c, false));
        v.setOnClickPendingIntent(R.id.w_yes, answer(c, true));
    }

    /** 오늘 날짜 (기기 시간대) */
    static String today() {
        java.util.Calendar k = java.util.Calendar.getInstance();
        return String.format(Locale.US, "%04d-%02d-%02d", k.get(java.util.Calendar.YEAR), k.get(java.util.Calendar.MONTH) + 1, k.get(java.util.Calendar.DAY_OF_MONTH));
    }

    /** 오늘 위젯에서 고른 수 {알았어, 전체, 몰랐어} (날이 바뀌면 0) */
    static int[] tallyNums(Context c) {
        SharedPreferences p = prefs(c);
        if (!today().equals(p.getString("tallyDay", ""))) return new int[] {0, 0, 0};
        int known = p.getInt("tallyKnown", 0);
        int total = p.getInt("tallyTotal", 0);
        return new int[] {known, total, total - known};
    }

    static String tally(Context c) {
        int[] t = tallyNums(c);
        return t[1] > 0 ? "오늘 " + t[1] + "개 중 " + t[0] + "개 알았어요" : "떠올려 보고 눌러요";
    }

    static String tallyShort(Context c) {
        int[] t = tallyNums(c);
        return t[1] > 0 ? "알았어 " + t[0] + "/" + t[1] : "";
    }

    static String foot(Context c) {
        int[] t = tallyNums(c);
        return t[2] > 0 ? "몰랐던 " + t[2] + "개는 다음 학습 때 먼저 나와요" : "몰랐어를 누른 단어는 다음 학습 때 먼저 나와요";
    }

    /**
     * 알았어 · 몰랐어 고르기: 앱이 가져갈 목록(answers)에 쌓고(최대 200), 오늘 수를 세고, 다음 단어로.
     * 앱은 열릴 때 WidgetBridge.answers 로 읽어 가서 몰랐던 단어를 오늘 복습 앞으로 당긴다 (src/srs/widgetAnswers.ts)
     */
    static synchronized boolean recordAnswer(Context c, boolean known) {
        SharedPreferences p = prefs(c);
        // 뜻을 본 단어만 (Duet N4): 빠르게 두 번 누르면 두 번째 누름이 보지도 않은 다음 단어를 기록하고 또 넘겼다
        if (!p.getBoolean("revealed", false)) return false;
        // 포스터와 4x2 는 「뜻 보기」와 답 단추가 같은 자리라, 두 번 누르면 뜻을 보기 전에 답이 적혔다 (12/28)
        if (tooSoon(p.getLong("cardAt", 0))) return false;
        JSONObject w = currentWord(c, load(c));
        SharedPreferences.Editor e = p.edit();
        if (w != null && !w.optString("id").isEmpty()) {
            JSONArray xs;
            try {
                xs = new JSONArray(p.getString("answers", "[]"));
            } catch (JSONException ex) {
                xs = new JSONArray();
            }
            try {
                xs.put(new JSONObject().put("id", w.optString("id")).put("known", known).put("at", System.currentTimeMillis()));
            } catch (JSONException ex) {
                // 그대로 둔다
            }
            while (xs.length() > 200) xs.remove(0);
            e.putString("answers", xs.toString());
        }
        String day = today();
        boolean same = day.equals(p.getString("tallyDay", ""));
        int k = same ? p.getInt("tallyKnown", 0) : 0;
        int t = same ? p.getInt("tallyTotal", 0) : 0;
        e.putString("tallyDay", day).putInt("tallyKnown", k + (known ? 1 : 0)).putInt("tallyTotal", t + 1);
        e.putInt("idx", p.getInt("idx", 0) + 1).putBoolean("revealed", false).putLong("cardAt", System.currentTimeMillis());
        e.apply();
        return true;
    }

    /** 앱이 보낸 데이터가 오늘 것인가 (앱이 day 를 보낸 뒤부터, 12/9). 날이 바뀌면 진행·다 했나는 어제 값이라 믿지 않는다 */
    static boolean fresh(JSONObject d) {
        return today().equals(d.optString("day", ""));
    }

    /** 오늘 공부를 시작했나 (오늘 데이터일 때만) */
    static boolean studiedToday(JSONObject d) {
        return fresh(d) && (d.optBoolean("doneToday", false) || d.optInt("progress", 0) > 0);
    }

    /**
     * 연속 기록이 끊기기 직전 (12/10): 밤 10시~자정인데 오늘 몫을 아직 안 채웠고 연속 기록이 있다.
     * 연속은 오늘 몫(목표)을 채워야 이어지므로 글은 「오늘 몫 채우면 N+1일째」
     */
    static boolean streakAtRisk(JSONObject d) {
        if (!ready(d) || streak(d) <= 0) return false;
        if (fresh(d) && d.optBoolean("doneToday", false)) return false;
        return java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY) >= 22;
    }

    /** 배고픈 친구 말: 30분마다 다시 그릴 때 돌아가며 (1x1 은 짧게) */
    static String hungryLine(boolean small) {
        String[] xs = small ? new String[] {"배고파요", "한 입만요", "한 판?"} : new String[] {"배고파요", "단어 한 입만요", "오늘 한 판?"};
        java.util.Calendar k = java.util.Calendar.getInstance();
        int slot = k.get(java.util.Calendar.HOUR_OF_DAY) * 2 + k.get(java.util.Calendar.MINUTE) / 30;
        return xs[slot % xs.length];
    }

    /** 짧은 뜻 (앱이 보낸 short, 없으면 ko) */
    static String shortKo(JSONObject w) {
        String s = w.optString("short", "");
        return s.isEmpty() ? w.optString("ko", "") : s;
    }

    /** 「오늘」 4x2 의 오늘의 단어 한 줄: 날마다 단어 목록에서 하나 (단어는 흰 굵은 글, 뜻은 옅은 보라) */
    static CharSequence todayWord(JSONObject d) {
        JSONArray ws = d.optJSONArray("words");
        if (ws == null || ws.length() == 0) return "오늘의 단어는 앱을 열면 나와요";
        JSONObject w = ws.optJSONObject(java.util.Calendar.getInstance().get(java.util.Calendar.DAY_OF_YEAR) % ws.length());
        if (w == null) return "오늘의 단어는 앱을 열면 나와요";
        String lemma = w.optString("lemma");
        String ko = shortKo(w);
        String head = "오늘의 단어  ";
        String all = head + lemma + "  " + ko;
        android.text.SpannableString sp = new android.text.SpannableString(all);
        int a = head.length();
        int b = a + lemma.length();
        sp.setSpan(new android.text.style.ForegroundColorSpan(INK), a, b, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        sp.setSpan(new android.text.style.StyleSpan(android.graphics.Typeface.BOLD), a, b, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        sp.setSpan(new android.text.style.ForegroundColorSpan(0xFFC5CAE9), b, all.length(), android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        return sp;
    }

    /**
     * 「뜻 고르기」 위젯에서 고른 결과: 단어 카드와 같은 목록(answers)·같은 오늘 수에 넣는다 (맞음 = 알았어).
     * 다음 단어로 넘기는 건 위젯이 따로 (정답을 보여 준 뒤)
     */
    static synchronized void recordQuiz(Context c, String id, boolean correct) {
        SharedPreferences p = prefs(c);
        SharedPreferences.Editor e = p.edit();
        if (id != null && !id.isEmpty()) {
            JSONArray xs;
            try {
                xs = new JSONArray(p.getString("answers", "[]"));
            } catch (JSONException ex) {
                xs = new JSONArray();
            }
            try {
                xs.put(new JSONObject().put("id", id).put("known", correct).put("at", System.currentTimeMillis()));
            } catch (JSONException ex) {
                // 그대로 둔다
            }
            while (xs.length() > 200) xs.remove(0);
            e.putString("answers", xs.toString());
        }
        String day = today();
        boolean same = day.equals(p.getString("tallyDay", ""));
        int k = same ? p.getInt("tallyKnown", 0) : 0;
        int t = same ? p.getInt("tallyTotal", 0) : 0;
        e.putString("tallyDay", day).putInt("tallyKnown", k + (correct ? 1 : 0)).putInt("tallyTotal", t + 1);
        e.apply();
    }

    /** 앱이 읽어 간다. 비우는 것은 앱이 DB 에 넣은 뒤 dropAnswers 로 (12/27: 읽자마자 비우면 넣기 전에 앱이 꺼졌을 때 답이 사라졌다) */
    static synchronized String answers(Context c) {
        return prefs(c).getString("answers", "[]");
    }

    /** 앱이 DB 에 넣은 답만 뺀다. 그 사이에 위젯에서 새로 누른 답은 남긴다 (단어와 누른 때가 같은 것만 지움) */
    static synchronized void dropAnswers(Context c, String json) {
        SharedPreferences p = prefs(c);
        try {
            java.util.Set<String> done = new java.util.HashSet<>();
            JSONArray got = new JSONArray(json == null ? "[]" : json);
            for (int i = 0; i < got.length(); i++) {
                JSONObject o = got.optJSONObject(i);
                if (o != null) done.add(o.optString("id") + "|" + o.optLong("at"));
            }
            JSONArray xs = new JSONArray(p.getString("answers", "[]"));
            JSONArray left = new JSONArray();
            for (int i = 0; i < xs.length(); i++) {
                JSONObject o = xs.optJSONObject(i);
                if (o != null && !done.contains(o.optString("id") + "|" + o.optLong("at"))) left.put(o);
            }
            p.edit().putString("answers", left.toString()).apply();
        } catch (JSONException ex) {
            // 깨진 목록은 다시 읽을 수 없으니 비운다
            p.edit().remove("answers").apply();
        }
    }

    /** 단어 카드를 누르면: 뜻 보기 (뜻을 본 뒤엔 알았어 · 몰랐어로만 넘어간다) */
    static PendingIntent tap(Context c) {
        Intent tap = new Intent(c, DuoWidgetWord.class).setAction(DuoWidgetWord.ACTION_TAP);
        return PendingIntent.getBroadcast(c, 1, tap, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static PendingIntent answer(Context c, boolean known) {
        Intent i = new Intent(c, DuoWidgetWord.class).setAction(known ? DuoWidgetWord.ACTION_KNOW : DuoWidgetWord.ACTION_UNKNOWN);
        return PendingIntent.getBroadcast(c, known ? 2 : 3, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** 이 앱이 만든 단추라는 표시 (설치할 때 한 번 만드는 무작위 값). 다른 앱은 모른다 */
    static synchronized String screenKey(Context c) {
        SharedPreferences p = prefs(c);
        String k = p.getString("screenKey", "");
        if (k.isEmpty()) {
            k = java.util.UUID.randomUUID().toString();
            p.edit().putString("screenKey", k).apply();
        }
        return k;
    }

    /** 위젯을 누르면 앱 열기 */
    static PendingIntent openApp(Context c) {
        return openScreen(c, null);
    }

    /** 앱을 열고 바로 그 화면으로 (study · quick · reading · listen) */
    static PendingIntent openScreen(Context c, String screen) {
        Intent i = new Intent(c, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (screen != null) i.putExtra(EXTRA_SCREEN, screen).putExtra(EXTRA_KEY, screenKey(c));
        // A11: PendingIntent 는 extras 를 비교하지 않아, requestCode 가 겹치면 먼저 만든 단추도 나중 화면을 열었다
        // (예: radio-open:p-fv 와 radio-open:t-sap 가 둘 다 447). Android 10+ 는 Intent 의 identifier 로 화면마다 따로 둔다
        int code = 0;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) i.setIdentifier("screen:" + (screen == null ? "" : screen));
        else code = screen == null ? 0 : 10 + Math.floorMod(screen.hashCode(), 100000);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
