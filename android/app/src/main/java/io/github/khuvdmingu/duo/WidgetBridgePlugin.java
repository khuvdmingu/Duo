package io.github.khuvdmingu.duo;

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
}
