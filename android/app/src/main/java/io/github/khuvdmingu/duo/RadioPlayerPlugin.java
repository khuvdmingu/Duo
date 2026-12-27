package io.github.khuvdmingu.duo;

import android.content.Context;
import android.content.Intent;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Iterator;
import org.json.JSONObject;

/**
 * 라디오 재생 서비스(RadioService)를 웹에서 부리는 다리 (12/13). 웹 쪽은 src/features/radio/radioPlayer.ts.
 * load 로 회차를 넘기면 서비스가 화면이 꺼져도 튼다. 상태가 바뀔 때와 트는 동안 1초마다
 * 'state' 이벤트 {id, pos, dur, playing, ended, alive, buffering, error, at} (pos·dur 는 초).
 * state() 는 recent[{id, pos, dur, ended, at}] 도 준다: 앱이 꺼진 사이 서비스가 튼 회차마다의 자리 (위젯 ⏭ 로 넘긴 회차 포함).
 * widget 으로 「이어 들을 회차」를 넘기면 라디오 위젯(DuoWidgetRadio)이 보여 주고 ▶ 로 바로 튼다.
 */
@CapacitorPlugin(name = "RadioPlayer")
public class RadioPlayerPlugin extends Plugin {
    private static volatile RadioPlayerPlugin self;
    /** 앱 화면이 보이나 (내려가 있으면 1초마다의 신호를 쉰다) */
    private static volatile boolean shown = true;

    @Override
    public void load() {
        self = this;
    }

    @Override
    protected void handleOnStart() {
        super.handleOnStart();
        shown = true;
        emitState(); // 내려가 있던 동안의 자리를 바로 맞춘다
    }

    @Override
    protected void handleOnStop() {
        shown = false;
        super.handleOnStop();
    }

    @Override
    protected void handleOnDestroy() {
        // 화면이 닫혀도 서비스는 계속 도니, 닫힌 화면을 붙잡고 있지 않게
        if (self == this) self = null;
        super.handleOnDestroy();
    }

    static JSObject snapshot(Context c) {
        JSObject s = new JSObject();
        boolean alive = RadioService.live != null && !RadioService.curId.isEmpty();
        if (alive) {
            s.put("id", RadioService.curId);
            s.put("pos", RadioService.curPos);
            s.put("dur", RadioService.curDur);
            s.put("playing", RadioService.playing);
            s.put("ended", RadioService.ended);
            s.put("buffering", RadioService.buffering);
            s.put("error", RadioService.error);
            s.put("fetch", (double) RadioService.fetchRatio);
            s.put("at", System.currentTimeMillis());
        } else {
            // 서비스가 끝났으면 마지막으로 적어 둔 자리
            JSONObject l = c == null ? new JSONObject() : RadioService.lastData(c);
            s.put("id", l.optString("id", ""));
            s.put("pos", l.optDouble("pos", 0));
            s.put("dur", l.optDouble("dur", 0));
            s.put("playing", false);
            s.put("ended", l.optBoolean("ended", false));
            s.put("buffering", false);
            s.put("error", "");
            s.put("at", l.optLong("at", 0));
        }
        s.put("alive", alive);
        return s;
    }

    /** 트는 동안 1초마다: 화면이 보일 때만 (12/28 Duet A14: 화면을 끄고 30분을 들으면 웹을 1800번 깨웠다) */
    static void emitTick() {
        if (shown) emitState();
    }

    static void emitState() {
        RadioPlayerPlugin p = self;
        if (p != null) p.notifyListeners("state", snapshot(p.getContext()));
    }

