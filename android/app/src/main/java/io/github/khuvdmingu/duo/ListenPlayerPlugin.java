package io.github.khuvdmingu.duo;

import android.content.Intent;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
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
            ListenService.Playlist pl = new ListenService.Playlist();
            pl.session = call.getString("session", "");
            pl.index = call.getInt("index", 0);
            JSONObject bgm = call.getObject("bgm", new JSObject());
            pl.bgmVol = (float) bgm.optDouble("volume", 0.3);
            pl.bgmSteady = bgm.optBoolean("steady", false);
            JSONArray tracks = bgm.optJSONArray("tracks");
            if (tracks != null) {
                java.util.List<String> ts = new java.util.ArrayList<>();
                for (int i = 0; i < tracks.length(); i++) ts.add(tracks.getString(i));
                pl.bgmTracks = ListenService.shuffled(ts);
            }
            JSArray items = call.getArray("items", new JSArray());
            for (int i = 0; i < items.length(); i++) {
                JSONObject o = items.getJSONObject(i);
                ListenService.Item it = new ListenService.Item();
                it.id = o.optString("id");
                it.lemma = o.optString("lemma");
                it.ko = o.optString("ko");
                it.est = (float) o.optDouble("est", 8);
                JSONArray steps = o.optJSONArray("steps");
                if (steps != null)
                    for (int k = 0; k < steps.length(); k++) {
                        JSONObject so = steps.getJSONObject(k);
                        ListenService.Step s = new ListenService.Step();
                        s.t = so.optString("t", "say");
                        s.lang = so.optString("lang", "en");
                        s.text = so.optString("text", "");
                        s.rel = (float) so.optDouble("rel", 1);
                        s.path = so.has("path") ? so.optString("path") : null;
                        s.url = so.has("url") ? so.optString("url") : null;
                        s.mark = so.optString("mark", "");
                        s.ms = so.optLong("ms", 0);
                        it.steps.add(s);
                    }
                pl.items.add(it);
            }
            if (pl.items.isEmpty()) {
                call.reject("읽을 단어가 없습니다");
                return;
            }
            ListenService.pending = pl;
            Intent i = new Intent(getContext(), ListenService.class).setAction(ListenService.ACT_START);
            getContext().startForegroundService(i);
            call.resolve(snapshot());
        } catch (Exception e) {
            call.reject("듣기 시작 실패: " + e.getMessage());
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
        if (ListenService.live != null) {
            Intent i = new Intent(getContext(), ListenService.class).setAction(ListenService.ACT_SEEK).putExtra("index", call.getInt("index", 0));
            getContext().startService(i);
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
