"""
감각 위젯(12/9 저녁) 바탕 그림 만들기: 그라데이션 + 빛 번짐 + 결(grain), 불꽃 띠, 크게 잘린 친구.
돈 드는 그림 생성 없이 numpy 로 그린다. 결과는 android/app/src/main/res/drawable-nodpi/wa_*.webp
  python scripts/widget-art.py            # 만들기
  python scripts/widget-art.py --sheet X  # 한눈에 보는 시트 png 도 X 에 저장
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "android/app/src/main/res/drawable-nodpi"
RNG = np.random.default_rng(20261209)


def hexrgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i : i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def grain(img, amt=7.0):
    n = RNG.normal(0, amt, img.shape[:2])[..., None]
    return np.clip(img + n, 0, 255)


def save(arr, name, q=88):
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    im.save(OUT / f"{name}.webp", "WEBP", quality=q, method=6)
    return im


def vgrad(w, h, top, bottom, glow=None):
    """세로 그라데이션 + (선택) 위쪽 빛 번짐 (가운데가 밝다)"""
    y = np.linspace(0, 1, h)[:, None, None]
    img = hexrgb(top) * (1 - y) + hexrgb(bottom) * y
    img = np.repeat(img, w, axis=1)
    if glow:
        col, cx, cy, r, a = glow
        yy, xx = np.mgrid[0:h, 0:w]
        d = np.sqrt(((xx - cx * w) / (r * w)) ** 2 + ((yy - cy * h) / (r * h)) ** 2)
        k = np.clip(1 - d, 0, 1)[..., None] ** 2 * a
        img = img * (1 - k) + hexrgb(col) * k
    return img


# ---------- 연속 학습 2x2 바탕 (상태 넷) ----------
STREAK = {
    # 오늘 공부함: 노을 (복숭아 → 장미)
    "wa_streak_warm": ("#F4B183", "#C2566C", ("#FFE3C2", 0.5, 0.2, 0.75, 0.55)),
    # 아직 오늘 전: 레퍼런스처럼 차분한 모브 → 먼지 낀 장미
    "wa_streak_calm": ("#A6949E", "#C77C7B", ("#D9C7CF", 0.5, 0.15, 0.7, 0.45)),
    # 저녁까지 공부 전 (배고픔): 남색 밤
    "wa_streak_night": ("#232447", "#4B3767", ("#6C5BA8", 0.3, 0.1, 0.6, 0.35)),
    # 연속 0일: 잿빛 라일락
    "wa_streak_zero": ("#8E8A9B", "#6F6A80", ("#B5B0C4", 0.5, 0.2, 0.7, 0.4)),
}


def streak_bgs():
    out = {}
    for name, (top, bottom, glow) in STREAK.items():
        img = vgrad(480, 480, top, bottom, glow)
        if name == "wa_streak_night":
            # 별 몇 개
            for _ in range(26):
                x, y = RNG.integers(0, 480), RNG.integers(0, 260)
                r = RNG.choice([1, 1, 1, 2])
                b = RNG.uniform(140, 230)
                img[max(0, y - r) : y + r, max(0, x - r) : x + r] = b
        out[name] = save(grain(img, 6.5), name)
    return out


# ---------- 오늘의 단어 포스터 4x2: 어두운 결 바탕 + 오른쪽 불꽃 띠 ----------
POSTER = {
    # 산호 · 연두 · 하늘 (레퍼런스 쪽)
    "wa_poster_1": ["#F08A6E", "#F6C08A", "#7FE0B0", "#7CB8F2"],
    # 보라 · 분홍 · 금
    "wa_poster_2": ["#B58CFF", "#FF8DC7", "#FFD28A", "#FF9E7A"],
    # 청록 · 라임 · 하늘
    "wa_poster_3": ["#4FD1C5", "#B8F27C", "#7CC4FF", "#9F8CFF"],
}


def palette(stops, t):
    cs = np.array([hexrgb(s) for s in stops])
    t = np.clip(t, 0, 1) * (len(cs) - 1)
    i = np.clip(np.floor(t).astype(int), 0, len(cs) - 2)
    f = (t - i)[..., None]
    return cs[i] * (1 - f) + cs[i + 1] * f


def flames(w, h, stops):
    """오른쪽 아래에서 부채꼴로 솟는 불꽃 혀 여러 갈래. 가운데가 굵고 양 끝이 뾰족, 안쪽에 다른 색 띠"""
    from PIL import ImageDraw

    S = 2  # 두 배로 그리고 줄여서 가장자리를 매끈하게
    W, H = w * S, h * S
    mask = Image.new("L", (W, H), 0)
    tmap = Image.new("L", (W, H), 0)
    inner = Image.new("L", (W, H), 0)
    dm, dt, di = ImageDraw.Draw(mask), ImageDraw.Draw(tmap), ImageDraw.Draw(inner)
    n = 9
    for i in range(n):
        u = i / (n - 1)
        ang = math.radians(-172 + u * 118 + RNG.uniform(-5, 5))  # 왼쪽 위 ~ 위
        L = H * RNG.uniform(0.75, 1.15)
        sx = W * (0.80 + 0.18 * u + RNG.uniform(-0.03, 0.03))
        sy = H * 1.08
        ex, ey = sx + math.cos(ang) * L, sy + math.sin(ang) * L
        # 휘어지게: 가운데 조절점을 옆으로
        bend = RNG.uniform(0.18, 0.32) * L
        mx, my = (sx + ex) / 2 + math.cos(ang + math.pi / 2) * bend, (sy + ey) / 2 + math.sin(ang + math.pi / 2) * bend
        w0 = H * RNG.uniform(0.035, 0.06)
        for k in range(260):
            t = k / 259
            x = (1 - t) ** 2 * sx + 2 * (1 - t) * t * mx + t * t * ex
            y = (1 - t) ** 2 * sy + 2 * (1 - t) * t * my + t * t * ey
            r = w0 * math.sin(math.pi * min(1, t * 1.05)) ** 0.9
            if r < 0.6:
                continue
            dm.ellipse((x - r, y - r, x + r, y + r), fill=255)
            dt.ellipse((x - r, y - r, x + r, y + r), fill=int(255 * min(1, t * 0.85 + u * 0.25)))
            ri = r * 0.42
            if ri > 0.6:
                x2 = x + math.cos(ang + math.pi / 2) * r * 0.25
                y2 = y + math.sin(ang + math.pi / 2) * r * 0.25
                di.ellipse((x2 - ri, y2 - ri, x2 + ri, y2 + ri), fill=255)
    mask = np.asarray(mask.resize((w, h), Image.LANCZOS), np.float32) / 255
    t = np.asarray(tmap.resize((w, h), Image.LANCZOS), np.float32) / 255
    inn = np.asarray(inner.resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(2.2)), np.float32) / 255
    col = palette(stops, t)
    col2 = palette(stops, np.clip(t + 0.3, 0, 1))
    layer = col * (1 - inn[..., None] * 0.6) + col2 * (inn[..., None] * 0.6)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    fade = np.clip((xx / w - 0.42) / 0.2, 0, 1)
    alpha = mask * fade
    glow = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(h * 0.045))
    glow = np.asarray(glow, np.float32) / 255
    return layer, alpha, glow


def posters():
    out = {}
    w, h = 960, 480
    for name, stops in POSTER.items():
        bg = np.full((h, w, 3), 22, np.float32)
        layer, a, g = flames(w, h, stops)
        img = bg * (1 - g[..., None] * 0.55) + layer * (g[..., None] * 0.55)
        img = img * (1 - a[..., None]) + layer * a[..., None]
        out[name] = save(grain(img, 9), name)
    return out


# ---------- 크게 잘린 친구 (아래가 잘려 머리만 빼꼼) ----------
def peeks():
    out = {}
    kiwi = Image.open(ROOT / "public/kiwi/body.webp").convert("RGBA")
    kiwi = kiwi.crop(kiwi.getbbox())  # 519×327
    # 머리 쪽 위 74% (몸 아래가 잘려 빼꼼 보이게)
    k = kiwi.crop((int(kiwi.width * 0.26), 0, kiwi.width, int(kiwi.height * 0.74)))  # 머리 쪽만 크게
    k = k.resize((420, int(420 * k.height / k.width)), Image.LANCZOS)
    out["wa_kiwi_peek"] = k
    clawd = Image.open(OUT / "widget_clawd_show_f0.png").convert("RGBA")
    clawd = clawd.crop(clawd.getbbox())
    c = clawd.crop((0, 0, clawd.width, int(clawd.height * 0.66)))
    c = c.resize((c.width * 4, c.height * 4), Image.NEAREST)
    out["wa_clawd_peek"] = c
    for name, im in list(out.items()):
        # 배고플 때: 어둡게 + 눈 감은 느낌은 글자(z z)로
        a = np.asarray(im, np.float32)
        dark = a.copy()
        dark[..., :3] *= 0.55
        out[name + "_sleep"] = Image.fromarray(dark.astype(np.uint8))
    for name, im in out.items():
        im.save(OUT / f"{name}.webp", "WEBP", quality=90, method=6, lossless=name.startswith("wa_clawd"))
    return out


def main():
    s = streak_bgs()
    p = posters()
    k = peeks()
    if "--sheet" in sys.argv:
        dst = Path(sys.argv[sys.argv.index("--sheet") + 1])
        sheet = Image.new("RGB", (1960, 1000), (40, 40, 40))
        x = 0
        for name, im in s.items():
            t = im.resize((240, 240))
            sheet.paste(t, (x, 0))
            x += 250
        y = 260
        for i, (name, im) in enumerate(p.items()):
            sheet.paste(im.resize((640, 320)), ((i % 3) * 650, y))
        y = 600
        x = 0
        for name, im in k.items():
            t = im.copy()
            t.thumbnail((300, 300))
            sheet.paste(t, (x, y), t)
            x += 320
        sheet.save(dst)
    print("ok", len(s) + len(p) + len(k))


if __name__ == "__main__":
    main()
