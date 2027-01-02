package io.github.khuvdmingu.duo;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * 발음 음성 묶음 (12/7): APK 에서 음성 파일(약 200MB)을 빼고, 앱이 처음 한 번 받아 폰에 풀어 둔다.
 * 묶음은 GitHub Pages 에 있다 (.github/workflows/pages.yml 이 audio-pack/{w,s,wm,sm}.zip 으로 만든다).
 * 12/24: 토큰을 넣었으면 Releases 의 audio-pack 태그에서 받는다 (PrivateAccess, .github/workflows/audio-pack.yml).
 * 푼 곳: files/audio/<묶음>/<key>.ogg, 판 표시: files/audio/<묶음>.version
 * 웹 쪽은 src/native/audioPack.ts, 듣기 서비스(ListenService)도 같은 곳을 먼저 본다.
 */
@CapacitorPlugin(name = "AudioPack")
public class AudioPackPlugin extends Plugin {
    static final String[] KINDS = {"w", "s", "wm", "sm", "k", "x", "xm", "y", "ym"}; // k = 한국어 뜻 (12/9), x·xm = 연어·영영 풀이·새 예문 (12/11), y·ym = 새로 더한 문장과 바로잡은 문장 (2027-01-02)
    /** 지금 받는 중인 묶음 */
    private static final java.util.Set<String> BUSY = java.util.Collections.synchronizedSet(new java.util.HashSet<>());

    static File root(android.content.Context c) {
        return new File(c.getFilesDir(), "audio");
    }

    @PluginMethod
    public void status(PluginCall call) {
        File root = root(getContext());
        JSObject r = new JSObject();
        r.put("dir", root.getAbsolutePath());
        JSObject kinds = new JSObject();
        long bytes = 0;
        for (String k : KINDS) {
            File mark = new File(root, k + ".version");
            if (mark.exists()) kinds.put(k, readText(mark));
            File[] fs = new File(root, k).listFiles();
            if (fs != null) for (File f : fs) bytes += f.length();
        }
        r.put("kinds", kinds);
        r.put("bytes", bytes);
        // 저장소가 비공개면 Pages 의 낱개 음성이 없다: 웹이 그 주소를 헛되이 부르지 않게
        r.put("pagesOff", PrivateAccess.repoPrivate(getContext()));
        call.resolve(r);
    }

