"""
위젯 키위 프레임 만들기 (앱 홈 KiwiStage 와 같은 셈: 몸 그림 + 코드 다리 + 게임 동작 띠 그림)
안드로이드 위젯은 캔버스 애니메이션을 못 돌리니, 장면을 PNG 로 만들어 ViewFlipper 가 넘기게 한다.

  python scripts/widget-kiwi-frames.py

묶음 셋 (위젯마다 다른 동작):
  walk  → widget_kiwi_f*.png      (2x1·4x1)  서 있기 → 제자리 걸음 → 콕 쪼기
  nap   → widget_kiwi_nap_f*.png  (4x2)      걷기 → 엎드려 자기(z z) → 일어나기
  show  → widget_kiwi_show_f*.png (4x5)      걷기 → 폴짝 → 기지개 → 끄덕 → 엎드려 자기
레이아웃(res/layout/widget_kiwi*.xml)도 함께 만든다.
"""
import json
import math
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BODY = os.path.join(ROOT, 'public', 'kiwi', 'body.webp')
OUT = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'drawable-nodpi')

SS = 4  # 슈퍼샘플링
KK = 96 * SS  # k 한 칸의 픽셀
HIP = (0.02, -0.15)
LEG = (232, 151, 46, 255)  # #E8972E


def measure(img):
    """KiwiStage.measure 와 같은 셈"""
    w, h = img.size
    a = img.getchannel('A').load()
    on = lambda x, y: a[x, y] > 60
    x0, x1, y1, tip_y = w, 0, 0, 0
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            if on(x, y):
                x0 = min(x0, x)
                if x > x1:
                    x1, tip_y = x, y
                y1 = max(y1, y)
    sx = n = 0
    for y in range(y1 - round(h * 0.02), y1 + 1):
        for x in range(x0, x1 + 1):
            if 0 <= y < h and on(x, y):
                sx += x
                n += 1
    xb = sx / n if n else (x0 + x1) / 2
    sc = 1.21 / max(1, x1 - x0)
    BOT = -0.12
    bx = (x1 - xb) * sc - HIP[0]
    by = BOT - (y1 - tip_y) * sc - HIP[1]
    R = math.hypot(bx, by)
    tilt = math.asin(min(0.95, -HIP[1] / R)) + math.atan2(-by, bx)
    return dict(x=-xb * sc, y=BOT - y1 * sc, w=w * sc, h=h * sc, tilt=tilt)


def mat_mul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(3)) for j in range(3)] for i in range(3)]


def T(x, y):
    return [[1, 0, x], [0, 1, y], [0, 0, 1]]


def Rm(t):
    c, s = math.cos(t), math.sin(t)
    return [[c, -s, 0], [s, c, 0], [0, 0, 1]]


def S(sx, sy):
    return [[sx, 0, 0], [0, sy, 0], [0, 0, 1]]


def inv(m):
    a, b, c = m[0]
    d, e, f = m[1]
    det = a * e - b * d
    return [[e / det, -b / det, (b * f - c * e) / det], [-d / det, a / det, (c * d - a * f) / det], [0, 0, 1]]


