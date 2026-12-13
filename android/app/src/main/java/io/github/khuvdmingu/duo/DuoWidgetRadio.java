package io.github.khuvdmingu.duo;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

/**
 * 라디오 위젯 (12/13, 4x1 · 늘리면 2줄 제목): 이어 들을 AI 팟캐스트 회차의 썸네일 · 제목 · 들은 정도.
 * - 바탕을 누르면 앱이 그 회차 플레이어로 열린다 (radio-open:<id>, 앱이 그 자리를 보여 줌).
 * - ▶ 는 앱을 열지 않고 재생 서비스가 그 자리부터 바로 튼다 (RadioService.ACT_TOGGLE). 트는 중이면 ❚❚.
 * - 이어 들을 회차가 없으면 「라디오」 입구: 회차 수 · 다음 회차, 누르면 라디오 목록.
 * 자료: 앱이 RadioPlayer.widget 으로 넘긴 JSON(prefs duo_radio 의 widget) + 트는 동안은 서비스의 지금 자리.
 */
public class DuoWidgetRadio extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) {
        render(c, m, id);
    }

    static void refresh(Context c) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidgetRadio.class))) render(c, m, id);
        } catch (Exception ignored) {
            // 위젯이 없으면 그만
        }
    }

    static String clock(double sec) {
        long s = Math.max(0, Math.round(sec));
        long h = s / 3600;
        long m = (s % 3600) / 60;
        long r = s % 60;
        return h > 0 ? String.format(java.util.Locale.US, "%d:%02d:%02d", h, m, r) : String.format(java.util.Locale.US, "%d:%02d", m, r);
    }

    static void render(Context c, AppWidgetManager m, int wid) {
        JSONObject w = RadioService.widgetData(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_radio);
        float[] size = WidgetData.size(m, wid, 340, 72);
        // 2칸 높이면 제목을 두 줄까지
        v.setInt(R.id.w_radio_title, "setMaxLines", size[1] >= 110 ? 2 : 1);

        String eid = w.optString("id", "");
        if (!eid.isEmpty()) {
            boolean here = RadioService.live != null && eid.equals(RadioService.curId);
            boolean playing = here && RadioService.playing;
            double pos = here ? RadioService.curPos : w.optDouble("pos", 0);
            double dur = here && RadioService.curDur > 0 ? RadioService.curDur : w.optDouble("dur", 0);
            String cat = w.optString("cat", w.optString("sub", ""));
            v.setTextViewText(R.id.w_radio_sub, (playing ? "▶ 듣는 중" : "이어서 듣기") + (cat.isEmpty() ? "" : " · " + cat));
            v.setTextViewText(R.id.w_radio_title, w.optString("title", "라디오"));
            String left = dur > 0 ? " · " + Math.max(1, Math.round((dur - pos) / 60)) + "분 남음" : "";
            v.setTextViewText(R.id.w_radio_time, clock(pos) + (dur > 0 ? " / " + clock(dur) : "") + left);
            v.setViewVisibility(R.id.w_radio_progress, View.VISIBLE);
            v.setProgressBar(R.id.w_radio_progress, 1000, dur > 0 ? (int) Math.min(1000, pos / dur * 1000) : 0, false);
            Bitmap b = rounded(RadioService.loadArt(c, w.optString("thumb", ""), 192), 28);
            if (b != null) v.setImageViewBitmap(R.id.w_radio_thumb, b);
            v.setViewVisibility(R.id.w_radio_thumb, b != null ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.w_radio_icon, b != null ? View.GONE : View.VISIBLE);
            v.setImageViewResource(R.id.w_radio_play_icon, playing ? R.drawable.ic_w_pause : R.drawable.ic_w_play);
            v.setContentDescription(R.id.w_radio_play, playing ? "멈춤" : "이어 듣기");
            Intent t = new Intent(c, RadioService.class).setAction(RadioService.ACT_TOGGLE);
            v.setOnClickPendingIntent(R.id.w_radio_play, PendingIntent.getForegroundService(c, 7301, t, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
            v.setOnClickPendingIntent(R.id.w_root, WidgetData.openScreen(c, "radio-open:" + eid));
        } else {
            int count = w.optInt("count", 0);
            String next = w.optString("next", "");
            v.setTextViewText(R.id.w_radio_sub, count > 0 ? "라디오 · AI 팟캐스트 " + count + "편" : "라디오");
            v.setTextViewText(R.id.w_radio_title, next.isEmpty() ? "출퇴근길에 듣는 영어 라디오" : next);
            v.setTextViewText(R.id.w_radio_time, next.isEmpty() ? "앱을 열면 회차가 보여요" : "다음에 들을 회차");
            v.setViewVisibility(R.id.w_radio_progress, View.GONE);
            v.setViewVisibility(R.id.w_radio_thumb, View.GONE);
            v.setViewVisibility(R.id.w_radio_icon, View.VISIBLE);
            v.setImageViewResource(R.id.w_radio_play_icon, R.drawable.ic_w_play);
            v.setContentDescription(R.id.w_radio_play, "라디오 열기");
            v.setOnClickPendingIntent(R.id.w_radio_play, WidgetData.openScreen(c, "radio"));
            v.setOnClickPendingIntent(R.id.w_root, WidgetData.openScreen(c, "radio"));
        }
        m.updateAppWidget(wid, v);
    }

    /** 둥근 모서리 썸네일 (위젯 ImageView 는 모서리를 못 자르는 런처가 있어 그림을 직접 깎는다) */
    static Bitmap rounded(Bitmap src, float radiusPx) {
        if (src == null) return null;
        try {
            Bitmap out = Bitmap.createBitmap(src.getWidth(), src.getHeight(), Bitmap.Config.ARGB_8888);
            Canvas cv = new Canvas(out);
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            p.setShader(new BitmapShader(src, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
            cv.drawRoundRect(new RectF(0, 0, src.getWidth(), src.getHeight()), radiusPx, radiusPx, p);
            return out;
        } catch (Exception e) {
            return src;
        }
    }
}
