"""
위젯 Clawd 장면 (12/11 사용자 「정사각형 위젯은 캐릭터가 움직이면 좋겠어 · 모션 더 풍부하게 · 위젯은 우선 Clawd 기준」).
안드로이드 위젯은 그림을 차례로 넘기는 것(ViewFlipper)만 되므로 장면 PNG 와 레이아웃을 같이 만든다.
칸 모양은 앱 src/components/clawd.ts 와 같다 (18×10 칸, 몸 12×8, 팔 2×2, 세로 눈, 다리 넷).

  python scripts/widget-clawd.py

장면 (110ms 마다 넘김, 같은 그림은 한 번만 저장):
  walk   widget_clawd_f*        (2x1·4x1)  숨쉬기 → 두리번 → 제자리 걸음 → 손 흔들기
  show   widget_clawd_show_f*   (오늘 2x2 · 친구 1x1 · 한눈에 4x4)  두리번 → 걸어갔다 돌아오기 → 웅크렸다 폴짝(늘었다 눌림) → 반짝 → 손 흔들기 → 콩콩
  nap    widget_clawd_nap_f*    (친구 저녁)  꾸벅꾸벅 → 눕기 → 숨 쉬며 z z → 깨기
  think  widget_clawd_think_f*  (단어 카드 2x2, 뜻 보기 전)  눈 위로 → … → ? → 갸웃
  cheer  widget_clawd_cheer_f*  (단어 카드 2x2, 뜻 본 뒤)  폴짝 만세 → 반짝 → 번갈아 만세
  medal  widget_clawd_medal_f*  (내 등급 2x2)  메달 달고 으쓱 · 메달 반짝 · 콩콩 · 만세
움직임 원칙: 뛰기 전 웅크림(예비 동작) · 뜰 때 늘고 앉을 때 눌림 · 눈은 움직일 쪽을 먼저 본다 · 같은 동작을 연달아 두 번 넘게 하지 않는다.
예전 Clawd 장면(walk · nap · show)은 scripts/widget-kiwi-frames.py 가 만들었다 — 이제 이 스크립트가 맡는다 (키위 장면은 그대로 거기서).
"""
import math
import os

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'drawable-nodpi')
LAY = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'layout')
FLIP_MS = 110
SS = 4  # 슈퍼샘플 (그림자 · 반짝이 가장자리만 부드럽게, 몸 칸은 SS 배수라 또렷)
P = SS  # 출력 1px
CP = 7 * SS  # 한 칸 = 7px
BODY = (0xD7, 0x77, 0x57, 255)
EYE = (0x1B, 0x13, 0x10, 255)
GOLD = (0xF5, 0xC5, 0x42, 255)
GOLD_HI = (0xFF, 0xF1, 0xB8, 255)
RIBBON = (0x5B, 0x7C, 0xFA, 255)
SPARK = (0xFF, 0xE0, 0x7A, 255)
INK_BUBBLE = (0x2A, 0x2F, 0x45, 255)
WHITE = (0xF6, 0xF4, 0xEE, 255)

# 캔버스: 26칸 × 20칸. 땅(그림자)은 아래에서 1.5칸, 몸 가운데는 가로 가운데
W, H = 26 * CP, 20 * CP
GX, GY = W // 2, H - int(1.5 * CP)


