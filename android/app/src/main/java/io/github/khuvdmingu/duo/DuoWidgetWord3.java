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

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_word3);
        DuoWidgetWord.fill(c, v, d);
        String title = d.optString("readingTitle", "");
        v.setTextViewText(R.id.w_reading_title, title.isEmpty() ? "오늘의 재미있는 지문 읽기" : title);
        v.setTextViewText(R.id.w_reading_sub, d.optString("readingSub", "재미있는 지문"));
        v.setOnClickPendingIntent(R.id.w_reading3, WidgetData.openScreen(c, "reading"));
        m.updateAppWidget(id, v);
    }
}
