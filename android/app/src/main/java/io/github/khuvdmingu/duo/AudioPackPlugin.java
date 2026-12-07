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
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * 발음 음성 묶음 (12/7): APK 에서 음성 파일(약 200MB)을 빼고, 앱이 처음 한 번 받아 폰에 풀어 둔다.
 * 묶음은 GitHub Pages 에 있다 (.github/workflows/pages.yml 이 audio-pack/{w,s,wm,sm}.zip 으로 만든다).
 * 푼 곳: files/audio/<묶음>/<key>.ogg, 판 표시: files/audio/<묶음>.version
 * 웹 쪽은 src/native/audioPack.ts, 듣기 서비스(ListenService)도 같은 곳을 먼저 본다.
 */
@CapacitorPlugin(name = "AudioPack")
public class AudioPackPlugin extends Plugin {
    static final String[] KINDS = {"w", "s", "wm", "sm"};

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
        call.resolve(r);
    }

    /** url 의 zip 을 받아 files/audio/<kind>/ 에 푼다. 받는 동안 progress 이벤트 {kind, phase, done, total} */
    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url");
        String kind = call.getString("kind");
        String version = call.getString("version", "");
        if (url == null || kind == null || !isKind(kind)) {
            call.reject("url · kind 가 필요합니다");
            return;
        }
        new Thread(() -> {
            File tmp = new File(getContext().getCacheDir(), "audio-" + kind + ".zip");
            try {
                HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
                con.setConnectTimeout(20000);
                con.setReadTimeout(60000);
                if (con.getResponseCode() != 200) throw new Exception("HTTP " + con.getResponseCode());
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

                // 새 폴더에 다 푼 뒤 바꿔 끼운다 (중간에 끊겨도 예전 것이 남게)
                File root = root(getContext());
                File stage = new File(root, kind + ".new");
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
                deleteRec(dest);
                if (!stage.renameTo(dest)) throw new Exception("폴더 바꾸기 실패");
                try (OutputStream out = new FileOutputStream(new File(root, kind + ".version"))) {
                    out.write(version.getBytes(StandardCharsets.UTF_8));
                }
                JSObject r = new JSObject();
                r.put("files", files);
                call.resolve(r);
            } catch (Exception ex) {
                call.reject("받기 실패: " + ex.getMessage());
            } finally {
                //noinspection ResultOfMethodCallIgnored
                tmp.delete();
            }
        }).start();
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
