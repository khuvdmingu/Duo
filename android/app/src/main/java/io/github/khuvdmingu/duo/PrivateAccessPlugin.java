package io.github.khuvdmingu.duo;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 비공개 저장소에서 받는 다리 (12/24). 웹 쪽은 src/native/privateAccess.ts, 받는 일은 PrivateAccess.
 * 토큰은 넣기만 하고 웹으로 돌려주지 않는다. 실패는 code 로 알린다: '401' 틀렸거나 만료, '403' · '404' 권한 없음, 'net' 인터넷.
 * 토큰은 호출 내용에도 싣지 않는다 (Capacitor 는 디버그 빌드에서 호출 내용을 로그에 남긴다): setToken 이 화면의 변수에서 직접 읽는다.
 * 앱 안에서 APK 를 받아 설치 화면을 여는 것(REQUEST_INSTALL_PACKAGES)은 스토어에 올릴 때 빼야 한다.
 */
@CapacitorPlugin(name = "PrivateAccess")
public class PrivateAccessPlugin extends Plugin {
    private static final AtomicBoolean INSTALLING = new AtomicBoolean();

    private JSObject snapshot() {
        Context c = getContext();
        JSObject r = new JSObject();
        r.put("has", PrivateAccess.token(c) != null);
        r.put("private", PrivateAccess.repoPrivate(c));
        r.put("expires", PrivateAccess.prefs(c).getString("expires", ""));
        return r;
    }

    private static void fail(PluginCall call, Exception e) {
        String code = e instanceof PrivateAccess.HttpError ? String.valueOf(((PrivateAccess.HttpError) e).code) : e instanceof IOException ? "net" : "app";
        call.reject(e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage(), code);
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(snapshot());
    }

    /** 화면이 window.__duoToken 에 둔 글을 읽어 가고 지운다 */
    private static final String TAKE_TOKEN = "(function(){var t=window.__duoToken;window.__duoToken=undefined;return typeof t==='string'?t:''})()";