    /** url 의 zip 을 받아 files/audio/<kind>/ 에 푼다. 받는 동안 progress 이벤트 {kind, phase, done, total} */
    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url");
        String kind = call.getString("kind");
        String version = call.getString("version", "");
        if (url == null || kind == null || !isKind(kind)) {
            call.reject("url, kind가 필요합니다");
            return;
        }
        // 같은 묶음을 두 번 동시에 받으면 임시 파일·폴더가 겹친다
        if (!BUSY.add(kind)) {
            call.reject("이미 받는 중입니다");
            return;
        }
        new Thread(() -> {
            File tmp = new File(getContext().getCacheDir(), "audio-" + kind + ".zip");
            File stage = new File(root(getContext()), kind + ".new");
            try {
                HttpURLConnection con = PrivateAccess.open(getContext(), url, 20000, 60000);
                long total = con.getContentLengthLong();
                long done = 0;
                long last = 0;
                try (InputStream in = new BufferedInputStream(con.getInputStream()); OutputStream out = new FileOutputStream(tmp)) {
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        done += n;
                        if (done - last > 512 * 1024) {
                            last = done;
                            progress(kind, "download", done, total);
                        }
                    }
                }
                progress(kind, "download", done, total);
                if (total > 0 && done != total) throw new Exception("덜 받음 " + done + "/" + total);

                // 새 폴더에 다 푼 뒤 바꿔 끼운다 (중간에 끊겨도 예전 것이 남게)
                File root = root(getContext());
                File dest = new File(root, kind);
                deleteRec(stage);
                if (!stage.mkdirs()) throw new Exception("폴더를 못 만듦");
                int files = 0;
                try (ZipInputStream zin = new ZipInputStream(new BufferedInputStream(new FileInputStream(tmp)))) {
                    ZipEntry e;
                    byte[] buf = new byte[32 * 1024];
                    while ((e = zin.getNextEntry()) != null) {
                        if (e.isDirectory()) continue;
                        String name = e.getName();
                        String base = name.substring(name.lastIndexOf('/') + 1);
                        // ogg 만, 경로 조작 막기
                        if (!base.endsWith(".ogg") || base.contains("..") || base.contains("\\")) continue;
                        try (OutputStream out = new FileOutputStream(new File(stage, base))) {
                            int n;
                            while ((n = zin.read(buf)) > 0) out.write(buf, 0, n);
                        }
                        files++;
                        if (files % 500 == 0) progress(kind, "unzip", files, -1);
                    }
                }
                // zip 이 아닌 응답(와이파이 로그인 화면 등)이면 아무것도 안 풀린다: 예전 묶음을 지우지 않는다
                if (files == 0) throw new Exception("빈 묶음");
                // 버전 표시부터 지운다 (바꾸는 중에 끊기면 「받음」으로 남지 않게)
                //noinspection ResultOfMethodCallIgnored
                new File(root, kind + ".version").delete();
                deleteRec(dest);
                if (!stage.renameTo(dest)) throw new Exception("폴더 바꾸기 실패");
                try (OutputStream out = new FileOutputStream(new File(root, kind + ".version"))) {
                    out.write(version.getBytes(StandardCharsets.UTF_8));
                }
                JSObject r = new JSObject();
                r.put("files", files);
                call.resolve(r);
            } catch (Exception ex) {
                deleteRec(stage);
                call.reject("받기 실패: " + ex.getMessage());
            } finally {
                //noinspection ResultOfMethodCallIgnored
                tmp.delete();
                BUSY.remove(kind);
            }
        }).start();
    }

    /**
     * 이어폰(유선·USB·블루투스) 연결 여부 (12/9): 소리를 못 듣는 때 학습 화면이 소리를 끄고 듣기 카드를 미룬다.
     * 블루투스 스피커도 블루투스 오디오라 「연결됨」으로 본다.
     */
    @PluginMethod
    public void headset(PluginCall call) {
        boolean on = false;
        android.media.AudioManager am = (android.media.AudioManager) getContext().getSystemService(android.content.Context.AUDIO_SERVICE);
        if (am != null) {
            for (android.media.AudioDeviceInfo d : am.getDevices(android.media.AudioManager.GET_DEVICES_OUTPUTS)) {
                int t = d.getType();
                if (t == android.media.AudioDeviceInfo.TYPE_WIRED_HEADSET
                        || t == android.media.AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                        || t == android.media.AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                        || t == android.media.AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                        || t == android.media.AudioDeviceInfo.TYPE_USB_HEADSET
                        || (android.os.Build.VERSION.SDK_INT >= 31 && t == android.media.AudioDeviceInfo.TYPE_BLE_HEADSET)) {
                    on = true;
                }
            }
        }
        JSObject r = new JSObject();
        r.put("on", on);
        call.resolve(r);
    }

    @PluginMethod
    public void remove(PluginCall call) {
        deleteRec(root(getContext()));
        call.resolve();
    }

    private void progress(String kind, String phase, long done, long total) {
        JSObject p = new JSObject();
        p.put("kind", kind);
        p.put("phase", phase);
        p.put("done", done);
        p.put("total", total);
        notifyListeners("progress", p);
    }

    private static boolean isKind(String k) {
        for (String x : KINDS) if (x.equals(k)) return true;
        return false;
    }

    private static String readText(File f) {
        try (InputStream in = new FileInputStream(f)) {
            byte[] b = new byte[(int) Math.min(f.length(), 256)];
            int n = in.read(b);
            return n > 0 ? new String(b, 0, n, StandardCharsets.UTF_8).trim() : "";
        } catch (Exception e) {
            return "";
        }
    }

    static void deleteRec(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteRec(k);
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }
}
