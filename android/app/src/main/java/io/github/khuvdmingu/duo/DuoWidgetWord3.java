package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** 큰 위젯 「오늘의 단어 + 지문」 (4x3): 4x2 내용에 다음 지문 제목 카드(누르면 지문)를 더한다 */
public class DuoWidgetWord3 extends AppWidgetProvider {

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
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_word3);
        DuoWidgetWord.fill(c, v, d);
        String title = d.optString("readingTitle", "");
        v.setTextViewText(R.id.w_reading_title, title.isEmpty() ? "오늘의 재미있는 지문 읽기" : title);
        v.setTextViewText(R.id.w_reading_sub, d.optString("readingSub", "재미있는 지문"));
        v.setOnClickPendingIntent(R.id.w_reading3, WidgetData.openScreen(c, "reading"));
        fit(v, WidgetData.size(m, id, 340, 300));
        m.updateAppWidget(id, v);
    }

    /** 크기에 맞추기: 4x3 (약 340×300dp) 기준. 낮으면 지문 칸을 숨긴다 */
    static void fit(RemoteViews v, float[] s) {
        float k = WidgetData.scale(s, 340, 300, 0.8f, 1.35f);
        WidgetData.sp(v, R.id.w_streak, 16 * k);
        WidgetData.sp(v, R.id.w_best, 12 * k);
        WidgetData.sp(v, R.id.w_lemma, 32 * k);
        WidgetData.sp(v, R.id.w_pos, 12 * k);
        WidgetData.sp(v, R.id.w_meaning, 17 * k);
        WidgetData.sp(v, R.id.w_reading_title, 14 * k);
        WidgetData.sp(v, R.id.w_reading_sub, 11 * k);
        WidgetData.sp(v, R.id.w_start_label, 15 * k);
        WidgetData.show(v, R.id.w_reading3, s[1] >= 260);
        WidgetData.show(v, R.id.w_best, s[0] >= 320);
        WidgetData.characterBox(v, 84 * k, 70 * k);
        if (s[0] < 260) WidgetData.hideCharacter(v);
    }
}