    /**
     * 토큰을 확인해 보고, 되면 넣어 둔다.
     * 토큰은 호출 내용이 아니라 화면의 변수에서 읽는다 (12/25 검토: 디버그 빌드 로그에 methodData 로 토큰이 찍혔다).
     * 변수가 비어 있으면 'empty' 로 알리고, 그때만 화면이 예전처럼 호출 내용에 실어 다시 부른다.
     */
    @PluginMethod
    public void setToken(PluginCall call) {
        String given = call.getString("token", "");
        if (given != null && !given.trim().isEmpty()) {
            useToken(call, given);
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                bridge.getWebView().evaluateJavascript(TAKE_TOKEN, v -> {
                    String t = unquote(v);
                    if (t.trim().isEmpty()) call.reject("토큰을 읽지 못했습니다", "empty");
                    else useToken(call, t);
                });
            } catch (Exception e) {
                call.reject("토큰을 읽지 못했습니다", "empty");
            }
        });
    }

    /** evaluateJavascript 가 돌려준 JSON 글에서 문자열을 꺼낸다 (문자열이 아니면 빈 글) */
    private static String unquote(String json) {
        try {
            Object o = new org.json.JSONTokener(json == null ? "" : json).nextValue();
            return o instanceof String ? (String) o : "";
        } catch (Exception e) {
            return "";
        }
    }

    private void useToken(PluginCall call, String raw) {
        String t = raw == null ? "" : raw.trim();
        // 머리말에 넣을 수 없는 글자(줄바꿈·한글)가 섞였으면 여기서 거른다
        if (!t.matches("[A-Za-z0-9_]{20,255}")) {
            call.reject("토큰 모양이 아닙니다", "shape");
            return;
        }
        new Thread(() -> {
            try {
                PrivateAccess.check(getContext(), t);
                PrivateAccess.save(getContext(), t);
                call.resolve(snapshot());
            } catch (Exception e) {
                fail(call, e);
            }
        }).start();
    }

    /** 넣어 둔 토큰이 지금도 되는지 */
    @PluginMethod
    public void check(PluginCall call) {
        new Thread(() -> {
            try {
                String t = PrivateAccess.token(getContext());
                if (t != null) PrivateAccess.check(getContext(), t);
                call.resolve(snapshot());
            } catch (Exception e) {
                fail(call, e);
            }
        }).start();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        PrivateAccess.clear(getContext());
        call.resolve(snapshot());
    }

    @PluginMethod
    public void latest(PluginCall call) {
        new Thread(() -> {
            try {
                JSObject r = new JSObject();
                r.put("tag", PrivateAccess.latestTag(getContext()));
                call.resolve(r);
            } catch (Exception e) {
                fail(call, e);
            }
        }).start();
    }

    /** Releases 의 글 파일 (발음 묶음 목록) */
    @PluginMethod
    public void text(PluginCall call) {
        String url = call.getString("url", "");
        new Thread(() -> {
            HttpURLConnection con = null;
            try {
                con = PrivateAccess.open(getContext(), url, 15000, 20000);
                JSObject r = new JSObject();
                r.put("text", PrivateAccess.read(con));
                call.resolve(r);
            } catch (Exception e) {
                fail(call, e);
            } finally {
                if (con != null) con.disconnect();
            }
        }).start();
    }

    /** 라디오 회차를 files/radio/<name> 에 받는다. progress 이벤트 {url, bytes, contentLength} (Filesystem.downloadFile 과 같은 모양) */
    @PluginMethod
    public void downloadRadio(PluginCall call) {
        String url = call.getString("url", "");
        String name = call.getString("name", "");
        if (name == null || !name.matches("[A-Za-z0-9][A-Za-z0-9._-]*")) {
            call.reject("파일 이름이 이상합니다", "app");
            return;
        }
        new Thread(() -> {
            try {
                fetchTo(url, new File(new File(getContext().getFilesDir(), "radio"), name));
                call.resolve();
            } catch (Exception e) {
                fail(call, e);
            }
        }).start();
    }

    /** 다 받은 뒤에만 제 이름이 된다 (끊기면 조각을 지운다) */
    private void fetchTo(String url, File out) throws IOException {
        File dir = out.getParentFile();
        if (dir == null || (!dir.isDirectory() && !dir.mkdirs())) throw new IOException("폴더를 못 만듦");
        File part = File.createTempFile(out.getName(), ".part", dir);
        HttpURLConnection con = null;
        try {
            con = PrivateAccess.open(getContext(), url, 20000, 60000);
            long total = con.getContentLengthLong();
            long done = 0;
            long last = 0;
            try (InputStream in = con.getInputStream(); FileOutputStream os = new FileOutputStream(part)) {
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) {
                    os.write(buf, 0, n);
                    done += n;
                    if (done - last > 256 * 1024) {
                        last = done;
                        progress(url, done, total);
                    }
                }
            }
            if (total > 0 && done != total) throw new IOException("덜 받음 " + done + "/" + total);
            progress(url, done, total);
            //noinspection ResultOfMethodCallIgnored
            out.delete();
            if (!part.renameTo(out)) throw new IOException("이름 바꾸기 실패");
        } finally {
            if (con != null) con.disconnect();
            //noinspection ResultOfMethodCallIgnored
            part.delete();
        }
    }

    private void progress(String url, long done, long total) {
        JSObject p = new JSObject();
        p.put("url", url);
        p.put("bytes", done);
        p.put("contentLength", total);
        notifyListeners("progress", p);
    }

    /**
     * 새 APK 를 받아 안드로이드 설치 화면을 연다. 「이 앱에서 설치 허용」이 꺼져 있으면 받기 전에 그 설정을 열고 {allow: false}.
     * 설치할지는 사용자가 안드로이드 화면에서 고른다. 서명이 다르면 안드로이드가 막는다.
     */
    @PluginMethod
    public void install(PluginCall call) {
        String url = call.getString("url", "");
        String tag = call.getString("tag", "");
        if (tag == null || !tag.matches("v[0-9.]+")) {
            call.reject("버전이 이상합니다", "app");
            return;
        }
        Context c = getContext();
        if (!c.getPackageManager().canRequestPackageInstalls()) {
            try {
                getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.getPackageName())));
                JSObject r = new JSObject();
                r.put("allow", false);
                call.resolve(r);
            } catch (Exception e) {
                fail(call, e);
            }
            return;
        }
        if (!INSTALLING.compareAndSet(false, true)) {
            call.reject("이미 받는 중입니다", "busy");
            return;
        }
        new Thread(() -> {
            try {
                File dir = new File(c.getCacheDir(), "update");
                File apk = new File(dir, "duo-" + tag + ".apk");
                // 지난 판 APK 는 지우고, 이 판을 이미 받아 뒀으면 다시 받지 않는다 (설치 화면에서 취소한 경우)
                File[] old = dir.listFiles();
                //noinspection ResultOfMethodCallIgnored
                if (old != null) for (File f : old) if (!f.equals(apk)) f.delete();
                if (!ours(c, apk)) fetchTo(url, apk);
                if (!ours(c, apk)) {
                    //noinspection ResultOfMethodCallIgnored
                    apk.delete();
                    throw new Exception("받은 파일이 이 앱의 APK 가 아닙니다");
                }
                Uri uri = FileProvider.getUriForFile(c, c.getPackageName() + ".fileprovider", apk);
                Intent i = new Intent(Intent.ACTION_VIEW)
                        .setDataAndType(uri, "application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                c.startActivity(i);
                JSObject r = new JSObject();
                r.put("allow", true);
                call.resolve(r);
            } catch (Exception e) {
                fail(call, e);
            } finally {
                INSTALLING.set(false);
            }
        }).start();
    }

    private static boolean ours(Context c, File apk) {
        if (!apk.isFile()) return false;
        PackageInfo p = c.getPackageManager().getPackageArchiveInfo(apk.getAbsolutePath(), 0);
        return p != null && c.getPackageName().equals(p.packageName);
    }
}