def body_cells(arm_f=0, arm_b=0, eyes='open', look=0, legs=(0, 0, 0, 0), lie=False, medal=False):
    """(칸 x, 칸 y, 너비, 높이, 색) — 서 있을 때 10줄, 누우면 8줄 (다리 없음)"""
    out = []
    put = lambda c, r, w=1, h=1, col=BODY: out.append((c, r, w, h, col))
    put(3, 0, 12, 8)
    # 팔 높이: 0 내림 · 1 · 2 어깨 · 3 만세 (몸 위로 한 칸 솟는다 — 2 까지는 몸 옆이라 만세로 안 읽혔다)
    arm_row = lambda a: -1 if a >= 3 else 4 - a
    put(15, arm_row(arm_f), 2, 2)
    put(1, arm_row(arm_b), 2, 2)
    e = 'closed' if lie else eyes
    if e == 'closed':
        put(4, 3, 2, 1, EYE)
        put(12, 3, 2, 1, EYE)
    elif e == 'half':  # 졸린 눈: 한 칸
        put(5, 3, 1, 1, EYE)
        put(12, 3, 1, 1, EYE)
    elif e == 'up':  # 위를 본다: 한 줄 위
        put(5 + look, 1, 1, 2, EYE)
        put(12 + look, 1, 1, 2, EYE)
    elif e == 'happy':  # ^ ^ (반 칸으로 그린다)
        for cx in (5.5, 12.5):
            put(cx - 1.0, 3.0, 0.5, 0.5, EYE)
            put(cx - 0.5, 2.5, 0.5, 0.5, EYE)
            put(cx, 2.5, 0.5, 0.5, EYE)
            put(cx + 0.5, 3.0, 0.5, 0.5, EYE)
    else:
        put(5 + look, 2, 1, 2, EYE)
        put(12 + look, 2, 1, 2, EYE)
    if medal:  # 리본 두 칸 + 금메달 2×2 (가운데 아래)
        put(7.5, 4, 1, 1, RIBBON)
        put(9.5, 4, 1, 1, RIBBON)
        put(8, 5, 2, 2, GOLD)
        put(8.5, 5.5, 0.5, 0.5, GOLD_HI)
    if not lie:
        for i, c in enumerate((4, 6, 11, 13)):
            put(c, 8, 1, 1 if legs[i] else 2)
    return out


