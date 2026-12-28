package io.github.khuvdmingu.duo;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 위젯에 데이터를 넘기는 앱 안 플러그인 (super.onCreate 전에 등록해야 한다)
        registerPlugin(WidgetBridgePlugin.class);
        // 발음 음성 묶음 받기·풀기 (APK 에 음성을 넣지 않는다, 12/7)
        registerPlugin(AudioPackPlugin.class);
        // 듣기 모드 재생 서비스 (화면을 꺼도 듣기, 12/7)
        registerPlugin(ListenPlayerPlugin.class);
        // 라디오 재생 서비스 (AI 팟캐스트, 화면을 꺼도 듣기, 12/13)
        registerPlugin(RadioPlayerPlugin.class);
        // 비공개 저장소에서 받기 (업데이트 · 라디오 · 발음 묶음, 12/24)
        registerPlugin(PrivateAccessPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // 다시 만들어진 화면(앱이 정리된 뒤 최근 앱에서 열기 등)은 처음 받은 위젯 단추를 또 적지 않는다
        if (savedInstanceState == null) keepScreen(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        keepScreen(intent);
    }

    /** 위젯 단추가 고른 화면을 적어 두면 웹이 WidgetBridge.takeScreen 으로 꺼내 간다 */
    private void keepScreen(Intent intent) {
        if (intent == null || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        String screen = intent.getStringExtra(WidgetData.EXTRA_SCREEN);
        if (screen != null) {
            // 소리를 바로 트는 화면은 이 앱의 위젯과 알림에서 온 것만 받는다 (12/28 Duet N6: 다른 앱이 이 앱을 열며 소리를 틀 수 있었다).
            // 업데이트 전에 그려진 위젯에는 표시가 없다: 다시 그려질 때까지는 듣기 화면만 연다
            boolean ours = WidgetData.screenKey(this).equals(intent.getStringExtra(WidgetData.EXTRA_KEY));
            if (!ours && screen.equals("listen-auto")) screen = "listen";
            if (!ours && screen.startsWith("radio:")) screen = "radio";
            WidgetData.prefs(this).edit().putString("screen", screen).putLong("screenAt", System.currentTimeMillis()).apply();
            // 한 번 쓴 단추는 지운다 (같은 인텐트로 다시 만들어져도 듣기가 저절로 시작되지 않게)
            intent.removeExtra(WidgetData.EXTRA_SCREEN);
        }
    }
}
