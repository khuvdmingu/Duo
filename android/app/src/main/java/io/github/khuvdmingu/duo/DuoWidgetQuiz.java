package io.github.khuvdmingu.duo;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 위젯 「뜻 고르기」 4x2 (12/9 저녁): 단어 하나에 뜻 두 개(맞는 뜻 · 같은 품사 다른 단어 뜻, 앱이 alt 로 보냄).
 * 고르면 맞는 보기는 초록, 잘못 고른 보기는 빨강, 친구 옆에 ✓ · ✕, 맞히면 콤보가 쌓인다.
 * 그다음 아무 보기나 누르면 다음 단어. 고른 결과는 단어 카드와 같은 목록에 넣어서
 * 앱이 열릴 때 틀린 단어를 오늘 복습 앞으로 당긴다 (WidgetData.recordQuiz → src/srs/widgetAnswers.ts).
 * 상태(몇 번째 · 골랐나 · 콤보 · 최고)는 단어 카드와 따로 둔다 (qIdx · qPick · qCombo · qBest)
 */
public class DuoWidgetQuiz extends AppWidgetProvider {
    static final String ACTION_A = "io.github.khuvdmingu.duo.WIDGET_QUIZ_A";
    static final String ACTION_B = "io.github.khuvdmingu.duo.WIDGET_QUIZ_B";
    static final String ACTION_NEXT = "io.github.khuvdmingu.duo.WIDGET_QUIZ_NEXT";
    static final int OK = 0xFF5FD08F;
    static final int NO = 0xFFE25555;

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        String a = intent.getAction();
        if (ACTION_A.equals(a)) pick(c, 0);
        else if (ACTION_B.equals(a)) pick(c, 1);
        else if (ACTION_NEXT.equals(a)) next(c);
        else return;
        // 단어 카드 위젯의 「오늘 N개 중 M개」도 같은 수로 (12/28)
        WidgetData.refreshQuiz(c);
        WidgetData.refreshWords(c);
    }

    /** 오답 뜻이 있는 단어만 */
    static List<JSONObject> words(JSONObject d) {
        List<JSONObject> out = new ArrayList<>();
        JSONArray ws = d.optJSONArray("words");
        if (ws == null) return out;
        for (int i = 0; i < ws.length(); i++) {
            JSONObject w = ws.optJSONObject(i);
            if (w != null && !w.optString("alt", "").isEmpty() && !WidgetData.shortKo(w).isEmpty()) out.add(w);
        }
        return out;
    }

    static JSONObject current(Context c, JSONObject d) {
        List<JSONObject> ws = words(d);
        if (ws.isEmpty()) return null;
        return ws.get(Math.floorMod(WidgetData.prefs(c).getInt("qIdx", 0), ws.size()));
    }

    /** 맞는 뜻이 왼쪽(0)인지 오른쪽(1)인지: 단어와 순번으로 정해서 다시 그려도 그대로 */
    static int side(Context c, JSONObject w) {
        return Math.floorMod(w.optString("id").hashCode() + WidgetData.prefs(c).getInt("qIdx", 0), 2);
    }

    // 잠금은 WidgetData 와 같이 쓴다 (12/28: 앱이 새 목록을 넣는 것과 겹치면 순번이 어긋날 수 있었다)
    static void pick(Context c, int choice) {
        synchronized (WidgetData.class) {
            pickLocked(c, choice);
        }
    }

    private static void pickLocked(Context c, int choice) {
        SharedPreferences p = WidgetData.prefs(c);
        if (p.getInt("qPick", -1) != -1) {
            next(c); // 이미 골랐으면 다음 단어로
            return;
        }
        JSONObject w = current(c, WidgetData.load(c));
        if (w == null) return;
        boolean correct = choice == side(c, w);
        WidgetData.recordQuiz(c, w.optString("id"), correct);
        int combo = correct ? p.getInt("qCombo", 0) + 1 : 0;
        p.edit().putInt("qPick", choice).putLong("qPickAt", System.currentTimeMillis()).putInt("qCombo", combo).putInt("qBest", Math.max(combo, p.getInt("qBest", 0))).apply();
    }

    static void next(Context c) {
        synchronized (WidgetData.class) {
            SharedPreferences p = WidgetData.prefs(c);
            // 빠르게 두 번 누르면 둘째 누름이 채점을 보기 전에 넘겼다 (12/28)
            if (WidgetData.tooSoon(p.getLong("qPickAt", 0))) return;
            p.edit().putInt("qIdx", p.getInt("qIdx", 0) + 1).putInt("qPick", -1).apply();
        }
    }

    /** 맞혔을 때 한 줄: 5 · 10 · 20연속엔 칭찬 한마디 (12/10) */
    static String comboLine(int combo) {
        if (combo >= 20 && combo % 10 == 0) return "✓ " + combo + "연속! 오늘 무적이에요";
        if (combo == 10) return "✓ 10연속! 오늘 감 좋아요";
        if (combo == 5) return "✓ 5연속! 손이 풀렸네요";
        if (combo >= 3) return "✓ " + combo + "연속! 누르면 다음 단어";
        return "✓ 맞아요! 누르면 다음 단어";
    }

    static PendingIntent send(Context c, String action, int code) {
        Intent i = new Intent(c, DuoWidgetQuiz.class).setAction(action);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        SharedPreferences p = WidgetData.prefs(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_quiz);
        WidgetData.bindCharacter(v, d);
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openApp(c));
        JSONObject w = current(c, d);
        // 12/11: Clawd 가 문제를 같이 푼다 — 고르기 전 「…?」, 맞히면 만세, 틀리면 「앗!」
        int pk = p.getInt("qPick", -1);
        WidgetData.bindMood(v, d, w == null ? 0 : pk == -1 ? R.id.w_cl_think : pk == side(c, w) ? R.id.w_cl_cheer : R.id.w_cl_oops);
        if (w == null) {
            v.setTextViewText(R.id.w_qlemma, "Duo");
            WidgetData.show(v, R.id.w_qpos, false);
            v.setTextViewText(R.id.w_qcombo, "");
            v.setTextViewText(R.id.w_qhint, "앱을 열면 뜻 고르기가 나와요");
            v.setTextViewText(R.id.w_qa_t, "—");
            v.setTextViewText(R.id.w_qb_t, "—");
            WidgetData.show(v, R.id.w_qmark, false);
            v.setOnClickPendingIntent(R.id.w_qa, WidgetData.openApp(c));
            v.setOnClickPendingIntent(R.id.w_qb, WidgetData.openApp(c));
            m.updateAppWidget(id, v);
            return;
        }
        String lemma = w.optString("lemma");
        String pos = w.optString("pos", "");
        String right = WidgetData.shortKo(w);
        String alt = w.optString("alt");
        int side = side(c, w);
        int picked = p.getInt("qPick", -1);
        int combo = p.getInt("qCombo", 0);
        int best = p.getInt("qBest", 0);
        v.setTextViewText(R.id.w_qlemma, lemma);
        v.setTextViewText(R.id.w_qpos, pos);
        WidgetData.show(v, R.id.w_qpos, !pos.isEmpty());
        v.setTextViewText(R.id.w_qcombo, combo >= 2 ? "🔥 콤보 " + combo : best >= 3 ? "최고 " + best : "");
        v.setTextViewText(R.id.w_qa_t, side == 0 ? right : alt);
        v.setTextViewText(R.id.w_qb_t, side == 0 ? alt : right);
        if (picked == -1) {
            int[] t = WidgetData.tallyNums(c);
            v.setTextViewText(R.id.w_qhint, t[1] > 0 ? "알맞은 뜻은? 오늘 " + t[1] + "개 중 " + t[0] + "개" : "알맞은 뜻을 골라요");
            v.setTextColor(R.id.w_qhint, WidgetData.MUTED);
            v.setInt(R.id.w_qa, "setBackgroundResource", R.drawable.widget_opt);
            v.setInt(R.id.w_qb, "setBackgroundResource", R.drawable.widget_opt);
            WidgetData.show(v, R.id.w_qmark, false);
            v.setOnClickPendingIntent(R.id.w_qa, send(c, ACTION_A, 30));
            v.setOnClickPendingIntent(R.id.w_qb, send(c, ACTION_B, 31));
        } else {
            boolean correct = picked == side;
            v.setInt(R.id.w_qa, "setBackgroundResource", side == 0 ? R.drawable.widget_opt_ok : picked == 0 ? R.drawable.widget_opt_no : R.drawable.widget_opt);
            v.setInt(R.id.w_qb, "setBackgroundResource", side == 1 ? R.drawable.widget_opt_ok : picked == 1 ? R.drawable.widget_opt_no : R.drawable.widget_opt);
            v.setTextViewText(R.id.w_qhint, correct ? comboLine(combo) : "✕ 정답은 「" + right + "」, 누르면 다음");
            v.setTextColor(R.id.w_qhint, correct ? OK : 0xFFF09595);
            v.setTextViewText(R.id.w_qmark, correct ? "✓" : "✕");
            v.setTextColor(R.id.w_qmark, correct ? OK : NO);
            WidgetData.show(v, R.id.w_qmark, true);
            PendingIntent nx = send(c, ACTION_NEXT, 32);
            v.setOnClickPendingIntent(R.id.w_qa, nx);
            v.setOnClickPendingIntent(R.id.w_qb, nx);
        }
        m.updateAppWidget(id, v);
    }
}
