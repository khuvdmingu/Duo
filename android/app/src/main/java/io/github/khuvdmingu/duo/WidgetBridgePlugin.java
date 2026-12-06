package io.github.khuvdmingu.duo;

import android.content.ComponentName;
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
            call.reject("json 이 없습니다");
            return;
        }
        WidgetData.save(getContext(), json);
        WidgetData.refreshAll(getContext());
        call.resolve();
    }

    /**
     * 앱 아이콘 바꾸기: kiwi1 · kiwi4 · clawd1 · clawd4 중 하나의 별칭(activity-alias)만 켠다.
     * 새 것을 먼저 켜고 나머지를 끈다 (아이콘이 잠깐도 없지 않게). 앱은 끄지 않는다.
     */
    @PluginMethod
    public void setIcon(PluginCall call) {
        String name = call.getString("name", "kiwi1");
        String[] all = {"kiwi1", "kiwi4", "clawd1", "clawd4"};
        PackageManager pm = getContext().getPackageManager();
        String pkg = getContext().getPackageName();
        boolean known = false;
        for (String n : all) if (n.equals(name)) known = true;
        if (!known) {
            call.reject("모르는 아이콘: " + name);
            return;
        }
        pm.setComponentEnabledSetting(alias(pkg, name), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
        for (String n : all) {
            if (!n.equals(name)) pm.setComponentEnabledSetting(alias(pkg, n), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        }
        call.resolve();
    }

    private static ComponentName alias(String pkg, String name) {
        // kiwi1 → io.github.khuvdmingu.duo.IconKiwi1
        String cls = "Icon" + Character.toUpperCase(name.charAt(0)) + name.substring(1);
        return new ComponentName(pkg, "io.github.khuvdmingu.duo." + cls);
    }

    /** 위젯에서 누른 화면을 한 번 꺼내 간다 (없으면 빈 값) */
    @PluginMethod
    public void takeScreen(PluginCall call) {
        String s = WidgetData.prefs(getContext()).getString("screen", "");
        WidgetData.prefs(getContext()).edit().remove("screen").apply();
        JSObject r = new JSObject();
        r.put("screen", s);
        call.resolve(r);
    }
}
