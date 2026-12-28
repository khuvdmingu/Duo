package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import java.util.Calendar;
import org.json.JSONObject;

/**
 * 감각 위젯 「오늘의 단어」 포스터 4x2 (12/9 저녁): 결 있는 어두운 바탕 + 오른쪽 불꽃(날마다 세 색 중 하나) + 큰 색 단어 + 흰 알약.
 * 단어 카드와 같은 단어 · 같은 누름 상태 (prefs idx · revealed): 「뜻 보기」 → 뜻 + 「알았어」 「몰랐어」 → 다음 단어.
 * 누름은 DuoWidgetWord 가 받아서 refreshWords 로 이 위젯도 다시 그린다. 오른쪽 위 동그라미 = 듣기 바로 시작
 */
public class DuoWidgetPoster extends AppWidgetProvider {
    /** 불꽃 세 색, 갈래마다 살랑이는 움직이는 판 (scripts/widget-anim.py 가 widget_art_poster.xml 에서 만든다) */
    static final int[] ART = {R.layout.widget_art_poster_1, R.layout.widget_art_poster_2, R.layout.widget_art_poster_3};
    /** 불꽃 색에 맞춘 단어 색 (산호 · 분홍 · 민트) */
    static final int[] INK = {0xFFF08A6E, 0xFFFF8DC7, 0xFF7FE0B0};

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle o) {
        render(c, m, id);
    }

    static void render(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetData.load(c);
        int k = Calendar.getInstance().get(Calendar.DAY_OF_YEAR) % ART.length;
        RemoteViews v = new RemoteViews(c.getPackageName(), ART[k]);
        v.setTextColor(R.id.wa_word, INK[k]);
        // 글씨를 크게 쓰는 폰에서 아래 단추가 잘리지 않게 (12/28)
        WidgetData.capSp(c, v, R.id.wa_tag, 12);
        WidgetData.capSp(c, v, R.id.wa_word, 32);
        WidgetData.capSp(c, v, R.id.wa_mean, 15);
        WidgetData.capSp(c, v, R.id.wa_pill, 14);
        WidgetData.capSp(c, v, R.id.wa_pill2, 14);
        WidgetData.maxLines(v, R.id.wa_mean, WidgetData.fontScale(c) >= WidgetData.MAX_FONT ? 1 : 2);
        JSONObject w = WidgetData.currentWord(c, d);
        boolean revealed = w != null && WidgetData.prefs(c).getBoolean("revealed", false);
        if (w == null) {
            v.setTextViewText(R.id.wa_tag, "오늘의 단어");
            v.setTextViewText(R.id.wa_word, "Duo");
            v.setTextViewText(R.id.wa_mean, "앱을 열면 오늘의 단어가 나와요");
            v.setTextViewText(R.id.wa_pill, "앱 열기");
            WidgetData.show(v, R.id.wa_pill2, false);
            v.setOnClickPendingIntent(R.id.wa_pill, WidgetData.openApp(c));
        } else {
            String level = w.optString("level", "");
            String pos = w.optString("pos", "");
            StringBuilder tag = new StringBuilder("오늘의 단어");
            if (!level.isEmpty()) tag.append(", ").append(level);
            if (!pos.isEmpty()) tag.append(", ").append(pos);
            int[] t = WidgetData.tallyNums(c);
            if (t[1] > 0) tag.append("   알았어 ").append(t[0]).append("/").append(t[1]);
            v.setTextViewText(R.id.wa_tag, tag.toString());
            v.setTextViewText(R.id.wa_word, w.optString("lemma"));
            v.setTextViewText(R.id.wa_mean, revealed ? w.optString("ko") : "뜻을 떠올려 보세요");
            v.setTextColor(R.id.wa_mean, revealed ? 0xFFFFFFFF : 0x99FFFFFF);
            if (revealed) {
                v.setTextViewText(R.id.wa_pill, "알았어");
                v.setOnClickPendingIntent(R.id.wa_pill, WidgetData.answer(c, true));
                WidgetData.show(v, R.id.wa_pill2, true);
                v.setOnClickPendingIntent(R.id.wa_pill2, WidgetData.answer(c, false));
            } else {
                v.setTextViewText(R.id.wa_pill, "뜻 보기");
                v.setOnClickPendingIntent(R.id.wa_pill, WidgetData.tap(c));
                WidgetData.show(v, R.id.wa_pill2, false);
            }
        }
        v.setOnClickPendingIntent(R.id.wa_listen, WidgetData.openScreen(c, "listen-auto"));
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openApp(c));
        m.updateAppWidget(id, v);
    }
}