def frame(img, spr, W, H, gx, gy, st=0.0, peck=0.0):
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(canvas)
    bob = abs(st) * 0.035 * KK
    # 그림자
    d.ellipse([gx - KK * 0.42, gy + 0.02 * KK - KK * 0.07, gx + KK * 0.42, gy + 0.02 * KK + KK * 0.07], fill=(0, 0, 0, 70))
    # 다리 (drawLegs)
    for hx, sgn in ((-0.1, -1), (0.1, 1)):
        fx = hx * KK + sgn * st * 0.09 * KK
        fy = -max(0, sgn * st) * 0.05 * KK
        def line(p, q, wdt):
            p = (gx + p[0], gy + p[1])
            q = (gx + q[0], gy + q[1])
            d.line([p, q], fill=LEG, width=int(wdt))
            r = wdt / 2
            for (x, y) in (p, q):
                d.ellipse([x - r, y - r, x + r, y + r], fill=LEG)
        line((hx * KK, -0.16 * KK - bob), (fx, fy), 0.035 * KK)
        for tx, ty in ((0.13, -0.005), (0.12, 0.04), (0.075, 0.072), (-0.03, 0.012)):
            line((fx, fy), (fx + tx * KK, fy + ty * KK), 0.045 * KK)
    # 몸: 그림 좌표 → 캔버스 좌표
    m = T(gx, gy)
    m = mat_mul(m, T(0, -bob))
    if peck:
        m = mat_mul(m, T(HIP[0] * KK, HIP[1] * KK))
        m = mat_mul(m, Rm(peck * spr['tilt']))
        m = mat_mul(m, T(-HIP[0] * KK, -HIP[1] * KK))
    if st:
        m = mat_mul(m, T(0, -0.15 * KK))
        m = mat_mul(m, Rm(st * 0.035))
        m = mat_mul(m, T(0, 0.15 * KK))
    w, h = img.size
    m = mat_mul(m, T(spr['x'] * KK, spr['y'] * KK))
    m = mat_mul(m, S(spr['w'] * KK / w, spr['h'] * KK / h))
    iv = inv(m)
    body = img.transform((W, H), Image.AFFINE, (iv[0][0], iv[0][1], iv[0][2], iv[1][0], iv[1][1], iv[1][2]), resample=Image.BICUBIC)
    canvas.alpha_composite(body)
    return canvas


ACTS = json.load(open(os.path.join(ROOT, 'src', 'data', 'kiwi-acts.json'), encoding='utf-8'))
SHEETS = {}
FONT = None


def act_frame(img, spr, W, H, gx, gy, act, i, z=0.0):
    """게임 동작 띠 그림의 i 번째 장면을 몸 그림과 같은 자리에 (KiwiStage 의 drawImage 와 같은 셈)"""
    global FONT
    a = ACTS[act]
    if act not in SHEETS:
        SHEETS[act] = Image.open(os.path.join(ROOT, 'public', 'kiwi', f'{act}.webp')).convert('RGBA')
    sh = SHEETS[act]
    canvas = frame(img, spr, W, H, gx, gy) if a['legs'] else Image.new('RGBA', (W, H), (0, 0, 0, 0))
    if a['legs']:
        # 다리만 남기고 몸은 동작 그림으로: 몸 없는 판에 다리만 다시 그린다
        canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(canvas)
        d.ellipse([gx - KK * 0.42, gy + 0.02 * KK - KK * 0.07, gx + KK * 0.42, gy + 0.02 * KK + KK * 0.07], fill=(0, 0, 0, 70))
        for hx in (-0.1, 0.1):
            for (p, q, wdt) in [((hx * KK, -0.16 * KK), (hx * KK, 0), 0.035 * KK)] + [((hx * KK, 0), (hx * KK + tx * KK, ty * KK), 0.045 * KK) for tx, ty in ((0.13, -0.005), (0.12, 0.04), (0.075, 0.072), (-0.03, 0.012))]:
                p2 = (gx + p[0], gy + p[1])
                q2 = (gx + q[0], gy + q[1])
                d.line([p2, q2], fill=LEG, width=int(wdt))
                r = wdt / 2
                for (x, y) in (p2, q2):
                    d.ellipse([x - r, y - r, x + r, y + r], fill=LEG)
    else:
        d = ImageDraw.Draw(canvas)
        d.ellipse([gx - KK * 0.42, gy + 0.02 * KK - KK * 0.07, gx + KK * 0.42, gy + 0.02 * KK + KK * 0.07], fill=(0, 0, 0, 70))
    fw, fh = a['fw'], a['fh']
    c, r = i % a['cols'], i // a['cols']
    cell = sh.crop((int(c * fw), int(r * fh), int((c + 1) * fw), int((r + 1) * fh)))
    u = spr['w'] / img.width
    dw, dh = a['dw'] * u * KK, a['dh'] * u * KK
    cell = cell.resize((max(1, int(dw)), max(1, int(dh))), Image.LANCZOS)
    canvas.alpha_composite(cell, (int(gx + spr['x'] * KK + a['ox'] * u * KK), int(gy + spr['y'] * KK + a['oy'] * u * KK)))
    if z:
        # 잘 때 z z (게임 drawSleep 과 같은 색)
        FONT = FONT or {}
        d = ImageDraw.Draw(canvas)
        for j in range(2):
            ph = (z + j * 0.5) % 1
            size = int(KK * (0.18 + j * 0.07))
            if size not in FONT:
                FONT[size] = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', size)
            alpha = int(255 * math.sin(ph * math.pi))
            x = gx + (0.3 + ph * 0.25 + j * 0.12) * KK
            y = gy - (0.75 + ph * 0.45 + j * 0.1) * KK
            d.text((x, y), 'Z' if j else 'z', font=FONT[size], fill=(255, 248, 234, alpha), stroke_width=int(KK * 0.02), stroke_fill=(70, 48, 28, int(alpha * 0.45)))
    return canvas


