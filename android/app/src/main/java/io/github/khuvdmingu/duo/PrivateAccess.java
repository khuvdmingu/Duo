package io.github.khuvdmingu.duo;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 비공개 저장소에서 받기 (12/24): 저장소를 비공개로 바꾸면 Releases 의 APK · 라디오 · 발음 묶음을 로그인 없이는 못 받는다.
 * 사용자가 설정에 한 번 넣은 GitHub 토큰(Duo 만 · 읽기만)으로 받는다. 토큰이 없으면 예전처럼 공개 주소로 받는다.
 * - 토큰은 코드 · APK · 백업 파일에 넣지 않는다. 이 폰의 안드로이드 키 저장소 열쇠로 잠가 prefs 에 두고, 웹 화면에도 돌려주지 않는다
 * - 토큰은 api.github.com 에만 보낸다. 파일은 다른 저장소 주소로 넘겨 주는데 거기에는 붙이지 않는다
 * AudioPackPlugin · RadioService · PrivateAccessPlugin 이 같이 쓴다. 네트워크 메서드는 메인 스레드에서 부르지 않는다.
 */
final class PrivateAccess {
    static final String REPO = "khuvdmingu/Duo";
    static final String API = "https://api.github.com/repos/" + REPO;
    private static final String PREFS = "duo_access";
    private static final String KEY_ALIAS = "duo_access";
    /** Releases 파일 주소: .../releases/download/<태그>/<파일> 또는 .../releases/latest/download/<파일> */
    private static final Pattern ASSET = Pattern.compile("^https://github\\.com/" + REPO + "/releases/(?:download/([^/?#]+)|latest/download)/([^/?#]+)$");

    private static volatile boolean loaded;
    private static volatile String cached;

    private PrivateAccess() {}

    /** GitHub 가 200 이 아닌 답을 줌 */
    static final class HttpError extends IOException {
        final int code;

        HttpError(int code) {
            super("HTTP " + code);
            this.code = code;
        }
    }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /* ---------- 토큰 보관 ---------- */

