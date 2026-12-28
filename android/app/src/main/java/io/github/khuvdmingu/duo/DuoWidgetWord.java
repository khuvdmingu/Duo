package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import org.json.JSONObject;

/**
 * 위젯 「단어 카드」 (12/9 다시 짜기): 예전 「단어 한 줄」(4x1) · 「오늘의 단어」(4x2) · 「오늘의 단어 + 지문」(4x3)을 하나로.
 * 높이마다 모양이 바뀐다: 4x1 widget_word_s · 4x2 widget_word · 4x3 widget_word_l (예문 칸).
 * 단어를 보고 뜻을 떠올린 뒤 누르면 뜻이 나오고, ✕ 몰랐어 · ✓ 알았어를 고르면 다음 단어 (인출 연습).
 * 고른 것은 앱을 열 때 가져가서, 몰랐던 단어는 오늘 복습 앞으로 간다 (WidgetData.recordAnswer → src/srs/widgetAnswers.ts).
 * 「한눈에」 위젯도 같은 단어 · 같은 누름 상태를 쓴다.
 */
public class DuoWidgetWord extends AppWidgetProvider {
    static final String ACTION_TAP = "io.github.khuvdmingu.duo.WIDGET_WORD_TAP";
    static final String ACTION_KNOW = "io.github.khuvdmingu.duo.WIDGET_WORD_KNOW";
    static final String ACTION_UNKNOWN = "io.github.khuvdmingu.duo.WIDGET_WORD_UNKNOWN";
    static final int S = 0, M = 1, L = 2, Q = 3;
    static final int[] LAYOUT = {R.layout.widget_word_s, R.layout.widget_word, R.layout.widget_word_l, R.layout.widget_word_q};

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        String a = intent.getAction();
        if (ACTION_TAP.equals(a)) {
            // 뜻 보기. 뜻을 본 뒤엔 알았어 · 몰랐어로만 넘어간다 (떠올린 결과를 꼭 남기게)
            SharedPreferences p = WidgetData.prefs(c);
            // 답 단추 자리에 다음 단어의 「뜻 보기」가 떠서, 두 번 누르면 떠올리기 전에 뜻이 열렸다 (12/28)
            if (p.getBoolean("revealed", false) || WidgetData.tooSoon(p.getLong("cardAt", 0))) return;
            p.edit().putBoolean("revealed", true).putLong("cardAt", System.currentTimeMillis()).apply();
            WidgetData.refreshWords(c);
        } else if (ACTION_KNOW.equals(a) || ACTION_UNKNOWN.equals(a)) {
            if (!WidgetData.recordAnswer(c, ACTION_KNOW.equals(a))) return;
            WidgetData.refreshWords(c);
            WidgetData.refreshQuiz(c); // 「오늘 N개 중 M개」를 같은 수로 (12/28)
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle o) {
        render(c, m, id); // 크기를 바꾸면 그 크기 모양으로
    }

    /** 높이 110dp(2칸) · 250dp(3칸) 기준. 좁고(4칸 미만) 2칸 넘게 높으면 정사각 카드 (12/9 저녁, DuoWidgetWordSq 기본) */
    static int variant(float[] s) {
        if (s[1] < 110) return S;
        if (s[0] < 250) return Q;
        return s[1] < 250 ? M : L;
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        float[] s = WidgetData.size(m, id, 340, 190);
        int var = variant(s);
        RemoteViews v = new RemoteViews(c.getPackageName(), LAYOUT[var]);
        int f = var == S ? WidgetData.CARD_HINT : var == Q ? 0 : var == M ? WidgetData.CARD_REVEAL : WidgetData.CARD_REVEAL | WidgetData.CARD_EX | WidgetData.CARD_EXKO;
        WidgetData.bindCard(c, v, d, f);
        if (var == Q) {
            v.setTextViewText(R.id.w_tally, WidgetData.tallyShort(c));
            // 12/11: 뜻 보기 전엔 Clawd 가 「…?」 생각, 뜻을 본 뒤엔 만세 (scripts/widget-clawd.py think · cheer)
            boolean revealed = WidgetData.prefs(c).getBoolean("revealed", false);
            // 글씨를 크게 쓰는 폰에서 답 단추가 잘리지 않게 (12/28)
            WidgetData.capSp(c, v, R.id.w_lemma, 24);
            WidgetData.capSp(c, v, R.id.w_meaning, 13);
            WidgetData.capSp(c, v, R.id.w_tally, 11);
            WidgetData.capSp(c, v, R.id.w_pos, 11);
            WidgetData.maxLines(v, R.id.w_meaning, WidgetData.fontScale(c) >= WidgetData.MAX_FONT ? 1 : 2);
            // 숨긴 쪽은 넘김도 세운다 (Duet A1, 12/24 QA X6)
            WidgetData.scene(v, R.id.w_cl_think, !revealed);
            WidgetData.scene(v, R.id.w_cl_cheer, revealed);
        }
        if (var == M || var == L) {
            WidgetData.bindCharacter(v, d);
            // 12/11: 4x2 · 4x3 도 정사각과 같이 뜻 보기 전 「…?」, 뜻 본 뒤 만세 (예전엔 낮잠 장면이라 거의 자고만 있었다)
            WidgetData.bindMood(v, d, WidgetData.prefs(c).getBoolean("revealed", false) ? R.id.w_cl_cheer : R.id.w_cl_think);
            v.setTextViewText(R.id.w_streak, WidgetData.streakText(d, false));
            v.setTextViewText(R.id.w_tally, WidgetData.tally(c));
            if (s[0] < 260) WidgetData.hideCharacter(v);
        }
        if (var == L) v.setTextViewText(R.id.w_foot, WidgetData.foot(c));
        // 단어 칸 밖(가장자리)을 누르면 앱
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openApp(c));
        m.updateAppWidget(id, v);
    }
}
