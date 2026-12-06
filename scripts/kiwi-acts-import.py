"""
키위 게임 동작 그림을 앱으로 옮긴다 (절반 크기 띠 그림 + src/data/kiwi-acts.json).

  python scripts/kiwi-acts-import.py            # 고른 동작 옮기기
  python scripts/kiwi-acts-import.py --sheet    # 가운데 장면만 모은 확인용 그림 (스크래치)

- 원본: 게임 저장소(Hermes_mg/_apps/kiwi-footprints/assets + src/acts.js), 키위 자료 폴더(kiwi-assets/acts-2026-12-02/kiwi-act + acts-lines*.txt)
- 자리 맞춤(ox·oy·w·h)은 게임 몸 그림(kiwi.webp, 640×640) 픽셀 좌표 그대로 — 앱 body.webp 와 같은 그림이다
- 그림 안에 다리가 그려진 동작(빨간 다리)은 다리 색을 앱 다리 색(#E8972E)으로 바꾸고 legs: false (코드 다리를 숨김)
"""
import colorsys
import json
import os
import re
import sys
from PIL import Image

DUO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.path.dirname(DUO)
GAME = os.path.join(WORK, 'Hermes_mg', '_apps', 'kiwi-footprints')
ASSETS = os.path.join(WORK, 'kiwi-assets', 'acts-2026-12-02', 'kiwi-act')
OUT = os.path.join(DUO, 'public', 'kiwi')
JSON = os.path.join(DUO, 'src', 'data', 'kiwi-acts.json')

# 앱에 어울리는 동작 (장소 소품이 붙은 것 — 배·돌탑·우물·등불·허수아비 등 — 은 뺐다)
PICK = [
    # 가만히 있을 때
    'stretch', 'nibble', 'lookup', 'tilt', 'nod', 'blink', 'sniff', 'probe', 'lookaround', 'wiggle', 'wag', 'beakwipe', 'yawn', 'sunbathe', 'sing',
    'sit', 'legstretch', 'onefoot', 'footscratch', 'march', 'loll', 'belly', 'nuzzle', 'squint',
    # 기쁠 때
    'joy', 'proud', 'spin', 'yes', 'giggle', 'bow', 'kiss', 'holdup',
    # 아쉬울 때
    'startle', 'sigh', 'shy', 'hiccup', 'no', 'trip', 'pout', 'cower',
    # 잘 때
    'sidenap', 'rest',
    # 공부할 때
    'counttaps', 'farewell',
    # 날씨
    'rainLeaf', 'snowcatch', 'shiver', 'brace', 'shake', 'coldfeet', 'sneeze',
]

LINE = re.compile(r"^\s*([A-Za-z]+): \{ file: '([^']+)', n: (\d+), cols: (\d+), fps: (\d+), fw: (\d+), fh: (\d+), ox: ([-\d.]+), oy: ([-\d.]+), w: ([-\d.]+), h: ([-\d.]+)(.*)$")


def read_meta():
    meta = {}
    for path, base in ((os.path.join(ASSETS, 'acts-lines.txt'), ASSETS), (os.path.join(ASSETS, 'acts-lines-new.txt'), ASSETS), (os.path.join(GAME, 'src', 'acts.js'), os.path.join(GAME, 'assets'))):
        if not os.path.exists(path):
            continue
        for line in open(path, encoding='utf-8'):
            m = LINE.match(line)
            if not m:
                continue
            k, f, n, cols, fps, fw, fh, ox, oy, w, h, rest = m.groups()
            src = os.path.join(base, f)
            if not os.path.exists(src) or k in meta:
                continue
            meta[k] = dict(src=src, n=int(n), cols=int(cols), fps=int(fps), fw=int(fw), fh=int(fh), ox=float(ox), oy=float(oy), w=float(w), h=float(h), legs=('legs: false' not in rest), weather=('weather: true' in rest))
    return meta


# 그림 안에 다리가 그려진 동작 (코드 다리와 겹치지 않게 legs: false). 돌·두루마리 소품이 붙은 동작(tapnote·restnote·longing·lettertrace)과
# 배를 드러낸 onback 은 앱에 안 어울려 뺐다
LEGGED = {'sidenap', 'sit', 'legstretch', 'onefoot', 'march', 'footscratch', 'loll', 'belly'}
# 누운 동작은 다리를 아예 지운다 (12/7 사용자: 「누울 때 다리 지우고」) — 서 있는 동작은 다리 색만 맞춘다
LYING = {'sidenap', 'loll', 'belly'}

