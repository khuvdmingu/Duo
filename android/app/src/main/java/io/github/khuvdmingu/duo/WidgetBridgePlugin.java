package io.github.khuvdmingu.duo;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 웹 쪽(src/native/widget.ts)에서 위젯에 보여 줄 데이터를 넘겨받는 다리.
 * MainActivity 에서 registerPlugin 으로 등록한다.
 */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        String json = call.getString("json");
        if (json == null) {
            call.reject("json이 없습니다");
            return;
        }
        WidgetData.save(getContext(), json);
        WidgetData.refreshAll(getContext());
        call.resolve();
    }

    /**
     * 앱 아이콘 바꾸기: 아래 all 중 하나의 별칭(activity-alias)만 켠다.
     * 새 것을 먼저 켜고 나머지를 끈다 (아이콘이 잠깐도 없지 않게). 앱은 끄지 않는다.
     */
    @PluginMethod
    public void setIcon(PluginCall call) {
        String name = call.getString("name", "kiwi1");
        String[] all = {
            "clawd1", "clawd4", "clawd5", "clawd6", "clawd7", "clawd8", "clawd9", "clawd10", "clawd11", "clawd12", "clawd13", "clawd14",
            "kiwi1", "kiwi4", "kiwi5", "kiwi6", "kiwi7", "kiwi8", "kiwi9", "kiwi10",
            "letter1", "letter2", "letter3", "letter4"
        };
        PackageManager pm = getContext().getPackageManager();
        String pkg = getContext().getPackageName();
        boolean known = false;
        for (String n : all) if (n.equals(name)) known = true;
        if (!known) {
            call.reject("모르는 아이콘: " + name);
            return;
        }
        pm.setComponentEnabledSetting(alias(pkg, name), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
        // 켜져 있던 것만 끈다: 끌 때마다 홈 화면이 아이콘 목록을 다시 읽어서, 24종을 다 끄면 그만큼 느리다.
        // 한 번도 안 건드린 별칭(DEFAULT)은 AndroidManifest 대로 kiwi1 만 켜져 있다
        for (String n : all) {
            if (n.equals(name)) continue;
            ComponentName c = alias(pkg, n);
            int st = pm.getComponentEnabledSetting(c);
            boolean on = st == PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                || (st == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && n.equals("kiwi1"));
            if (on) pm.setComponentEnabledSetting(c, PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        }
        call.resolve();
    }

    private static ComponentName alias(String pkg, String name) {
        // kiwi1 → io.github.khuvdmingu.duo.IconKiwi1
        String cls = "Icon" + Character.toUpperCase(name.charAt(0)) + name.substring(1);
        return new ComponentName(pkg, "io.github.khuvdmingu.duo." + cls);
    }

    /** 앱에서 놓을 수 있는 위젯 (이름, 화면). 이름은 src/features/tour/widgetList.ts 와 같다 */
    private static final Object[][] WIDGETS = {
        {"small", DuoWidgetSmall.class},
        {"today2", DuoWidgetToday2.class},
        {"big", DuoWidgetBig.class},
        {"word", DuoWidgetWord.class},
        {"wordsq", DuoWidgetWordSq.class},
        {"quiz", DuoWidgetQuiz.class},
        {"poster", DuoWidgetPoster.class},
        {"listen", DuoWidgetListen.class},
        {"radio", DuoWidgetRadio.class},
        {"streak", DuoWidgetStreakArt.class},
        {"friend", DuoWidgetFriend.class},
        {"rank", DuoWidgetRank.class},
        {"dday", DuoWidgetDday.class},
        {"routine", DuoWidgetRoutine.class},
    };

    /** 폰 홈 화면에 놓인 위젯 수와, 이 폰 홈 화면이 앱에서 놓기를 받아 주는지 (12/22) */
    @PluginMethod
    public void widgetCounts(PluginCall call) {
        Context ctx = getContext();
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        JSObject counts = new JSObject();
        for (Object[] w : WIDGETS) {
            int[] ids = m == null ? null : m.getAppWidgetIds(new ComponentName(ctx, (Class<?>) w[1]));
            counts.put((String) w[0], ids == null ? 0 : ids.length);
        }
        JSObject r = new JSObject();
        r.put("canPin", m != null && m.isRequestPinAppWidgetSupported());
        r.put("counts", counts);
        call.resolve(r);
    }

    /**
     * 「홈 화면에 놓기」: 폰(홈 화면 앱)이 놓을지 묻는 창을 띄운다 (안드로이드 8+, 이 앱 최소 버전).
     * asked 는 창을 띄웠다는 뜻이고, 정말 놓았는지는 widgetCounts 로 다시 본다.
     */
    @PluginMethod
    public void pinWidget(PluginCall call) {
        String name = call.getString("name", "");
        Class<?> cls = null;
        for (Object[] w : WIDGETS) if (w[0].equals(name)) cls = (Class<?>) w[1];
        if (cls == null) {
            call.reject("모르는 위젯: " + name);
            return;
        }
        Context ctx = getContext();
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        JSObject r = new JSObject();
        try {
            r.put("asked", m != null && m.isRequestPinAppWidgetSupported() && m.requestPinAppWidget(new ComponentName(ctx, cls), null, null));
        } catch (IllegalStateException e) {
            // 앱이 화면에 없을 때 부르면 난다 (단추를 누르자마자 나간 경우)
            r.put("asked", false);
        }
        call.resolve(r);
    }

    /** 일부만 바꾸기 (듣기 진행·빠르기·배경음악). 바뀐 값은 듣기 위젯만 다시 그린다 */
    @PluginMethod
    public void patch(PluginCall call) {
        String json = call.getString("json");
        if (json == null) {
            call.reject("json이 없습니다");
            return;
        }
        WidgetData.patch(getContext(), json);
        // 연속이 오면 한 판을 끝낸 것이라 모든 위젯을, 아니면 듣기 위젯만 (12/25)
        if (json.contains("\"streak\"")) WidgetData.refreshAll(getContext());
        else WidgetData.refreshListen(getContext());
        call.resolve();
    }

    /** 위젯에서 바꾼 빠르기·배경음악 (바꾼 때와 함께) */
    @PluginMethod
    public void controls(PluginCall call) {
        android.content.SharedPreferences p = WidgetData.prefs(getContext());
        JSObject r = new JSObject();
        r.put("speed", (double) p.getFloat("listenSpeed", 1f));
        r.put("speedAt", p.getLong("listenSpeedAt", 0));
        r.put("bgmOn", p.getBoolean("bgmOn", true));
        r.put("bgmAt", p.getLong("bgmAt", 0));
        call.resolve(r);
    }

    /** 위젯 단어 카드에서 고른 알았어 · 몰랐어를 읽어 간다 (12/9). 앱이 DB 에 넣은 뒤 dropAnswers 로 뺀다 (12/27) */
    @PluginMethod
    public void answers(PluginCall call) {
        JSObject r = new JSObject();
        r.put("json", WidgetData.answers(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void dropAnswers(PluginCall call) {
        WidgetData.dropAnswers(getContext(), call.getString("json", "[]"));
        call.resolve();
    }

    /** 위젯에서 누른 화면을 한 번 꺼내 간다 (없으면 빈 값) */
    @PluginMethod
    public void takeScreen(PluginCall call) {
        android.content.SharedPreferences p = WidgetData.prefs(getContext());
        // 준비되기 전에 닫은 앱을 나중에 열었을 때, 그때 누른 듣기가 저절로 시작되지 않게 2분이 지난 것은 버린다 (12/28)
        long dt = System.currentTimeMillis() - p.getLong("screenAt", 0);
        String s = dt >= 0 && dt < 120_000 ? p.getString("screen", "") : "";
        p.edit().remove("screen").remove("screenAt").apply();
        JSObject r = new JSObject();
        r.put("screen", s);
        call.resolve(r);
    }
}
