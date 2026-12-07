package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** 한 줄 위젯 「단어 한 줄」 (4x1): 걷는 키위 · 단어·품사·뜻(누르면 뜻 → 다음) · 연속 학습일 */
public class DuoWidgetLine extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle o) {
        render(c, m, id); // 크기를 바꾸면 다시 맞춘다
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_line);
        WidgetData.bindCharacter(v, d);
        WidgetData.bindWord(c, v, d, false);
        v.setTextViewText(R.id.w_streak, "🔥 " + d.optInt("streak", 0));
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openApp(c));
        v.setOnClickPendingIntent(R.id.w_wordbox, WidgetData.tap(c));
        fit(v, WidgetData.size(m, id, 340, 72));
        m.updateAppWidget(id, v);
    }

    /** 크기에 맞추기: 4x1 (약 340×72dp) 기준. 좁으면 연속 → 캐릭터 순으로 숨긴다 */
    static void fit(RemoteViews v, float[] s) {
        float k = WidgetData.scale(s, 340, 72, 0.85f, 1.5f);
        WidgetData.sp(v, R.id.w_lemma, 20 * k);
        WidgetData.sp(v, R.id.w_pos, 11 * k);
        WidgetData.sp(v, R.id.w_meaning, 14 * k);
        WidgetData.sp(v, R.id.w_streak, 13 * k);
        WidgetData.show(v, R.id.w_streak, s[0] >= 300);
        WidgetData.characterBox(v, 48 * k, Math.min(40 * k, s[1] - 12));
        if (s[0] < 250) WidgetData.hideCharacter(v);
    }
}
