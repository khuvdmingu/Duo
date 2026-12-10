"""
위젯 키위 프레임 만들기 (앱 홈 KiwiStage 와 같은 셈: 몸 그림 + 코드 다리 + 게임 동작 띠 그림)
안드로이드 위젯은 캔버스 애니메이션을 못 돌리니, 장면을 PNG 로 만들어 ViewFlipper 가 넘기게 한다.

  python scripts/widget-kiwi-frames.py

묶음 셋 (위젯마다 다른 동작):
  walk  → widget_kiwi_f*.png      (2x1·4x1)  서 있기 → 제자리 걸음 → 콕 쪼기
  nap   → widget_kiwi_nap_f*.png  (4x2)      걷기 → 엎드려 자기(z z) → 일어나기
  show  → widget_kiwi_show_f*.png (4x5)      걷기 → 폴짝 → 기지개 → 끄덕 → 엎드려 자기
레이아웃(res/layout/widget_kiwi*.xml)도 함께 만든다.

  python scripts/widget-kiwi-frames.py listen
듣기 위젯 (12/7): Clawd·버섯이가 헤드폰을 쓰고 박자에 맞춰 까딱이며 음표가 떠오른다
  → widget_clawd_listen_f*.png · widget_mushroom_listen_f*.png
  칸 모양은 scripts/widget-pixel-listen.mjs 가 앱의 src/components/clawd.ts 로 만든다 (node 필요). 키위 듣기 장면은 아직 없음
"""
import subprocess
import sys
import json
import math
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BODY = os.path.join(ROOT, 'public', 'kiwi', 'body.webp')
# 게임의 잠든 키위 그림 (kiwi-footprints assets/kiwi-sleep.webp 와 같은 파일)
SLEEP = os.path.join(ROOT, 'public', 'kiwi', 'sleep.webp')
FLIP_MS = 110  # 장면 넘기는 간격 (짧을수록 부드럽다)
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
        draw_z(canvas, gx, gy, z)
    return canvas


def draw_z(canvas, gx, gy, z, lift=0.0, dx=0.0):
    """잘 때 z z (게임 drawSleep 과 같은 색). z = 0~1 떠오르는 단계.
    글자는 따로 그린 판을 겹친다 (바로 그리면 반투명 글자가 몸 그림에 구멍을 낸다)"""
    global FONT
    FONT = FONT or {}
    layer = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for j in range(2):
        ph = (z + j * 0.5) % 1
        size = int(KK * (0.18 + j * 0.07))
        if size not in FONT:
            FONT[size] = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', size)
        alpha = int(255 * math.sin(ph * math.pi))
        x = gx + (0.3 + dx + ph * 0.25 + j * 0.12) * KK
        y = gy - (0.75 + lift + ph * 0.45 + j * 0.1) * KK
        d.text((x, y), 'Z' if j else 'z', font=FONT[size], fill=(255, 248, 234, alpha), stroke_width=int(KK * 0.02), stroke_fill=(70, 48, 28, int(alpha * 0.45)))
    canvas.alpha_composite(layer)


def measure_sleep(img):
    """게임 setKiwiSleep 과 같은 셈: 꼬리~부리 끝 = 1.16k, 몸 40% 자리가 발 자리, 바닥은 그림 아래 끝"""
    w, h = img.size
    a = img.getchannel('A').load()
    x0, x1, y1 = w, 0, 0
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            if a[x, y] > 60:
                x0, x1, y1 = min(x0, x), max(x1, x), max(y1, y)
    sc = 1.16 / max(1, x1 - x0)
    xm = x0 + (x1 - x0) * 0.4
    return {'x': -xm * sc, 'y': 0.03 - y1 * sc, 'w': w * sc, 'h': h * sc}