    @PluginMethod
    public void load(PluginCall call) {
        String id = call.getString("id", "");
        String src = call.getString("src", "");
        if (id == null || id.isEmpty() || src == null || src.isEmpty()) {
            call.reject("회차가 없습니다");
            return;
        }
        RadioService.Ep e = new RadioService.Ep();
        e.id = id;
        e.src = src;
        e.title = call.getString("title", "");
        e.sub = call.getString("sub", "");
        e.art = call.getString("art", "");
        Double pos = call.getDouble("pos");
        e.pos = pos == null ? 0 : pos;
        Float speed = call.getFloat("speed");
        e.speed = speed == null ? 1f : speed;
        e.play = Boolean.TRUE.equals(call.getBoolean("play", false));
        // 크기는 정수로 와서 getLong 이 못 읽는다 (Long 만 받음) → JSONObject 로
        e.bytes = call.getData().optLong("bytes", 0);
        try {
            RadioService.pending = e;
            getContext().startForegroundService(new Intent(getContext(), RadioService.class).setAction(RadioService.ACT_LOAD));
            call.resolve();
        } catch (Exception ex) {
            call.reject("라디오 시작 실패: " + ex.getMessage());
        }
    }

    /** 서비스가 쉬다 끝났으면 넘겨 둔 회차로 다시 띄운다 */
    @PluginMethod
    public void play(PluginCall call) {
        try {
            Intent i = new Intent(getContext(), RadioService.class).setAction(RadioService.ACT_PLAY);
            if (RadioService.live != null) getContext().startService(i);
            else getContext().startForegroundService(i);
            call.resolve();
        } catch (Exception ex) {
            call.reject("재생 실패: " + ex.getMessage());
        }
    }

    private void send(Intent i) {
        if (RadioService.live == null) return;
        try {
            getContext().startService(i);
        } catch (Exception ignored) {
            // 서비스가 막 끝났으면 그만
        }
    }

    @PluginMethod
    public void pause(PluginCall call) {
        send(new Intent(getContext(), RadioService.class).setAction(RadioService.ACT_PAUSE));
        call.resolve();
    }

    @PluginMethod
    public void seek(PluginCall call) {
        Double pos = call.getDouble("pos");
        send(new Intent(getContext(), RadioService.class).setAction(RadioService.ACT_SEEK).putExtra("pos", pos == null ? 0.0 : pos));
        call.resolve();
    }

    @PluginMethod
    public void speed(PluginCall call) {
        Float s = call.getFloat("speed");
        float v = s == null ? 1f : s;
        RadioService.prefs(getContext()).edit().putFloat("speed", v).apply();
        send(new Intent(getContext(), RadioService.class).setAction(RadioService.ACT_SPEED).putExtra("speed", v));
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (RadioService.live != null) send(new Intent(getContext(), RadioService.class).setAction(RadioService.ACT_STOP));
        else RadioService.prefs(getContext()).edit().remove("last").apply();
        call.resolve();
    }

    @PluginMethod
    public void state(PluginCall call) {
        JSObject s = snapshot(getContext());
        JSArray recent = new JSArray();
        JSONObject m = RadioService.posMap(getContext());
        for (Iterator<String> it = m.keys(); it.hasNext(); ) {
            String k = it.next();
            JSONObject o = m.optJSONObject(k);
            if (o == null) continue;
            JSObject r = new JSObject();
            r.put("id", k);
            r.put("pos", o.optDouble("pos", 0));
            r.put("dur", o.optDouble("dur", 0));
            r.put("ended", o.optBoolean("ended", false));
            r.put("at", o.optLong("at", 0));
            recent.put(r);
        }
        s.put("recent", recent);
        call.resolve(s);
    }

    /** 이 회차가 끝나면 이어서 틀 차례 (회차 id 목록). auto 가 false 면 끝나고 멈추고, ⏭ 만 이 차례를 쓴다 (12/25) */
    @PluginMethod
    public void queue(PluginCall call) {
        RadioService.prefs(getContext()).edit()
            .putString("queue", call.getString("ids", "[]"))
            .putBoolean("autoNext", Boolean.TRUE.equals(call.getBoolean("auto", false)))
            .apply();
        call.resolve();
    }

    /** 라디오 위젯에 보여 줄 「이어 들을 회차」 (id 가 비면 라디오 입구) */
    @PluginMethod
    public void widget(PluginCall call) {
        String json = call.getString("json");
        if (json == null) {
            call.reject("json이 없습니다");
            return;
        }
        RadioService.prefs(getContext()).edit().putString("widget", json).apply();
        DuoWidgetRadio.refresh(getContext());
        call.resolve();
    }
}
