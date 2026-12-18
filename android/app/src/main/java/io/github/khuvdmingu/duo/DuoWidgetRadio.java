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
 * 라디오 위젯 (12/13): 이어 들을 AI 팟캐스트 회차의 썸네일 · 제목 · 들은 정도 + 조작 단추.
 * 12/13 2차 (사용자): 단추 ⏯ 재생/일시정지 · ⏪ 15초 뒤로 · ⏩ 30초 앞으로 · ⏹ 정지(자리 저장하고 멈춤) · ⏭ 다음 회차.
 * - 단추는 오른손 엄지 쪽(오른쪽)에 모으고 ⏯ 가 맨 오른쪽. 폭이 좁으면 정지 → 다음 → 15·30 순으로 숨기고 ⏯ 는 늘 남긴다.
 * - 높이가 2칸(110dp) 이상이면 두 줄(widget_radio_m: 위 정보, 아래 단추), 아니면 한 줄(widget_radio).
 * - 앱이 꺼져 있어도 재생 서비스(RadioService)로 바로: ⏯ · ⏭ · ⏹ 는 서비스로, ⏪ ⏩ 는 이 위젯이 받아서
 *   서비스가 있으면 넘기고 없으면 저장된 자리만 옮긴다 (알림이 깜빡이지 않게).
 * - ⏯ 그림 · 자리는 서비스가 잠금 화면 상태를 바꿀 때마다 다시 그린다 (RadioService.updateSession).
 * - 바탕을 누르면 그 회차 플레이어(radio-open:<id>). 이어 들을 회차가 없으면 「라디오」 입구(누르면 목록).
 */
public class DuoWidgetRadio extends AppWidgetProvider {
    static final String ACTION_SKIP = "io.github.khuvdmingu.duo.WIDGET_RADIO_SKIP";
    static final String EXTRA_SEC = "sec";