def sleep_frame(simg, sspr, W, H, gx, gy, breath=0.0, sit=1.0, z=0.0):
    """게임 drawSleep: 바닥에 붙어 숨 쉬듯 위아래로 부풀고(±1.8%), 막 앉을 땐 8% 늘었다 눌린다. 다리는 없다"""
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(canvas)
    d.ellipse([gx - KK * 0.5, gy + 0.02 * KK - KK * 0.07, gx + KK * 0.5, gy + 0.02 * KK + KK * 0.07], fill=(0, 0, 0, 70))
    sy = 1 + math.sin(breath * 2 * math.pi) * 0.018 + (1 - sit) * 0.08
    dw, dh = sspr['w'] * KK, sspr['h'] * KK * sy
    im = simg.resize((max(1, int(dw)), max(1, int(dh))), Image.LANCZOS)
    canvas.alpha_composite(im, (int(gx + sspr['x'] * KK), int(gy + sspr['y'] * KK * sy)))
    if z:
        draw_z(canvas, gx, gy, z, lift=0.1, dx=0.12)
    return canvas


def save_set(name, frames, W, H, char='kiwi'):
    # 한 묶음의 모든 장면을 같은 자리로 자른다 (넘길 때 흔들리지 않게)
    box = None
    for f in frames:
        b = f.getchannel('A').getbbox()
        if not b:
            continue
        box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    pad = 2 * SS
    box = (max(0, box[0] - pad), max(0, box[1] - pad), min(W, box[2] + pad), min(H, box[3] + pad))
    # 12/7: 첫 장면(서 있는 자세)이 좌우 가운데 오게 자른다. 잠자기·z z 처럼 한쪽으로 넓은 장면 때문에
    # 캐릭터가 그림 왼쪽에 쏠려, 정사각 위젯(2x2)에서 가운데가 안 맞던 문제
    b0 = frames[0].getchannel('A').getbbox()
    if b0:
        cx = (b0[0] + b0[2]) / 2
        half = max(cx - box[0], box[2] - cx)
        box = (max(0, int(cx - half)), box[1], min(W, int(cx + half + 0.5)), box[3])
    prefix = f'widget_{char}' if name == 'walk' else f'widget_{char}_{name}'
    for old in os.listdir(OUT):
        if old.startswith(prefix + '_f') and old.endswith('.png'):
            os.remove(os.path.join(OUT, old))
    names, seen = [], {}
    for f in frames:
        key = id(f)
        if key not in seen:
            seen[key] = len(seen)
            c = f.crop(box)
            c = c.resize((c.width // SS, c.height // SS), Image.LANCZOS)
            c.save(os.path.join(OUT, f'{prefix}_f{seen[key]}.png'), optimize=True)
        names.append(f'{prefix}_f{seen[key]}')
    # 레이아웃: ViewFlipper 가 장면을 넘긴다
    items = ''.join(f"""
    <ImageView
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:contentDescription="@null"
        android:scaleType="fitCenter"
        android:src="@drawable/{n}" />
""" for n in names)
    lay = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'layout', f'{prefix}.xml')
    open(lay, 'w', encoding='utf-8', newline='\n').write(f"""<?xml version="1.0" encoding="utf-8"?>
<!-- 위젯 {char} 「{name}」: 장면 {len(frames)}장(그림 {len(seen)}장)을 {FLIP_MS}ms 마다 넘겨서 움직인다. scripts/widget-kiwi-frames.py 가 만든다 (손으로 고치지 말 것) -->
<ViewFlipper xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/w_{char}"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:visibility="{'visible' if char == 'kiwi' else 'gone'}"
    android:autoStart="true"
    android:flipInterval="{FLIP_MS}">
{items}</ViewFlipper>
""")
    print(name, len(frames), 'flips', len(seen), 'pngs', c.size)


# ---------- Clawd: src/components/clawd.ts 와 같은 칸 (18×10, 몸 12×8, 팔 2×2, 세로 눈, 다리 넷) ----------
CLAWD_BODY = (0xD7, 0x77, 0x57, 255)
CLAWD_EYE = (0x1B, 0x13, 0x10, 255)
CP = round(96 * 0.075) * SS  # 한 칸 = 7px (위젯에서 또렷하게 정수 칸)


def clawd_cells(legs=(0, 0, 0, 0), lie=False, blink=False, wave=0, cheer=False):
    out = []
    put = lambda c, r, w=1, h=1, eye=False: out.append((c, r, w, h, eye))
    put(3, 0, 12, 8)
    front = 2 if cheer else wave
    back = 2 if cheer else 0
    put(15, 4 - front, 2, 2)
    put(1, 4 - back, 2, 2)
    if blink or lie:
        put(4, 3, 2, 1, True)
        put(12, 3, 2, 1, True)
    else:
        put(5, 2, 1, 2, True)
        put(12, 2, 1, 2, True)
    if not lie:
        for i, c in enumerate((4, 6, 11, 13)):
            put(c, 8, 1, 1 if legs[i] else 2)
    return out


def clawd_frame(W, H, gx, gy, lift=0.0, sy=1.0, z=0.0, **pose):
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(canvas)
    d.ellipse([gx - KK * 0.42, gy + 0.02 * KK - KK * 0.07, gx + KK * 0.42, gy + 0.02 * KK + KK * 0.07], fill=(0, 0, 0, 70))
    rows = 8 if pose.get('lie') else 10
    base = gy - round(lift * KK / SS) * SS
    x0 = gx - 9 * CP
    for (c, r, w, h, eye) in clawd_cells(**pose):
        top = base - (rows - r) * CP * sy
        y0, y1 = round(top), round(top + h * CP * sy)
        d.rectangle([x0 + c * CP, y0, x0 + (c + w) * CP - 1, y1 - 1], fill=CLAWD_EYE if eye else CLAWD_BODY)
    if z:
        draw_z(canvas, gx, gy, z, lift=-0.05, dx=0.05)
    return canvas


def clawd_sets(W, H, gx, gy):
    gx, gy = gx // SS * SS, gy // SS * SS
    STAND = clawd_frame(W, H, gx, gy)
    BLINK = clawd_frame(W, H, gx, gy, blink=True)
    # 걷기: 다리 두 쌍이 번갈아 들리고 몸이 살짝 뜬다
    A = clawd_frame(W, H, gx, gy, lift=0.04, legs=(1, 0, 1, 0))
    B = clawd_frame(W, H, gx, gy, lift=0.04, legs=(0, 1, 0, 1))
    WALK = [A, STAND, B, STAND]
    WAVE = [clawd_frame(W, H, gx, gy, wave=w) for w in (1, 2)]
    # 폴짝: 9장 (내려앉을 때 살짝 눌림)
    JUMP = []
    for k in range(9):
        h = math.sin(k / 8 * math.pi)
        JUMP.append(clawd_frame(W, H, gx, gy, lift=h * 0.28, sy=0.92 if k in (0, 8) else 1.0, cheer=h > 0.3))
    # 잠: 누워서 숨 쉬기 24장 (z z 같은 주기)
    SLEEP = [clawd_frame(W, H, gx, gy, sy=1 + math.sin(k / 24 * 2 * math.pi) * 0.03, z=(k / 24) or 0.001, lie=True) for k in range(24)]
    save_set('walk', WALK * 4 + [STAND] * 4 + [BLINK] + [STAND] * 3 + WAVE * 3, W, H, 'clawd')
    save_set('nap', WALK * 3 + [STAND, BLINK, STAND] + SLEEP * 3 + [BLINK, STAND], W, H, 'clawd')
    save_set('show', WALK * 3 + JUMP * 2 + [STAND] * 2 + WAVE * 4 + [STAND, BLINK, STAND] + SLEEP * 2, W, H, 'clawd')


def hex_rgba(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def pixel_frame(fr, W, H, gx, gy):
    """src/components/clawd.ts 의 drawClawd 와 같은 셈 (칸 경계는 슈퍼샘플 눈금에 맞춰 또렷하게)"""
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(canvas)
    d.ellipse([gx - KK * 0.42, gy + 0.02 * KK - KK * 0.07, gx + KK * 0.42, gy + 0.02 * KK + KK * 0.07], fill=(0, 0, 0, 70))
    p, rows, sy, lean = CP, fr['rows'], fr['sy'], fr['lean']
    base = gy - round(fr['lift'] * KK / SS) * SS
    snap = lambda v: int(round(v / SS)) * SS
    for k in fr['cells']:
        top = base - (rows - k['r']) * p * sy
        y0, y1 = snap(top), snap(top + k['h'] * p * sy)
        shear = lean * (rows - (k['r'] + k['h'] / 2)) / rows
        x0, x1 = snap(gx + (k['c'] - 9 + shear) * p), snap(gx + (k['c'] + k['w'] - 9 + shear) * p)
        d.rectangle([x0, y0, max(x0 + SS, x1) - 1, max(y0 + SS, y1) - 1], fill=hex_rgba(k['color']))
    return canvas


def pixel_listen_sets(W, H, gx, gy):
    gx, gy = gx // SS * SS, gy // SS * SS
    js = subprocess.run(['node', os.path.join(ROOT, 'scripts', 'widget-pixel-listen.mjs')], capture_output=True, check=True).stdout
    data = json.loads(js)
    for char in ('clawd', 'mushroom'):
        save_set('listen', [pixel_frame(fr, W, H, gx, gy) for fr in data[char]], W, H, char)


def main():
    img = Image.open(BODY).convert('RGBA')
    spr = measure(img)
    W, H = int(KK * 2.6), int(KK * 1.9)
    gx, gy = int(KK * 1.0), int(KK * 1.65)
    WALK = [frame(img, spr, W, H, gx, gy, math.sin(i * math.pi / 6)) for i in range(12)]
    walk = lambda: list(WALK)
    STAND = frame(img, spr, W, H, gx, gy)
    stand = lambda: STAND
    simg = Image.open(SLEEP).convert('RGBA')
    sspr = measure_sleep(simg)
    # 막 앉기 3장 (8% 늘었다 눌림) + 숨 한 번 24장 (z z 도 같은 주기)
    SETTLE = [sleep_frame(simg, sspr, W, H, gx, gy, 0, sit=k / 3) for k in range(3)]
    BREATH = [sleep_frame(simg, sspr, W, H, gx, gy, k / 24, 1.0, (k / 24) or 0.001) for k in range(24)]

    def sleep(cycles=2):
        return SETTLE + BREATH * cycles

    def act(name, every=2, z=False):
        n = ACTS[name]['n']
        out = []
        for k, i in enumerate(range(0, n, every)):
            zz = 0.0
            if z and 0.25 * n < i < 0.85 * n:
                zz = (k * 0.18) % 1 or 0.01
            out.append(act_frame(img, spr, W, H, gx, gy, name, i, zz))
        return out

    P1 = frame(img, spr, W, H, gx, gy, 0, 0.6)
    P2 = frame(img, spr, W, H, gx, gy, 0, 1.0)
    # walk: 두 걸음 → 서서 콕 쪼기
    save_set('walk', walk() * 2 + [stand(), P1, P2, P1, stand()], W, H)
    # nap: 걷다가 게임처럼 바닥에 누워 숨 쉬며 자고(z z) 일어난다
    save_set('nap', walk() * 2 + [stand()] + sleep(3) + [stand()], W, H)
    # show: 걷기 → 폴짝 → 기지개 → 누워 자기
    save_set('show', walk() * 2 + act('joy') + [stand()] + act('stretch') + [stand()] + sleep(2), W, H)
    # Clawd 장면(walk · nap · show)은 12/11부터 scripts/widget-clawd.py 가 만든다 (여기서 다시 만들면 새 동작을 덮어쓴다).
    # clawd_sets 는 옛 모양을 보려고 남겨 둔다


if __name__ == '__main__':
    if sys.argv[1:] == ['listen']:
        pixel_listen_sets(int(KK * 2.6), int(KK * 1.9), int(KK * 1.0), int(KK * 1.65))
    else:
        main()