LEG = (232, 151, 46)
LH, LS, LV = colorsys.rgb_to_hsv(*[c / 255 for c in LEG])


def red_pixels(im):
    """그림 안에 그려진 빨간 다리 픽셀 수 (몸은 갈색, 부리는 주황이라 빨강만 잡힌다)"""
    px = im.load()
    W, H = im.size
    n = 0
    for y in range(0, H, 2):
        for x in range(0, W, 2):
            r, g, b, a = px[x, y]
            if a < 40:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if (h < 0.03 or h > 0.97) and s > 0.7 and v > 0.5:
                n += 1
    return n


def recolor(im):
    px = im.load()
    W, H = im.size
    for y in range(H):
        for x in range(W):
            r, g, b, a = px[x, y]
            if a < 20:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if (h < 0.03 or h > 0.97) and s > 0.7 and v > 0.5:
                nr, ng, nb = colorsys.hsv_to_rgb(LH, min(1, s * 0.9), min(1, v * 1.05))
                px[x, y] = (int(nr * 255), int(ng * 255), int(nb * 255), a)


def erase_legs(im):
    """빨간 다리를 지운다: 순수 빨강을 찾고, 그 둘레 2px 안의 붉은 가장자리까지 투명하게"""
    px = im.load()
    W, H = im.size
    core = set()
    for y in range(H):
        for x in range(W):
            r, g, b, a = px[x, y]
            if a < 20:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if (h < 0.03 or h > 0.97) and s > 0.7 and v > 0.5:
                core.add((x, y))
    edge = set()
    for (x, y) in core:
        for dy in range(-2, 3):
            for dx in range(-2, 3):
                q = (x + dx, y + dy)
                if q in core or not (0 <= q[0] < W and 0 <= q[1] < H):
                    continue
                r, g, b, a = px[q]
                if a < 20:
                    continue
                h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
                if (h < 0.05 or h > 0.93) and s > 0.45:
                    edge.add(q)
    for q in core | edge:
        px[q] = (0, 0, 0, 0)
    return len(core), len(edge)


def main():
    meta = read_meta()
    acts = json.load(open(JSON, encoding='utf-8'))
    missing, added, legged = [], [], []
    sheet_mode = '--sheet' in sys.argv
    thumbs = []
    for k in PICK:
        m = meta.get(k)
        if not m:
            missing.append(k)
            continue
        im = Image.open(m['src']).convert('RGBA')
        half = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
        fw, fh = m['fw'] / 2, m['fh'] / 2
        legs = m['legs']
        # 빨간 다리가 그려져 있으면: 다리 색을 맞추고 코드 다리는 숨긴다
        if k in LEGGED:
            legs = False
            legged.append(k)
        if k in LYING:
            print('erase legs', k, erase_legs(half))
        elif red_pixels(half) > 0:
            recolor(half)
        if sheet_mode:
            i = m['n'] // 2
            c, r = i % m['cols'], i // m['cols']
            thumbs.append((k, half.crop((int(c * fw), int(r * fh), int((c + 1) * fw), int((r + 1) * fh)))))
            continue
        out = k.lower() if k != 'rainLeaf' else 'rainleaf'
        half.save(os.path.join(OUT, f'{out}.webp'), 'WEBP', quality=86, method=6)
        acts[out] = dict(n=m['n'], cols=m['cols'], fps=m['fps'], fw=fw, fh=fh, ox=m['ox'], oy=m['oy'], dw=m['w'], dh=m['h'], legs=legs, sheetW=half.width, sheetH=half.height, **({'weather': True} if m['weather'] else {}))
        added.append(out)
    if sheet_mode:
        cw = max(t.width for _, t in thumbs)
        ch = max(t.height for _, t in thumbs)
        cols = 8
        board = Image.new('RGBA', (cols * (cw + 8), ((len(thumbs) + cols - 1) // cols) * (ch + 8)), (24, 28, 44, 255))
        for i, (_, t) in enumerate(thumbs):
            board.alpha_composite(t, ((i % cols) * (cw + 8), (i // cols) * (ch + 8)))
        board.save(sys.argv[sys.argv.index('--sheet') + 1])
        print('board', [k for k, _ in thumbs])
    else:
        json.dump(acts, open(JSON, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
        print('added', len(added), added)
    print('missing', missing)
    print('legs drawn (recolored, legs:false)', legged)


if __name__ == '__main__':
    main()
