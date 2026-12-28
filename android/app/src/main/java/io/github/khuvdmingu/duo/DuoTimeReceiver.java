package io.github.khuvdmingu.duo;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 폰의 시각이나 시간대가 바뀌면 날짜로 정하는 위젯 글(오늘 진행, D-day, 연속)을 바로 다시 그린다 (12/28) */
public class DuoTimeReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        String a = intent.getAction();
        if (Intent.ACTION_TIME_CHANGED.equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a)) WidgetData.refreshAll(c);
    }
}
