package io.github.khuvdmingu.duo;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

/**
 * 듣기 모드 재생 서비스(ListenService)를 웹에서 부리는 다리 (12/7). 웹 쪽은 src/native/listenPlayer.ts.
 * start 로 한 판(단어마다 읽을 차례)을 넘기면 서비스가 화면이 꺼져도 읽는다.
 * 상태가 바뀔 때마다 'state' 이벤트 {session, index, total, playing, ended, mark}.
 */
@CapacitorPlugin(name = "ListenPlayer")
public class ListenPlayerPlugin extends Plugin {
    private static volatile ListenPlayerPlugin self;

    @Override
    public void load() {
        self = this;
    }

    @Override
    protected void handleOnDestroy() {
        // 화면이 닫혀도 서비스는 계속 도니, 닫힌 화면을 붙잡고 있지 않게
        if (self == this) self = null;
        super.handleOnDestroy();
    }

    static JSObject snapshot() {
        JSObject s = new JSObject();
        s.put("session", ListenService.session);
        s.put("index", ListenService.index);
        s.put("total", ListenService.total);
        s.put("playing", ListenService.playing);
        s.put("ended", ListenService.ended);
        s.put("mark", ListenService.mark);
        s.put("alive", ListenService.live != null);
        return s;
    }

    static void emitState() {
        ListenPlayerPlugin p = self;
        if (p != null) p.notifyListeners("state", snapshot());
    }

    @PluginMethod
    public void start(PluginCall call) {
        try {
            JSONObject data = call.getData();
            ListenService.Playlist pl = ListenService.parse(data);
            if (pl.items.isEmpty()) {
                call.reject("읽을 단어가 없습니다");
                return;
            }
            // 이 판을 파일로도 남긴다: 서비스가 쉬다 끝난 뒤에도 위젯 ▶ 로 앱 없이 이어 듣게 (12/12)
            ListenService.saveReady(getContext(), data, pl.items.size());
            ListenService.pending = pl;
            Intent i = new Intent(getContext(), ListenService.class).setAction(ListenService.ACT_START);
            getContext().startForegroundService(i);
            call.resolve(snapshot());
        } catch (Exception e) {
            call.reject("듣기 시작 실패: " + e.getMessage());
        }
    }

    /**
     * 다음에 들을 판을 미리 받아 파일로만 둔다 (읽지는 않는다, 12/12).
     * 위젯 ▶ 가 앱을 열지 않고 이 판을 바로 읽는다 (ListenService.ACT_PLAY_READY). 웹 쪽은 listenPlan.ts prepareForWidget
     */
    @PluginMethod
    public void prepare(PluginCall call) {
        try {
            JSONObject data = call.getData();
            ListenService.Playlist pl = ListenService.parse(data);
            if (pl.items.isEmpty()) {
                call.reject("읽을 단어가 없습니다");
                return;
            }
            ListenService.saveReady(getContext(), data, pl.items.size());
            WidgetData.refreshListen(getContext());
            call.resolve();
        } catch (Exception e) {
            call.reject("듣기 준비 실패: " + e.getMessage());
        }
    }

    private void send(String action) {
        if (ListenService.live == null) return;
        Intent i = new Intent(getContext(), ListenService.class).setAction(action);
        getContext().startService(i);
    }

    @PluginMethod
    public void pause(PluginCall call) {
        // 뒤집기(TOGGLE) 대신 정확히 멈춤: 그새 잠금 화면에서 멈췄어도 거꾸로 다시 읽지 않게
        send(ListenService.ACT_PAUSE);
        call.resolve();
    }

    @PluginMethod
    public void resume(PluginCall call) {
        send(ListenService.ACT_RESUME);
        call.resolve();
    }

    @PluginMethod
    public void seek(PluginCall call) {
        int index = call.getInt("index", 0);
        String session = call.getString("session", "");
        if (ListenService.live != null) {
            // 서비스가 다른 판을 쥐고 있으면 그 판의 자리는 건드리지 않는다
            if (ListenService.session.equals(session)) {
                Intent i = new Intent(getContext(), ListenService.class).setAction(ListenService.ACT_SEEK).putExtra("index", index);
                getContext().startService(i);
            }
        } else {
            // 서비스가 이미 끝났으면 적어 둔 자리만 옮긴다 (state() · 위젯 ▶ 가 이 자리부터)
            android.content.SharedPreferences p = WidgetData.prefs(getContext());
            if (p.getString("listenSession", "").equals(session)) p.edit().putInt("listenIdx", index).putBoolean("listenEnded", false).apply();
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        send(ListenService.ACT_STOP);
        call.resolve();
    }

    @PluginMethod
    public void state(PluginCall call) {
        JSObject s = snapshot();
        // 서비스가 이미 끝났으면 마지막으로 적어 둔 자리 (prefs)
        if (ListenService.live == null) {
            android.content.SharedPreferences p = WidgetData.prefs(getContext());
            s.put("session", p.getString("listenSession", ""));
            s.put("index", p.getInt("listenIdx", 0));
            s.put("ended", p.getBoolean("listenEnded", false));
            s.put("playing", false);
        }
        call.resolve(s);
    }
}