def save_set(name, frames, W, H):
    # 한 묶음의 모든 장면을 같은 자리로 자른다 (넘길 때 흔들리지 않게)
    box = None
    for f in frames:
        b = f.getchannel('A').getbbox()
        if not b:
            continue
        box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    pad = 2 * SS
    box = (max(0, box[0] - pad), max(0, box[1] - pad), min(W, box[2] + pad), min(H, box[3] + pad))
    prefix = 'widget_kiwi' if name == 'walk' else f'widget_kiwi_{name}'
    for old in os.listdir(OUT):
        if old.startswith(prefix + '_f') and old.endswith('.png'):
            os.remove(os.path.join(OUT, old))
    for i, f in enumerate(frames):
        c = f.crop(box)
        c = c.resize((c.width // SS, c.height // SS), Image.LANCZOS)
        c.save(os.path.join(OUT, f'{prefix}_f{i}.png'), optimize=True)
    # 레이아웃: ViewFlipper 가 장면을 넘긴다
    items = ''.join(f"""
    <ImageView
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:contentDescription="@null"
        android:scaleType="fitCenter"
        android:src="@drawable/{prefix}_f{i}" />
""" for i in range(len(frames)))
    lay = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'layout', f'{prefix}.xml')
    open(lay, 'w', encoding='utf-8', newline='\n').write(f"""<?xml version="1.0" encoding="utf-8"?>
<!-- 위젯 키위 「{name}」: 장면 {len(frames)}장을 넘겨서 움직인다. scripts/widget-kiwi-frames.py 가 만든다 (손으로 고치지 말 것) -->
<ViewFlipper xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/w_kiwi"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:autoStart="true"
    android:flipInterval="190">
{items}</ViewFlipper>
""")
    print(name, len(frames), 'frames', c.size)


def main():
    img = Image.open(BODY).convert('RGBA')
    spr = measure(img)
    W, H = int(KK * 2.6), int(KK * 1.9)
    gx, gy = int(KK * 1.0), int(KK * 1.65)
    walk = lambda: [frame(img, spr, W, H, gx, gy)] + [frame(img, spr, W, H, gx, gy, math.sin(i * math.pi / 3)) for i in range(1, 7)]
    stand = lambda: frame(img, spr, W, H, gx, gy)

    def act(name, every=3, z=False):
        n = ACTS[name]['n']
        out = []
        for k, i in enumerate(range(0, n, every)):
            zz = 0.0
            if z and 0.25 * n < i < 0.85 * n:
                zz = (k * 0.18) % 1 or 0.01
            out.append(act_frame(img, spr, W, H, gx, gy, name, i, zz))
        return out

    # walk: 원래 10장 그대로
    save_set('walk', walk() + [stand(), frame(img, spr, W, H, gx, gy, 0, 0.6), frame(img, spr, W, H, gx, gy, 0, 1.0)], W, H)
    # nap: 걷다가 엎드려 자고(z z) 일어난다 — 자는 동안은 조금 더 오래
    nap = act('sidenap', 3, z=True)
    mid = nap[6:13]
    save_set('nap', walk() + [stand()] + nap[:13] + mid + mid + nap[13:], W, H)
    # show: 걷기 → 폴짝 → 기지개 → 끄덕 → 인사 → 엎드려 자기
    save_set('show', walk() + act('joy', 4) + [stand()] + act('stretch', 4) + act('nod', 4) + act('bow', 4) + act('sidenap', 4, z=True), W, H)


if __name__ == '__main__':
    main()