def sparkle(d, cx, cy, k):
    """픽셀 반짝이: k=0 점 · 1 작은 + · 2 큰 + (반 칸 단위)"""
    h = CP // 2
    if k < 0:
        return
    d.rectangle([cx - h // 2, cy - h // 2, cx + h // 2 - 1, cy + h // 2 - 1], fill=SPARK)
    for n in range(1, k + 1):
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            x, y = cx + dx * n * h, cy + dy * n * h
            d.rectangle([x - h // 2, y - h // 2, x + h // 2 - 1, y + h // 2 - 1], fill=SPARK if n == 1 else SPARK[:3] + (170,))


GLYPH = {  # 픽셀 글자
    '?': ['.##.', '#..#', '...#', '..#.', '.#..', '....', '.#..'],
    '!': ['.##.', '.##.', '.##.', '.##.', '.##.', '....', '.##.'],
    'z': ['###', '..#', '.#.', '#..', '###'],
}


def glyph(d, ch, x, y, cell, col):
    for r, row in enumerate(GLYPH[ch]):
        for c, v in enumerate(row):
            if v == '#':
                d.rectangle([x + c * cell, y + r * cell, x + (c + 1) * cell - 1, y + (r + 1) * cell - 1], fill=col)


def bubble(d, ax, ay, kind, n=3):
    """말풍선 (흰 네모 + 꼬리), 안에 점 n개 또는 ? — 위젯 구석(40dp)에서도 읽히게 칸을 크게 (12/11 미리 보기에서 너무 작았다)"""
    h = 4 * P  # 픽셀 한 알 = 4px
    w = 9 * h if kind == 'dots' else 7 * h
    hh = 5 * h if kind == 'dots' else 10 * h
    # (ax, ay) = 꼬리 끝. 풍선은 그 오른쪽 위로
    x, y = ax + h // 2, ay - 2 * h - hh
    d.rounded_rectangle([x, y, x + w, y + hh], radius=h + h // 2, fill=WHITE)
    d.polygon([(x + h, y + hh - 2), (x + 3 * h, y + hh - 2), (x - h // 2, y + hh + 2 * h)], fill=WHITE)
    if kind == 'dots':
        for i in range(n):
            d.rectangle([x + 2 * h + i * 2 * h, y + 2 * h, x + 3 * h + i * 2 * h - 1, y + 3 * h - 1], fill=INK_BUBBLE)
    else:
        glyph(d, kind, x + int(1.5 * h), y + int(1.5 * h), h, INK_BUBBLE)


SWEAT = (0x8F, 0xD3, 0xFF, 255)
SWEAT_HI = (0xE6, 0xF6, 0xFF, 255)


def sweat_drop(d, x, y):
    """식은땀 한 방울 (반 칸 픽셀, 위가 뾰족)"""
    h = 4 * P  # 한 알 4px — 반 칸(3.5px)으론 십자처럼 보였다
    for r, row in enumerate(['.#.', '.#.', '###', '###', '###', '.#.']):
        for c, v in enumerate(row):
            if v == '#':
                d.rectangle([x + c * h, y + r * h, x + (c + 1) * h - 1, y + (r + 1) * h - 1], fill=SWEAT)
    d.rectangle([x, y + 2 * h, x + h - 1, y + 3 * h - 1], fill=SWEAT_HI)


def frame(dx=0, lift=0, sy=1.0, sx=1.0, mirror=False, spark=(), say=None, z=None, sweat=None, **pose):
    """한 장면. dx · lift 는 출력 px (가로 · 위로), sy · sx 는 발 기준 늘림(1 = 그대로)"""
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    gx = GX + dx * P
    # 그림자: 높이 뜰수록 작고 옅다
    s = max(0.55, 1 - lift / 30)
    d.ellipse([gx - 6.2 * CP * s, GY - 0.55 * CP * s, gx + 6.2 * CP * s, GY + 0.55 * CP * s], fill=(0, 0, 0, int(80 * s)))
    lie = pose.get('lie', False)
    rows = 8 if lie else 10
    base = GY - lift * P
    for (c, r, w, h, col) in body_cells(**pose):
        cc = (18 - c - w) if mirror else c
        x0 = gx + (cc - 9) * CP * sx
        x1 = gx + (cc + w - 9) * CP * sx
        y0 = base - (rows - r) * CP * sy
        y1 = base - (rows - r - h) * CP * sy
        q = lambda v: int(round(v / P)) * P  # 출력 px 에 맞춰 또렷하게
        d.rectangle([q(x0), q(y0), q(x1) - 1, q(y1) - 1], fill=col)
    top = base - rows * CP * sy
    for (ox, oy, k) in spark:  # 몸 가운데 기준 칸 좌표
        sparkle(d, int(gx + ox * CP), int(top + oy * CP), k)
    if say:
        kind, n = say
        bubble(d, int(gx + 5.0 * CP), int(top - 0.3 * CP), kind, n)
    if sweat is not None:  # 머리 왼쪽 위에서 흘러내린다 (sweat = 0~1)
        sweat_drop(d, int(gx - 8.0 * CP), int(top - 0.6 * CP + sweat * 2.0 * CP))
    if z is not None:  # z 두 개가 번갈아 떠오른다 (z = 0~1)
        for j in range(2):
            ph = (z + j * 0.5) % 1
            a = int(255 * math.sin(ph * math.pi))
            cell = CP // 2 if j else CP // 3
            glyph(d, 'z', int(gx + (5.5 + ph * 2 + j * 1.2) * CP), int(top - (1.0 + ph * 2.6 + j * 0.6) * CP), cell, (255, 248, 234, a))
    return im


# ---------- 동작 조각 (장면 목록을 돌려준다) ----------
def breathe(n=2, **kw):
    out = []
    for _ in range(n):
        for s in (1.0, 0.97, 0.95, 0.97):
            out.append(('breathe', dict(sy=s, sx=2 - s, **kw)))
    return out


def blink(**kw):
    return [('stand', dict(**kw)), ('blink', dict(eyes='closed', **kw)), ('stand', dict(**kw))]


def look_around(**kw):
    return [('l', dict(look=-1, **kw))] * 3 + [('stand', dict(**kw))] + [('r', dict(look=1, **kw))] * 3 + [('stand', dict(**kw))]


def walk(steps, to, mirror=False, **kw):
    """to 칸만큼 걸어간다 (반 칸씩, 다리 번갈아 · 몸 살짝 뜸)"""
    out = []
    for i in range(steps):
        x = round(to * 7 * (i + 1) / steps)
        legs = (1, 0, 1, 0) if i % 2 == 0 else (0, 1, 0, 1)
        # 눈은 가는 쪽을 본다 (뒤집은 그림은 칸도 뒤집히니 look 은 늘 +1)
        out.append((f'walk{x}{legs[0]}{int(mirror)}', dict(dx=x, lift=1 if i % 2 == 0 else 0, legs=legs, mirror=mirror, look=1, **kw)))
    return out


def jump(height=16, arms=True, spark_land=False, eyes_top='happy', **kw):
    """웅크림 → 늘며 뜸 → 꼭대기 → 내려옴 → 눌림 → 제자리 (12장)"""
    seq = [
        ('crouch1', dict(sy=0.9, sx=1.06)),
        ('crouch2', dict(sy=0.84, sx=1.1)),
        ('up1', dict(lift=height * 0.45, sy=1.1, sx=0.94, arm_f=2 if arms else 0, arm_b=2 if arms else 0)),
        ('up2', dict(lift=height * 0.85, sy=1.04, arm_f=3 if arms else 0, arm_b=3 if arms else 0, eyes=eyes_top)),
        ('top', dict(lift=height, arm_f=3 if arms else 0, arm_b=3 if arms else 0, eyes=eyes_top)),
        ('top', dict(lift=height, arm_f=3 if arms else 0, arm_b=3 if arms else 0, eyes=eyes_top)),
        ('down1', dict(lift=height * 0.6, sy=1.05, arm_f=1 if arms else 0, arm_b=1 if arms else 0, eyes=eyes_top)),
        ('land1', dict(sy=0.82, sx=1.12, eyes=eyes_top)),
        ('land2', dict(sy=0.92, sx=1.05, eyes=eyes_top)),
        ('land3', dict(sy=1.03, sx=0.98)),
    ]
    out = []
    for name, p in seq:
        p = {**kw, **p}
        out.append((f'j{height}{int(arms)}{name}{p.get("eyes", "o")}{int(bool(kw.get("medal")))}', p))
    return out


def twinkle(n=6, eyes='happy', arms=None, **kw):
    """반짝이 셋이 다른 박자로 깜빡 (몸 둘레)"""
    pts = [(-9.0, 0.5), (9.0, -0.5), (0.5, -2.2)]  # 왼쪽 위 · 오른쪽 위 · 머리 위 (팔과 안 겹치게)
    out = []
    for i in range(n):
        sp = tuple((x, y, (i + j * 2) % 4 - 1) for j, (x, y) in enumerate(pts))
        a = arms[i % len(arms)] if arms else (0, 0)
        out.append((f'tw{i % 4}{eyes}{a}{int(bool(kw.get("medal")))}', dict(spark=sp, eyes=eyes, arm_f=a[0], arm_b=a[1], **kw)))
    return out


def wave(times=2, **kw):
    out = []
    for i in range(times):
        out += [('wave1', dict(arm_f=2, **kw)), ('wave1', dict(arm_f=2, **kw)), ('wave2', dict(arm_f=3, eyes='happy', **kw)), ('wave2', dict(arm_f=3, eyes='happy', **kw))]
    return out + [('wave0', dict(arm_f=1, **kw))]


def hop(n=2, **kw):
    out = []
    for _ in range(n):
        out += [('hop0', dict(sy=0.92, sx=1.05, **kw)), ('hop1', dict(lift=4, sy=1.04, **kw)), ('hop2', dict(lift=6, **kw)), ('hop1', dict(lift=4, sy=1.04, **kw)), ('hop0', dict(sy=0.92, sx=1.05, **kw))]
    return out + [('stand', dict(**kw))]


def key(name, p):
    """같은 모양이면 같은 이름 (그림 한 번만 저장)"""
    items = sorted((k, round(v, 3) if isinstance(v, float) else v) for k, v in p.items())
    return repr(items)


def save_set(scene, parts, fid, visible):
    frames, uniq = [], {}
    for _, p in parts:
        k = key(_, p)
        if k not in uniq:
            uniq[k] = frame(**p)
        frames.append(k)
    # 모든 장면을 같은 자리로 자른다 (넘길 때 흔들리지 않게). 첫 장면 가운데를 좌우 가운데로
    box = None
    for im in uniq.values():
        b = im.getchannel('A').getbbox()
        if b:
            box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    half = max(GX - box[0], box[2] - GX)
    box = (max(0, GX - half - 2 * P), max(0, box[1] - 2 * P), min(W, GX + half + 2 * P), min(H, box[3] + 2 * P))
    prefix = 'widget_clawd' if scene == 'walk' else f'widget_clawd_{scene}'
    for old in os.listdir(OUT):
        if old.startswith(prefix + '_f') and old.endswith('.png'):
            os.remove(os.path.join(OUT, old))
    idx = {}
    names = []
    for k in frames:
        if k not in idx:
            idx[k] = len(idx)
            c = uniq[k].crop(box)
            c = c.resize((c.width // SS, c.height // SS), Image.LANCZOS)
            c.save(os.path.join(OUT, f'{prefix}_f{idx[k]}.png'), optimize=True)
        names.append(f'{prefix}_f{idx[k]}')
    items = ''.join(f"""
    <ImageView
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:contentDescription="@null"
        android:scaleType="fitCenter"
        android:src="@drawable/{n}" />
""" for n in names)
    with open(os.path.join(LAY, f'{prefix}.xml'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(f"""<?xml version="1.0" encoding="utf-8"?>
<!-- 위젯 Clawd 「{scene}」: 장면 {len(names)}장(그림 {len(idx)}장)을 {FLIP_MS}ms 마다 넘겨서 움직인다 ({len(names) * FLIP_MS / 1000:.1f}초 한 바퀴). scripts/widget-clawd.py 가 만든다 (손으로 고치지 말 것) -->
<ViewFlipper xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/{fid}"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:visibility="{'visible' if visible else 'gone'}"
    android:autoStart="true"
    android:flipInterval="{FLIP_MS}">
{items}</ViewFlipper>
""")
    w, h = (box[2] - box[0]) // SS, (box[3] - box[1]) // SS
    print(f'{scene:6s} {len(names):3d} flips {len(idx):3d} pngs {w}x{h}  {len(names) * FLIP_MS / 1000:.1f}s')


def main():
    S = [('stand', {})]
    # walk (2x1 · 4x1 작은 칸): 걸음은 제자리, 두리번 · 손 흔들기
    walk_in_place = []
    for i in range(8):
        legs = (1, 0, 1, 0) if i % 2 == 0 else (0, 1, 0, 1)
        walk_in_place.append((f'wp{legs[0]}', dict(lift=1 if i % 2 == 0 else 0, legs=legs)))
    save_set('walk', breathe(2) + blink() + look_around() + walk_in_place + S * 2 + wave(2) + S * 2 + hop(1), 'w_clawd', False)

    # show (오늘 2x2 · 친구 1x1 · 한눈에 4x4): 낮에 보는 기본 장면 — 잠은 뺐다 (저녁은 nap)
    out_r = walk(6, 3) + [('turn', dict(dx=21, mirror=True))] * 2
    back = walk(6, -3, mirror=True)
    back = [(n, {**p, 'dx': 21 + p['dx']}) for n, p in back] + [('stand', {})]
    show = (
        breathe(1) + blink() + look_around() + [('r', dict(look=1))] * 2
        + out_r + back + S * 2
        + jump(18) + twinkle(6) + S
        + wave(2) + S * 3 + blink() + hop(2) + breathe(1)
    )
    save_set('show', show, 'w_clawd', False)

    # nap (저녁 · 배고픈 친구): 꾸벅 → 눕기 → 숨 쉬며 z z → 깨기
    nod = [('half', dict(eyes='half')), ('half', dict(eyes='half')), ('nod', dict(eyes='closed', lift=-2, sy=0.96)), ('nod', dict(eyes='closed', lift=-2, sy=0.96)), ('half', dict(eyes='half')), ('stand', {})]
    sleep = [(f'sl{k}', dict(lie=True, sy=1 + math.sin(k / 16 * 2 * math.pi) * 0.04, z=(k / 16) or 0.001)) for k in range(16)]
    save_set('nap', breathe(1) + nod * 2 + [('lie0', dict(sy=0.9, eyes='closed'))] + sleep * 3 + blink() + breathe(1), 'w_clawd', False)

    # think (단어 카드 뜻 보기 전): 위를 보고 … 생각 → ? → 갸웃 · 깜빡
    think = (
        breathe(1) + [('up', dict(eyes='up'))] * 2
        + [(f'dot{n}', dict(eyes='up', say=('dots', n))) for n in (1, 1, 2, 2, 3, 3, 3)]
        + [('q', dict(eyes='up', look=1, say=('?', 0), dx=1)), ('q', dict(eyes='up', look=1, say=('?', 0), dx=1)), ('q2', dict(eyes='up', say=('?', 0))), ('q3', dict(eyes='up', look=-1, say=('?', 0), dx=-1))] * 2
        + blink() + look_around() + breathe(1)
    )
    save_set('think', think, 'w_cl_think', True)

    # cheer (단어 카드 뜻 본 뒤 · 맞혔을 때 느낌): 폴짝 만세 → 반짝 → 번갈아 만세 → 콩콩
    cheer = jump(20) + twinkle(8, arms=[(3, 0), (3, 0), (0, 3), (0, 3)]) + S + hop(2) + jump(12, arms=False) + twinkle(4) + breathe(1)
    save_set('cheer', cheer, 'w_cl_cheer', False)

    # medal (내 등급): 메달 달고 으쓱 · 메달 반짝 · 콩콩 · 만세
    M = dict(medal=True)
    med_spark = [(f'ms{k}', dict(medal=True, eyes='happy', spark=((-0.0, 6.0, k),))) for k in (0, 1, 2, 1, 0)]
    medal = breathe(2, **M) + med_spark + blink(**M) + hop(2, **M) + look_around(**M) + jump(14, **M) + twinkle(6, **M) + breathe(1, **M)
    save_set('medal', medal, 'w_cl_medal', True)

    # oops (뜻 고르기 위젯에서 틀렸을 때): 깜짝 「!」 → 식은땀 · 고개 젓기 → 머쓱 → 다시 기운
    startle = [('st0', dict(sy=0.9, sx=1.06)), ('st1', dict(lift=8, arm_f=2, arm_b=2, say=('!', 0))), ('st1', dict(lift=8, arm_f=2, arm_b=2, say=('!', 0))), ('st2', dict(lift=3, say=('!', 0))), ('st3', dict(sy=0.92, sx=1.05, say=('!', 0))), ('st4', dict(say=('!', 0)))]
    shake = [(f'sh{k}', dict(look=l, dx=l, sweat=s)) for k, (l, s) in enumerate([(-1, 0.0), (1, 0.15), (-1, 0.3), (1, 0.45), (-1, 0.6), (1, 0.75), (0, 0.9)])]
    sheepish = [('shy', dict(eyes='closed', arm_f=1, sweat=1.0))] * 3 + [('shy2', dict(eyes='half', arm_f=1))] * 3
    oops = breathe(1) + startle + shake + sheepish + blink() + hop(1) + wave(1) + breathe(1)
    save_set('oops', oops, 'w_cl_oops', False)

    # worry (밤 10시 넘었는데 오늘 몫 전): 발 동동 · 식은땀 · 「!」 · 두리번
    tap = []
    for k in range(8):
        legs = (0, 0, 0, 1) if k % 2 == 0 else (0, 0, 0, 0)
        tap.append((f'tap{k % 2}{k // 2}', dict(legs=legs, sweat=k / 8, lift=1 if k % 2 == 0 else 0)))
    worry = (
        breathe(1) + tap + [('wl', dict(look=-1, sweat=1.0))] * 2 + [('wr', dict(look=1))] * 2
        + [('w!', dict(say=('!', 0), arm_f=2))] * 4 + [('w!2', dict(say=('!', 0)))] * 2
        + tap + blink() + hop(1) + breathe(1)
    )
    save_set('worry', worry, 'w_cl_worry', False)


if __name__ == '__main__':
    main()