    // 썸네일은 다시 그릴 때마다 풀지 않게 하나만 붙잡아 둔다
    private static String artKey = "";
    private static Bitmap artBmp;

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) {
        render(c, m, id);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        if (!ACTION_SKIP.equals(intent.getAction())) return;
        int d = intent.getIntExtra(EXTRA_SEC, 0);
        if (d == 0) return;
        if (RadioService.live != null) {
            try {
                c.startService(new Intent(c, RadioService.class).setAction(d < 0 ? RadioService.ACT_BACK : RadioService.ACT_FWD));
                return;
            } catch (Exception ignored) {
                // 서비스가 막 끝났으면 아래로
            }
        }
        RadioService.nudgeSaved(c, d);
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

    private static PendingIntent service(Context c, String act, int code) {
        Intent t = new Intent(c, RadioService.class).setAction(act);
        return PendingIntent.getForegroundService(c, code, t, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static PendingIntent skip(Context c, int sec, int code) {
        Intent t = new Intent(c, DuoWidgetRadio.class).setAction(ACTION_SKIP).putExtra(EXTRA_SEC, sec);
        return PendingIntent.getBroadcast(c, code, t, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static Bitmap art(Context c, String asset) {
        if (asset == null || asset.isEmpty()) return null;
        if (asset.equals(artKey) && artBmp != null) return artBmp;
        Bitmap b = rounded(RadioService.loadArt(c, asset, 192), 28);
        artKey = asset;
        artBmp = b;
        return b;
    }

    static void render(Context c, AppWidgetManager m, int wid) {
        JSONObject w = RadioService.widgetData(c);
        float[] size = WidgetData.size(m, wid, 340, 72);
        float wd = size[0];
        boolean two = size[1] >= 110;
        RemoteViews v = new RemoteViews(c.getPackageName(), two ? R.layout.widget_radio_m : R.layout.widget_radio);

        String eid = w.optString("id", "");
        boolean has = !eid.isEmpty();
        boolean alive = RadioService.live != null;
        boolean here = alive && has && eid.equals(RadioService.curId);
        boolean playing = here && RadioService.playing;

        // 폭에 맞춰 단추 고르기 (⏯ 는 늘). 정지는 트는 중(서비스가 있을 때)에만 뜻이 있어 그때만
        boolean backFwd, next, stop, text, artOn;
        if (two) {
            backFwd = has && wd >= 150;
            next = has && wd >= 210;
            stop = here && wd >= 260;
            text = true;
            artOn = wd >= 150;
        } else {
            float left = wd - 16 - 54; // 안쪽 여백 · ⏯
            backFwd = has && wd >= 200;
            if (backFwd) left -= 80;
            next = has && wd >= 250;
            if (next) left -= 40;
            stop = here && wd >= 290;
            if (stop) left -= 40;
            text = left >= 64;
            // 썸네일은 글이 넉넉할 때만 (글 110 + 썸네일 58)
            artOn = text ? left >= 168 : left >= 58;
        }
        v.setViewVisibility(R.id.w_radio_back, backFwd ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_radio_fwd, backFwd ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_radio_next, next ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_radio_stop, stop ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_radio_text, text ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_radio_art, artOn ? View.VISIBLE : View.GONE);

        if (has) {
            double pos = here ? RadioService.curPos : w.optDouble("pos", 0);
            double dur = here && RadioService.curDur > 0 ? RadioService.curDur : w.optDouble("dur", 0);
            String cat = w.optString("cat", w.optString("sub", "")).replace(RadioService.SUB_TAIL, "");
            v.setTextViewText(R.id.w_radio_sub, (playing ? "▶ 듣는 중" : here ? "멈춤" : "이어서 듣기") + (cat.isEmpty() ? "" : " · " + cat));
            v.setTextViewText(R.id.w_radio_title, w.optString("title", "라디오"));
            String left = dur > 0 ? " · " + Math.max(1, Math.round((dur - pos) / 60)) + "분 남음" : "";
            // 음성을 받는 중이면 (안 받은 회차를 위젯으로 틀 때) 그 % 를
            if (here && RadioService.fetchRatio >= 0) v.setTextViewText(R.id.w_radio_time, "음성을 받는 중 " + Math.round(RadioService.fetchRatio * 100) + "%");
            else v.setTextViewText(R.id.w_radio_time, clock(pos) + (dur > 0 ? " / " + clock(dur) : "") + left);
            v.setViewVisibility(R.id.w_radio_progress, View.VISIBLE);
            v.setProgressBar(R.id.w_radio_progress, 1000, dur > 0 ? (int) Math.min(1000, pos / dur * 1000) : 0, false);
            Bitmap b = artOn ? art(c, w.optString("thumb", "")) : null;
            if (b != null) v.setImageViewBitmap(R.id.w_radio_thumb, b);
            v.setViewVisibility(R.id.w_radio_thumb, b != null ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.w_radio_icon, b != null ? View.GONE : View.VISIBLE);
            v.setImageViewResource(R.id.w_radio_play_icon, playing ? R.drawable.ic_w_pause : R.drawable.ic_w_play);
            v.setContentDescription(R.id.w_radio_play, playing ? "일시정지" : "이어 듣기");
            v.setOnClickPendingIntent(R.id.w_radio_play, service(c, RadioService.ACT_TOGGLE, 7301));
            v.setOnClickPendingIntent(R.id.w_radio_back, skip(c, -RadioService.BACK_SEC, 7302));
            v.setOnClickPendingIntent(R.id.w_radio_fwd, skip(c, RadioService.FWD_SEC, 7303));
            v.setOnClickPendingIntent(R.id.w_radio_next, service(c, RadioService.ACT_NEXT, 7304));
            v.setOnClickPendingIntent(R.id.w_radio_stop, service(c, RadioService.ACT_DISMISS, 7305));
            v.setOnClickPendingIntent(R.id.w_root, WidgetData.openScreen(c, "radio-open:" + eid));
        } else {
            int count = w.optInt("count", 0);
            String nextTitle = w.optString("next", "");
            v.setTextViewText(R.id.w_radio_sub, count > 0 ? "라디오 · AI 팟캐스트 " + count + "편" : "라디오");
            v.setTextViewText(R.id.w_radio_title, nextTitle.isEmpty() ? "출퇴근길에 듣는 영어 라디오" : nextTitle);
            v.setTextViewText(R.id.w_radio_time, nextTitle.isEmpty() ? "앱을 열면 회차가 보여요" : "다음에 들을 회차");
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
