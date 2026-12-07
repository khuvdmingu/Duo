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

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle o) {
        render(c, m, id); // 크기를 바꾸면 다시 맞춘다
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_word);
        fill(c, v, d);
        v.setOnClickPendingIntent(R.id.w_reading, WidgetData.openScreen(c, "reading"));
        fit(v, WidgetData.size(m, id, 340, 190));
        m.updateAppWidget(id, v);
    }

    /** 크기에 맞추기: 4x2 (약 340×190dp) 기준 */
    static void fit(RemoteViews v, float[] s) {
        float k = WidgetData.scale(s, 340, 190, 0.8f, 1.35f);
        WidgetData.sp(v, R.id.w_streak, 16 * k);
        WidgetData.sp(v, R.id.w_best, 12 * k);
        WidgetData.sp(v, R.id.w_lemma, 30 * k);
        WidgetData.sp(v, R.id.w_pos, 12 * k);
        WidgetData.sp(v, R.id.w_meaning, 16 * k);
        WidgetData.show(v, R.id.w_best, s[0] >= 320);
        WidgetData.maxLines(v, R.id.w_meaning, s[1] >= 170 ? 2 : 1);
        WidgetData.characterBox(v, 68 * k, 56 * k);
        if (s[0] < 260) WidgetData.hideCharacter(v);
    }

    /** 4x2·4x3 같이: 캐릭터·단어·연속 학습·학습 단추·듣기 단추 */
    static void fill(Context c, RemoteViews v, JSONObject d) {
        WidgetData.bindCharacter(v, d);
        WidgetData.bindWord(c, v, d, false);
        int streak = d.optInt("streak", 0);
        int best = d.optInt("best", 0);
        int due = d.optInt("due", 0);
        int overdue = d.optInt("overdue", 0);
        int fresh = d.optInt("newLeft", 0);
        v.setTextViewText(R.id.w_streak, streak > 0 ? "🔥 " + streak + "일 연속" : "🔥 오늘 시작해요");
        v.setTextViewText(R.id.w_best, best > streak ? "최고 " + best + "일" : "");
        String label;
        if (due + fresh == 0) label = d.optBoolean("doneToday", false) ? "오늘 몫 끝! 조금 더 하기" : "학습 시작";
        else if (overdue > 0) label = "밀린 복습 " + overdue + " · 새 단어 " + fresh;
        else label = "복습 " + due + " · 새 단어 " + fresh;
        v.setTextViewText(R.id.w_start_label, label);
        v.setOnClickPendingIntent(R.id.w_wordbox, WidgetData.tap(c));
        v.setOnClickPendingIntent(R.id.w_open, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_kiwi, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_clawd, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_start, WidgetData.openScreen(c, "study"));
        v.setOnClickPendingIntent(R.id.w_listen, WidgetData.openScreen(c, "listen-auto"));
    }
}
