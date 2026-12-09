package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/**
 * 감각 위젯 「연속 학습」 2x2 (12/9 저녁): 그라데이션 바탕 + 큰 숫자 + 아래에서 빼꼼한 큰 친구.
 * 바탕: 오늘 공부함 = 노을, 아직 = 모브, 저녁까지 공부 전 = 밤(친구 어둡게 + 「배고파요」 + z z), 연속 0일 = 잿빛.
 * 친구는 고른 캐릭터 (키위 그림 아니면 픽셀 Clawd)이고 움직인다 (12/9 저녁, 프레임은 scripts/widget-anim.py). 누르면 지금 할 일로
 */
public class DuoWidgetStreakArt extends AppWidgetProvider {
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
        int n = d.optInt("streak", 0);
        boolean hungry = DuoWidgetFriend.hungry(d);
        boolean studied = WidgetData.studiedToday(d);
        // 키위 · Clawd 중 하나 (bindCharacter 와 같은 규칙: 키위가 아니면 픽셀 친구, 「둘 다」면 날마다 번갈아)
        String ch = d.optString("character", "kiwi");
        boolean clawd = !"kiwi".equals(ch) && (!"both".equals(ch) || (System.currentTimeMillis() / 86400000L) % 2 == 1);
        // 움직이는 판 넷 중 하나 (scripts/widget-anim.py): 깨어 있음 = 숨쉬기 · 깜빡 · 끄덕(키위) / 손 흔들기(Clawd), 잘 때 = 눈 감고 느린 숨 + z z
        int layout = clawd ? (hungry ? R.layout.widget_art_streak_clawd_z : R.layout.widget_art_streak_clawd) : (hungry ? R.layout.widget_art_streak_kiwi_z : R.layout.widget_art_streak_kiwi);
        RemoteViews v = new RemoteViews(c.getPackageName(), layout);
        int bg = hungry ? R.drawable.wa_streak_night : studied ? R.drawable.wa_streak_warm : n <= 0 ? R.drawable.wa_streak_zero : R.drawable.wa_streak_calm;
        v.setImageViewResource(R.id.wa_bg, bg);
        v.setTextViewText(R.id.wa_label, !WidgetData.ready(d) ? "앱을 열어 주세요" : WidgetData.streakAtRisk(d) ? "오늘 몫 채우면 " + (n + 1) + "일째" : hungry ? "연속 학습 · " + WidgetData.hungryLine(false) : studied && d.optBoolean("doneToday", false) ? "연속 학습 ✓" : "연속 학습");
        v.setTextViewText(R.id.wa_num, String.valueOf(Math.max(0, n)));
        v.setOnClickPendingIntent(R.id.w_root, WidgetData.openScreen(c, WidgetData.ctaScreen(d)));
        m.updateAppWidget(id, v);
    }
}
