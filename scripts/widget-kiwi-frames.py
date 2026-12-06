"""
위젯 키위 프레임 만들기 (앱 홈 KiwiStage 와 같은 셈: 몸 그림 + 코드 다리)
안드로이드 위젯은 캔버스 애니메이션을 못 돌리니, 장면 몇 장을 PNG 로 만들어 ViewFlipper 가 넘기게 한다.

  python scripts/widget-kiwi-frames.py
  → android/app/src/main/res/drawable-nodpi/widget_kiwi_f0.png … f9.png

순서: 서 있기 → 제자리 걸음 6장 → 서 있기 → 콕 쪼기 2장 (ViewFlipper 가 처음으로 돌아간다)
"""
import math
import os
from PIL import Image, ImageDraw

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


def main():
    img = Image.open(BODY).convert('RGBA')
    spr = measure(img)
    W, H = int(KK * 2.0), int(KK * 1.5)
    gx, gy = int(KK * 0.85), int(KK * 1.3)
    steps = [(0, 0)] + [(math.sin(i * math.pi / 3), 0) for i in range(1, 7)] + [(0, 0), (0, 0.6), (0, 1.0)]
    frames = [frame(img, spr, W, H, gx, gy, st, pk) for st, pk in steps]
    # 모든 장면을 같은 자리로 자른다 (넘길 때 흔들리지 않게)
    box = None
    for f in frames:
        b = f.getchannel('A').getbbox()
        box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    pad = 2 * SS
    box = (max(0, box[0] - pad), max(0, box[1] - pad), min(W, box[2] + pad), min(H, box[3] + pad))
    for i, f in enumerate(frames):
        c = f.crop(box)
        c = c.resize((c.width // SS, c.height // SS), Image.LANCZOS)
        c.save(os.path.join(OUT, f'widget_kiwi_f{i}.png'), optimize=True)
    print('frames', len(frames), 'size', c.size)


if __name__ == '__main__':
    main()