    static synchronized String token(Context c) {
        if (loaded) return cached;
        String t = null;
        String box = prefs(c).getString("t", null);
        if (box != null) {
            try {
                byte[] b = Base64.decode(box, Base64.NO_WRAP);
                Cipher ci = Cipher.getInstance("AES/GCM/NoPadding");
                ci.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, b, 0, 12));
                t = new String(ci.doFinal(b, 12, b.length - 12), StandardCharsets.UTF_8);
            } catch (javax.crypto.AEADBadTagException | android.security.keystore.KeyPermanentlyInvalidatedException | IllegalArgumentException e) {
                // 다른 폰에서 옮겨 온 설정이면 열쇠가 달라 풀 수 없다(key() 가 새 열쇠를 만든다): 없는 것으로 치고 다시 넣게 한다
                prefs(c).edit().remove("t").apply();
            } catch (Exception e) {
                // 열쇠 저장소가 잠깐 대답하지 않은 것일 수 있다: 지우지 않고 다음에 다시 푼다 (12/28)
                return null;
            }
        }
        cached = t;
        loaded = true;
        return t;
    }

    static synchronized void save(Context c, String token) throws Exception {
        Cipher ci = Cipher.getInstance("AES/GCM/NoPadding");
        ci.init(Cipher.ENCRYPT_MODE, key());
        byte[] iv = ci.getIV();
        if (iv.length != 12) throw new Exception("iv " + iv.length);
        byte[] ct = ci.doFinal(token.getBytes(StandardCharsets.UTF_8));
        byte[] b = new byte[iv.length + ct.length];
        System.arraycopy(iv, 0, b, 0, iv.length);
        System.arraycopy(ct, 0, b, iv.length, ct.length);
        if (!prefs(c).edit().putString("t", Base64.encodeToString(b, Base64.NO_WRAP)).commit()) throw new Exception("저장 실패");
        cached = token;
        loaded = true;
    }

    /**
     * 토큰만 지운다 (저장소가 비공개라는 표시는 남긴다: 토큰이 없어도 웹 주소는 여전히 없다).
     * 저장소가 다시 공개가 됐으면 그 뒤 토큰 없이 받아질 때 seenPublic 이 표시를 푼다.
     */
    static synchronized void clear(Context c) {
        prefs(c).edit().remove("t").remove("expires").apply();
        cached = null;
        loaded = true;
    }

    private static SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        KeyStore.Entry e = ks.getEntry(KEY_ALIAS, null);
        if (e instanceof KeyStore.SecretKeyEntry) return ((KeyStore.SecretKeyEntry) e).getSecretKey();
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build());
        return g.generateKey();
    }

    /** 마지막으로 확인했을 때 저장소가 비공개였나 (그러면 GitHub Pages 의 낱개 음성도 없다) */
    static boolean repoPrivate(Context c) {
        return prefs(c).getBoolean("private", false);
    }

    /**
     * 토큰 없이 받아졌다 = 저장소가 공개다. 비공개 표시가 남아 있으면 푼다.
     * (12/25 검토: 표시는 토큰을 확인할 때만 바뀌어서, 토큰을 빼면 저장소가 공개로 돌아와도 낱개 음성을 계속 안 받았다)
     */
    private static void seenPublic(Context c) {
        SharedPreferences p = prefs(c);
        if (p.getBoolean("private", false)) p.edit().putBoolean("private", false).apply();
    }

    /* ---------- 받기 ---------- */

    /**
     * 파일 주소를 연다 (답이 200 인 연결을 돌려준다. 다 쓰면 disconnect).
     * 우리 Releases 주소이고 토큰이 있으면 GitHub API 로 받고, 안 되면 공개 주소로도 해 본다 (토큰이 만료됐어도 아직 공개면 받아진다).
     */
    static HttpURLConnection open(Context c, String url, int connectMs, int readMs) throws IOException {
        String tok = token(c);
        Matcher m = ASSET.matcher(url);
        if (tok != null && m.matches()) {
            try {
                String api = assetUrl(tok, m.group(1), java.net.URLDecoder.decode(m.group(2), "UTF-8"));
                return follow(api, tok, "application/octet-stream", connectMs, readMs);
            } catch (HttpError e) {
                try {
                    HttpURLConnection open = follow(url, null, null, connectMs, readMs);
                    seenPublic(c);
                    return open;
                } catch (IOException again) {
                    // 까닭은 처음 것이 맞다 (401 = 토큰, 404 = 권한이나 파일 없음)
                    throw e;
                }
            }
        }
        HttpURLConnection open = follow(url, null, null, connectMs, readMs);
        if (m.matches()) seenPublic(c);
        return open;
    }

    /** 넘김을 직접 따라간다. 토큰은 api.github.com 에만 붙인다 */
    private static HttpURLConnection follow(String url, String tok, String accept, int connectMs, int readMs) throws IOException {
        URL u = new URL(url);
        for (int hop = 0; hop < 7; hop++) {
            if (!"https".equals(u.getProtocol())) throw new IOException("https 아님");
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(connectMs);
            c.setReadTimeout(readMs);
            if (accept != null) c.setRequestProperty("Accept", accept);
            if (tok != null && "api.github.com".equals(u.getHost())) {
                c.setRequestProperty("Authorization", "Bearer " + tok);
                c.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
            }
            int code = c.getResponseCode();
            if (code == 200) return c;
            String loc = code >= 300 && code < 400 ? c.getHeaderField("Location") : null;
            c.disconnect();
            if (loc == null) throw new HttpError(code);
            u = new URL(u, loc);
        }
        throw new IOException("넘김이 너무 많음");
    }

    /** 태그(null 이면 최신 릴리스)에서 파일 이름으로 API 주소를 찾는다 */
    private static String assetUrl(String tok, String tag, String name) throws IOException {
        try {
            JSONObject rel = new JSONObject(text(API + (tag == null ? "/releases/latest" : "/releases/tags/" + tag), tok));
            String hit = find(rel.optJSONArray("assets"), name);
            // 파일이 많은 릴리스(라디오)는 목록이 나뉘어 올 수 있다
            for (int page = 1; hit == null && page <= 10; page++) {
                JSONArray more = new JSONArray(text(API + "/releases/" + rel.getLong("id") + "/assets?per_page=100&page=" + page, tok));
                hit = find(more, name);
                if (more.length() < 100) break;
            }
            if (hit == null) throw new HttpError(404);
            return hit;
        } catch (org.json.JSONException e) {
            throw new IOException("GitHub 답을 읽지 못함");
        }
    }

    private static String find(JSONArray assets, String name) {
        if (assets == null) return null;
        for (int i = 0; i < assets.length(); i++) {
            JSONObject a = assets.optJSONObject(i);
            // uploaded 가 아니면 올리다 끊긴 파일
            if (a != null && name.equals(a.optString("name")) && "uploaded".equals(a.optString("state", "uploaded"))) return API + "/releases/assets/" + a.optLong("id");
        }
        return null;
    }

    private static String text(String api, String tok) throws IOException {
        HttpURLConnection c = follow(api, tok, "application/vnd.github+json", 15000, 20000);
        try {
            return read(c);
        } finally {
            c.disconnect();
        }
    }

    static String read(HttpURLConnection c) throws IOException {
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > 8 * 1024 * 1024) throw new IOException("답이 너무 김");
            }
            return out.toString("UTF-8");
        }
    }

    /** 최신 APK 릴리스의 태그 (토큰이 없으면 공개 API) */
    static String latestTag(Context c) throws IOException {
        String tok = token(c);
        String body;
        try {
            body = text(API + "/releases/latest", tok);
            if (tok == null) seenPublic(c);
        } catch (HttpError e) {
            // 토큰이 안 돼도(기한이 지남, GitHub 에서 지움) 저장소가 공개면 토큰 없이 된다. open() 과 같은 길
            // (12/24 QA: 파일은 공개 주소로 받으면서 새 버전 확인만 401 로 실패해 업데이트 알림이 안 떴다)
            if (tok == null) throw e;
            try {
                body = text(API + "/releases/latest", null);
                seenPublic(c);
            } catch (IOException again) {
                // 까닭은 처음 것이 맞다 (401 = 토큰, 404 = 권한)
                throw e;
            }
        }
        try {
            return new JSONObject(body).optString("tag_name", "");
        } catch (org.json.JSONException e) {
            throw new IOException("GitHub 답을 읽지 못함");
        }
    }

    /** 이 토큰으로 저장소와 Releases 를 볼 수 있나. 되면 만료일과 비공개 여부를 적어 둔다 */
    static void check(Context c, String tok) throws IOException {
        HttpURLConnection con = follow(API, tok, "application/vnd.github+json", 15000, 20000);
        String expires;
        boolean priv;
        try {
            // 예: 2027-12-24 00:00:00 UTC (만료 없는 토큰이면 머리말이 없다)
            expires = con.getHeaderField("github-authentication-token-expiration");
            priv = new JSONObject(read(con)).optBoolean("private", false);
        } catch (org.json.JSONException e) {
            throw new IOException("GitHub 답을 읽지 못함");
        } finally {
            con.disconnect();
        }
        text(API + "/releases/latest", tok);
        prefs(c).edit().putBoolean("private", priv).putString("expires", expires == null ? "" : expires).apply();
    }
}
