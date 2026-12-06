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
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        keepScreen(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        keepScreen(intent);
    }

    /** 위젯 단추가 고른 화면을 적어 두면 웹이 WidgetBridge.takeScreen 으로 꺼내 간다 */
    private void keepScreen(Intent intent) {
        if (intent == null) return;
        String screen = intent.getStringExtra(WidgetData.EXTRA_SCREEN);
        if (screen != null) WidgetData.prefs(this).edit().putString("screen", screen).apply();
    }
}
