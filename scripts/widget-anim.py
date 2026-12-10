"""
감각 위젯 움직이기 (12/9 저녁, 사용자 「위젯 움직이는 게 좋겠다」).
폰 위젯은 그림을 차례로 넘기는 것(ViewFlipper)만 되므로 프레임을 만들고 레이아웃까지 쓴다.
  - 「연속 학습」 친구: 키위(숨쉬기 · 끄덕 · 눈 깜빡), Clawd(숨쉬기 · 깜빡 · 손 흔들기 · 두리번), 잘 때는 눈 감고 느린 숨 + z z
  - 「오늘의 단어 포스터」 불꽃: 갈래마다 다른 박자로 살랑 (세 색)
같은 그림은 한 번만 만들고 순서에서 다시 쓴다 (런처가 그림을 한 번만 풀게, 메모리 아끼기).
  python scripts/widget-anim.py [--sheet 시트.png]
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / "android/app/src/main/res"
OUT = RES / "drawable-nodpi"
LAY = RES / "layout"


def save(im, name, lossless=False, q=88):
    im.save(OUT / f"{name}.webp", "WEBP", quality=q, method=6, lossless=lossless)


# ---------------- 키위 ----------------
KIWI_EYE = (333, 109, 12)  # body.webp 테두리 자른 좌표의 눈 가운데 · 반지름


def kiwi_base():
    k = Image.open(ROOT / "public/kiwi/body.webp").convert("RGBA")
    return k.crop(k.getbbox())  # 519×327


def kiwi_closed(k):
    """눈 감기: 눈을 둘레 깃털 색으로 덮고 아래로 휜 선 하나"""
    k = k.copy()
    a = np.asarray(k).astype(np.float32)
    cx, cy, r = KIWI_EYE
    yy, xx = np.mgrid[0 : a.shape[0], 0 : a.shape[1]]
    d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    ring = (d > r + 4) & (d < r + 9) & (a[..., 3] > 200)
    col = a[ring][:, :3].mean(0)
    lid = np.clip((r + 2 - d) / 2.5, 0, 1)[..., None]
    a[..., :3] = a[..., :3] * (1 - lid) + col * lid
    k = Image.fromarray(a.astype(np.uint8))
    dr = ImageDraw.Draw(k)
    dr.arc((cx - r, cy - r * 0.9, cx + r, cy + r * 0.6), 20, 160, fill=(46, 26, 20, 255), width=3)
    return k


def kiwi_frame(k, dy=0.0, rot=0.0, W=420):
    """머리 쪽 잘라 낸 빼꼼 그림 (wa_kiwi_peek 과 같은 자리). dy = 아래로(+) 픽셀, rot = 고개(도)"""
    big = Image.new("RGBA", (k.width + 40, k.height + 40), (0, 0, 0, 0))
    big.paste(k, (20, 20), k)
    if rot:
        big = big.rotate(rot, resample=Image.BICUBIC, center=(20 + k.width * 0.45, 20 + k.height))
    x0 = 20 + int(k.width * 0.26)
    y0 = 20 - dy
    crop = big.crop((x0, int(y0), 20 + k.width, int(y0 + k.height * 0.74)))
    return crop.resize((W, int(W * crop.height / crop.width)), Image.LANCZOS)


def kiwi_frames():
    k = kiwi_base()
    kc = kiwi_closed(k)
    uniq = {}
    seq = []

    def use(name, im):
        if name not in uniq:
            uniq[name] = im
        seq.append(name)

    # 깨어 있음 (140ms × 18 ≈ 2.5초): 숨쉬기 오르내림, 끄덕 한 번, 깜빡 한 번
    bob = [0, 2, 4, 5, 4, 2]
    for i, b in enumerate(bob):
        use(f"wa_kiwi_a{b}", kiwi_frame(k, dy=b))
    use("wa_kiwi_blink", kiwi_frame(kc, dy=0))
    use("wa_kiwi_a0", None)
    for r in (2.5, 4, 2.5):
        use(f"wa_kiwi_nod{r:g}".replace(".", "_"), kiwi_frame(k, dy=1, rot=-r))
    for b in [0, 2, 4, 5, 4, 2, 0, 0]:
        use(f"wa_kiwi_a{b}", None)
    awake = seq[:]
    seq.clear()
    # 잘 때 (260ms × 12): 눈 감고 천천히 오르내림, 어둡게
    for b in [0, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1, 0]:
        name = f"wa_kiwi_z{b}"
        if name not in uniq:
            im = kiwi_frame(kc, dy=b)
            arr = np.asarray(im).astype(np.float32)
            arr[..., :3] *= 0.55
            uniq[name] = Image.fromarray(arr.astype(np.uint8))
        seq.append(name)
    return uniq, awake, seq[:]


# ---------------- Clawd (앱 clawd.ts 와 같은 18칸 × 8줄 격자) ----------------
BODY = (0xD7, 0x77, 0x57, 255)
EYE = (0x1B, 0x13, 0x10, 255)
U = 26  # 한 칸 픽셀
ROWS = (-1.0, 6.6)  # 보이는 줄 (다리와 몸 아래는 잘림)


def clawd_img(armF=0, armB=0, eyes="open", look=0, dy=0, dark=False):
    W = 18 * U
    H = int((ROWS[1] - ROWS[0]) * U)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    oy = -ROWS[0] * U + dy

    def put(c, r, w, h, col):
        d.rectangle((c * U, oy + r * U, (c + w) * U - 1, oy + (r + h) * U - 1), fill=col)

    b = tuple(int(x * 0.55) for x in BODY[:3]) + (255,) if dark else BODY
    put(3, 0, 12, 8, b)
    # 팔 3 = 만세 (몸 위로 한 칸, 12/11 widget-clawd.py 와 같은 규칙)
    put(15, -1 if armF >= 3 else 4 - armF, 2, 2, b)
    put(1, -1 if armB >= 3 else 4 - armB, 2, 2, b)
    if eyes == "closed":
        put(4, 3, 2, 1, EYE)
        put(12, 3, 2, 1, EYE)
    elif eyes == "happy":  # ^ ^ (반 칸)
        for cx in (5.5, 12.5):
            put(cx - 1.0, 3.0, 0.5, 0.5, EYE)
            put(cx - 0.5, 2.5, 0.5, 0.5, EYE)
            put(cx, 2.5, 0.5, 0.5, EYE)
            put(cx + 0.5, 3.0, 0.5, 0.5, EYE)
    else:
        put(5 + look, 2, 1, 2, EYE)
        put(12 + look, 2, 1, 2, EYE)
    return im


def clawd_frames():
    uniq = {}
    seq = []

    def use(name, **kw):
        if name not in uniq:
            uniq[name] = clawd_img(**kw)
        seq.append(name)

    # 깨어 있음 (150ms × 20 = 3초): 숨쉬기(몸이 조금씩 오르내림), 깜빡, 손 흔들기, 두리번
    for b in [0, 3, 6, 3]:
        use(f"wa_clawd_a{b}", dy=b)
    use("wa_clawd_blink", eyes="closed")
    for b in [0, 3, 6, 3]:
        use(f"wa_clawd_a{b}", dy=b)
    for f in [1, 2, 1, 2, 1, 0]:
        use(f"wa_clawd_w{f}", armF=f)
    use("wa_clawd_l1", look=1)
    use("wa_clawd_l1", look=1)
    use("wa_clawd_l-1".replace("-", "m"), look=-1)
    use("wa_clawd_lm1", look=-1)
    use("wa_clawd_a0")
    # 12/11 「모션 더 풍부하게」: 쏙 들어갔다가 튀어나와 만세 → 번갈아 만세 → 웃는 눈
    for b in [8, 20, 34, 34]:
        use(f"wa_clawd_d{b}", dy=b, eyes="closed" if b > 20 else "open")
    for b in [18, 4]:
        use(f"wa_clawd_u{b}", dy=b, armF=2, armB=2)
    for _ in range(3):
        use("wa_clawd_up", armF=3, armB=3, eyes="happy")
    for _ in range(2):
        use("wa_clawd_hf", armF=3, eyes="happy")
        use("wa_clawd_hf", armF=3, eyes="happy")
        use("wa_clawd_hb", armB=3, eyes="happy")
        use("wa_clawd_hb", armB=3, eyes="happy")
    use("wa_clawd_hp", eyes="happy")
    use("wa_clawd_hp", eyes="happy")
    for b in [0, 3, 6, 3]:
        use(f"wa_clawd_a{b}", dy=b)
    awake = seq[:]
    seq.clear()
    for b in [0, 2, 4, 6, 8, 8, 6, 4, 2, 0]:
        use(f"wa_clawd_z{b}", eyes="closed", dy=b, dark=True)
    return uniq, awake, seq[:]


# ---------------- 포스터 불꽃 살랑 ----------------
POSTER = {
    1: ["#F08A6E", "#F6C08A", "#7FE0B0", "#7CB8F2"],
    2: ["#B58CFF", "#FF8DC7", "#FFD28A", "#FF9E7A"],
    3: ["#4FD1C5", "#B8F27C", "#7CC4FF", "#9F8CFF"],
}
PW, PH = 640, 320
NF = 8


def hexrgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i : i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def palette(stops, t):
    cs = np.array([hexrgb(s) for s in stops])
    t = np.clip(t, 0, 1) * (len(cs) - 1)
    i = np.clip(np.floor(t).astype(int), 0, len(cs) - 2)
    f = (t - i)[..., None]
    return cs[i] * (1 - f) + cs[i + 1] * f


def tongues(seed):
    rng = np.random.default_rng(seed)
    out = []
    n = 9
    for i in range(n):
        u = i / (n - 1)
        out.append(
            dict(
                u=u,
                ang=math.radians(-172 + u * 118 + rng.uniform(-5, 5)),
                L=rng.uniform(0.75, 1.15),
                sx=0.80 + 0.18 * u + rng.uniform(-0.03, 0.03),
                bend=rng.uniform(0.18, 0.32),
                w0=rng.uniform(0.035, 0.06),
                ph=rng.uniform(0, 2 * math.pi),
            )
        )
    return out


def flame_frame(stops, ts, phase):
    S = 2
    w, h = PW, PH
    W, H = w * S, h * S
    mask = Image.new("L", (W, H), 0)
    tmap = Image.new("L", (W, H), 0)
    inner = Image.new("L", (W, H), 0)
    dm, dt, di = ImageDraw.Draw(mask), ImageDraw.Draw(tmap), ImageDraw.Draw(inner)
    for p in ts:
        s = math.sin(phase + p["ph"])
        ang = p["ang"] + math.radians(3.2) * s  # 갈래마다 다른 박자로 좌우로
        bend = p["bend"] * (1 + 0.22 * math.sin(phase * 1 + p["ph"] + 1.3))
        L = H * p["L"] * (1 + 0.04 * math.sin(phase + p["ph"] + 2.1))
        sx, sy = W * p["sx"], H * 1.08
        ex, ey = sx + math.cos(ang) * L, sy + math.sin(ang) * L
        mx = (sx + ex) / 2 + math.cos(ang + math.pi / 2) * bend * L
        my = (sy + ey) / 2 + math.sin(ang + math.pi / 2) * bend * L
        w0 = H * p["w0"]
        for k in range(220):
            t = k / 219
            x = (1 - t) ** 2 * sx + 2 * (1 - t) * t * mx + t * t * ex
            y = (1 - t) ** 2 * sy + 2 * (1 - t) * t * my + t * t * ey
            r = w0 * math.sin(math.pi * min(1, t * 1.05)) ** 0.9
            if r < 0.6:
                continue
            dm.ellipse((x - r, y - r, x + r, y + r), fill=255)
            dt.ellipse((x - r, y - r, x + r, y + r), fill=int(255 * min(1, t * 0.85 + p["u"] * 0.25)))
            ri = r * 0.42
            if ri > 0.6:
                x2 = x + math.cos(ang + math.pi / 2) * r * 0.25
                y2 = y + math.sin(ang + math.pi / 2) * r * 0.25
                di.ellipse((x2 - ri, y2 - ri, x2 + ri, y2 + ri), fill=255)
    m = np.asarray(mask.resize((w, h), Image.LANCZOS), np.float32) / 255
    t = np.asarray(tmap.resize((w, h), Image.LANCZOS), np.float32) / 255
    inn = np.asarray(inner.resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.5)), np.float32) / 255
    col = palette(stops, t) * (1 - inn[..., None] * 0.6) + palette(stops, np.clip(t + 0.3, 0, 1)) * (inn[..., None] * 0.6)
    xx = np.mgrid[0:h, 0:w][1].astype(np.float32)
    fade = np.clip((xx / w - 0.42) / 0.2, 0, 1)
    a = m * fade
    g = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(h * 0.045)), np.float32) / 255
    # 빛 번짐까지 한 장에 (어두운 바탕 위에 얹는 투명 그림)
    gcol = np.asarray(Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(h * 0.03)), np.float32)
    alpha = np.maximum(a, g * 0.5)
    rgb = (col * a[..., None] + gcol * (alpha - a)[..., None]) / np.maximum(alpha, 1e-4)[..., None]
    rgba = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


def poster_bg():
    rng = np.random.default_rng(1209)
    img = np.full((PH, PW, 3), 22, np.float32) + rng.normal(0, 9, (PH, PW, 1))
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))


# ---------------- 레이아웃 쓰기 ----------------
HEAD = '<?xml version="1.0" encoding="utf-8"?>\n'


def flipper(fid, names, interval, attrs):
    kids = "".join(
        f'\n        <ImageView\n            android:layout_width="match_parent"\n            android:layout_height="match_parent"\n            android:contentDescription="@null"\n            android:scaleType="fitEnd"\n            android:src="@drawable/{n}" />\n'
        for n in names
    )
    return f'''    <ViewFlipper
        android:id="@+id/{fid}"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
{attrs}        android:autoStart="true"
        android:flipInterval="{interval}">{kids}    </ViewFlipper>
'''


ZZ = '''    <ViewFlipper
        android:id="@+id/wa_zz"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_gravity="top|end"
        android:layout_marginTop="38dp"
        android:layout_marginEnd="14dp"
        android:autoStart="true"
        android:flipInterval="700">
''' + "".join(
    f'''
        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="{t}"
            android:textColor="#CCFFFFFF"
            android:textSize="13sp"
            android:textStyle="bold" />
'''
    for t in ["z", "z z", "z z z", "   "]
) + "    </ViewFlipper>\n"


def streak_layout(name, who, names, interval, sleep):
    char_attrs = (
        '        android:layout_marginTop="58dp"\n'
        if who == "kiwi"
        else '        android:layout_marginStart="12dp"\n        android:layout_marginTop="74dp"\n        android:layout_marginEnd="12dp"\n'
    )
    body = f'''{HEAD}<!-- 감각 위젯 「연속 학습」 움직이는 판 ({who}{", 잘 때" if sleep else ""}). scripts/widget-anim.py 가 만든다 (손으로 고치지 말 것). DuoWidgetStreakArt -->
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/w_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/wa_round"
    android:clipToOutline="true">

    <ImageView
        android:id="@+id/wa_bg"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:contentDescription="@null"
        android:scaleType="centerCrop"
        android:src="@drawable/{"wa_streak_night" if sleep else "wa_streak_calm"}" />

{flipper("wa_char", names, interval, char_attrs)}
    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_horizontal"
        android:orientation="vertical"
        android:paddingTop="12dp">

        <TextView
            android:id="@+id/wa_label"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:maxLines="1"
            android:shadowColor="#40000000"
            android:shadowDy="1"
            android:shadowRadius="4"
            android:text="연속 학습"
            android:textColor="#F2FFFFFF"
            android:textSize="13sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/wa_num"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:fontFamily="sans-serif-black"
            android:includeFontPadding="false"
            android:maxLines="1"
            android:shadowColor="#40000000"
            android:shadowDy="2"
            android:shadowRadius="8"
            android:text="0"
            android:textColor="#FFFFFFFF"
            android:textSize="44sp" />
    </LinearLayout>
{ZZ if sleep else ""}</FrameLayout>
'''
    (LAY / f"{name}.xml").write_text(body, encoding="utf-8")


def poster_layout(k, names):
    ink = {1: "#F08A6E", 2: "#FF8DC7", 3: "#7FE0B0"}[k]
    src = (LAY / "widget_art_poster.xml").read_text(encoding="utf-8")
    # 정지 판(widget_art_poster)을 바탕으로: 그림 자리를 어두운 바탕 + 불꽃 넘기기로 바꾼다
    static = '''    <ImageView
        android:id="@+id/wa_bg"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:contentDescription="@null"
        android:scaleType="centerCrop"
        android:src="@drawable/wa_poster_1" />
'''
    assert static in src, "widget_art_poster.xml 의 그림 자리가 바뀌었다"
    kids = "".join(
        f'\n        <ImageView\n            android:layout_width="match_parent"\n            android:layout_height="match_parent"\n            android:contentDescription="@null"\n            android:scaleType="centerCrop"\n            android:src="@drawable/{n}" />\n'
        for n in names
    )
    anim = f'''    <ImageView
        android:id="@+id/wa_bg"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:contentDescription="@null"
        android:scaleType="centerCrop"
        android:src="@drawable/wa_poster_bg" />

    <ViewFlipper
        android:id="@+id/wa_flames"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:autoStart="true"
        android:flipInterval="150">{kids}    </ViewFlipper>
'''
    out = src.replace(static, anim)
    out = out.replace('android:textColor="#F08A6E"', f'android:textColor="{ink}"')
    out = out.replace("<!--\n  감각 위젯 「오늘의 단어」 포스터 4x2", f"<!--\n  scripts/widget-anim.py 가 widget_art_poster.xml 에서 만든 움직이는 판 (불꽃 {k}, 손으로 고치지 말 것).\n  감각 위젯 「오늘의 단어」 포스터 4x2", 1)
    (LAY / f"widget_art_poster_{k}.xml").write_text(out, encoding="utf-8")


def main():
    made = {}
    ku, kaw, ksl = kiwi_frames()
    cu, caw, csl = clawd_frames()
    for n, im in ku.items():
        save(im, n, q=90)
    for n, im in cu.items():
        save(im, n, lossless=True)
    made.update(ku)
    made.update(cu)
    streak_layout("widget_art_streak_kiwi", "kiwi", kaw, 140, False)
    streak_layout("widget_art_streak_kiwi_z", "kiwi", ksl, 260, True)
    streak_layout("widget_art_streak_clawd", "clawd", caw, 150, False)
    streak_layout("widget_art_streak_clawd_z", "clawd", csl, 260, True)
    save(poster_bg(), "wa_poster_bg", q=85)
    for k, stops in POSTER.items():
        ts = tongues(k * 101)
        names = []
        for i in range(NF):
            n = f"wa_flame{k}_f{i}"
            im = flame_frame(stops, ts, 2 * math.pi * i / NF)
            save(im, n, q=86)
            made[n] = im
            names.append(n)
        poster_layout(k, names)
    if "--sheet" in sys.argv:
        dst = Path(sys.argv[sys.argv.index("--sheet") + 1])
        ims = [made[n] for n in kaw[:12]] + [made[n] for n in caw[:12]] + [made[n] for n in csl[:4]]
        th = []
        for im in ims:
            t = Image.new("RGBA", (230, 120), (60, 60, 70, 255))
            c = im.copy()
            c.thumbnail((220, 110))
            t.paste(c, ((230 - c.width) // 2, 120 - c.height), c)
            th.append(t)
        sheet = Image.new("RGBA", (230 * 7, 120 * 4 + 340 * 2), (40, 40, 40, 255))
        for i, t in enumerate(th):
            sheet.paste(t, ((i % 7) * 230, (i // 7) * 120))
        bg = poster_bg().convert("RGBA")
        for i in range(4):
            f = Image.alpha_composite(bg, made[f"wa_flame1_f{i*2}"])
            sheet.paste(f.resize((400, 200)), ((i % 4) * 402, 120 * 4 + 20))
        for i in range(3):
            f = Image.alpha_composite(bg, made[f"wa_flame{i+1}_f0"])
            sheet.paste(f.resize((400, 200)), (i * 402, 120 * 4 + 360))
        sheet.save(dst)
    print("frames", len(made), "kiwi", len(kaw), len(ksl), "clawd", len(caw), len(csl))


if __name__ == "__main__":
    main()
