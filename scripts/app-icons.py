"""앱 아이콘 24종(클라드 12, 키위 8, 글자 4)을 안드로이드 아이콘 자원으로 만든다.

  python scripts/app-icons.py                 모두
  python scripts/app-icons.py clawd5 kiwi5    고른 것만

- 원본(정사각, 가운데 60% 안에 주인공)은 저장소 밖 ../duo-assets 에 둔다. 여기서 만든 것만 커밋.
- 적응형 아이콘: 바탕색 + 앞 그림(108dp 판 가운데 74dp 에 원본 전체). 기기 모양(원·스쿼클)으로 잘려도 원본 모서리만 조금 잘린다.
- 바탕색은 원본 가장자리와 같게 (12/7 네 가지는 남색 #181c2c 하나를 같이 쓰고, 12/23 부터는 아이콘마다 values/ic_launcher_colors.xml).
- 기본 아이콘(ic_launcher)은 키위 머리띠. 나머지는 AndroidManifest 의 activity-alias(IconKiwi4 …)가 쓴다.
- 12/23 저녁에 더한 18종(SLIM)은 앞 그림을 xxxhdpi webp 한 장만 둔다. minSdk 26 이라 늘 적응형 아이콘이 쓰이고
  작은 화면은 시스템이 줄여 쓴다. 옛 6종처럼 밀도마다 PNG 15장을 두면 하나에 0.35MB 씩 늘어난다.
- 앱 설정 「앱 아이콘」 미리보기용 작은 그림은 public/icons/<이름>.webp
- 새 아이콘을 넣으면 같이 고칠 곳: AndroidManifest.xml, WidgetBridgePlugin.java setIcon, src/native/widget.ts APP_ICONS, src/data/types.ts appIcon
  (src/native/appIcons.test.ts 가 빠진 곳을 찾는다)
"""
import os
import sys
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res')
SRC = os.path.join(ROOT, '..', 'duo-assets')
OLD, NEW = 'icon-2026-12-07', 'icon-2026-12-22/cells'
ICONS = {
    'kiwi1': f'{OLD}/icon-1.png',
    'kiwi4': f'{OLD}/icon-4.png',
    'clawd1': f'{OLD}/clawd-codex-1.png',
    'clawd4': f'{OLD}/clawd-codex-2.png',
    'kiwi5': f'{NEW}/D3.png',  # 화난 키위의 발목을 a 가 붙잡음 (12/23 사용자가 고름)
    'clawd5': f'{NEW}/E1.png',  # Clawd 의 발목을 a 가 붙잡음
    # 12/22 후보의 나머지 (12/23 사용자: 「다 추가해줘」)
    'clawd6': f'{NEW}/A1.png',
    'clawd7': f'{NEW}/A2.png',
    'clawd8': f'{NEW}/A3.png',
    'clawd9': f'{NEW}/A4.png',
    'clawd10': f'{NEW}/D1.png',
    'clawd11': f'{NEW}/D2.png',
    'clawd12': f'{NEW}/E2.png',
    'clawd13': f'{NEW}/E3.png',
    'clawd14': f'{NEW}/E4.png',
    'kiwi6': f'{NEW}/B1.png',
    'kiwi7': f'{NEW}/B2.png',
    'kiwi8': f'{NEW}/B3.png',
    'kiwi9': f'{NEW}/B4.png',
    'kiwi10': f'{NEW}/D4.png',
    'letter1': f'{NEW}/C1.png',
    'letter2': f'{NEW}/C2.png',
    'letter3': f'{NEW}/C3.png',
    'letter4': f'{NEW}/C4.png',
}
SLIM = set(list(ICONS)[6:])
# 원으로 잘리면 글자나 발이 가장자리에 닿아서 조금 줄이고 옮긴다 (크기, 위로, 오른쪽으로 옮길 비율).
# 남는 곳은 원본 가장자리 색으로 잇는다. kiwi7, letter2 는 그림이 원래 가장자리까지 차 있어서 그대로 둔다
FIT = {
    'clawd5': (0.92, 0.07),
    'clawd6': (0.94, 0.07, 0.02),
    'clawd7': (0.90, 0.06, 0),
    'clawd8': (0.94, 0, -0.02),
    'clawd9': (0.94, 0.05, 0),
    'clawd10': (0.98, 0.08, 0.01),
    'clawd11': (0.97, 0.06, 0),
    'clawd12': (0.97, 0.06, 0.01),
    'clawd13': (0.95, 0, -0.03),
    'clawd14': (0.97, 0.04, 0),
    'kiwi6': (0.96, 0.05, 0),
    'kiwi8': (0.92, 0.05, -0.02),
    'kiwi9': (0.88, -0.03, 0.01),
    'kiwi10': (0.97, 0, 0.02),
    'letter1': (1, 0.04, -0.02),
    'letter3': (0.94, 0.07, 0.02),
    'letter4': (0.96, 0.06, 0.01),
}
NOTIF = os.path.join(RES, 'drawable-nodpi')
DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}

ADAPTIVE = """<?xml version="1.0" encoding="utf-8"?>
<!-- scripts/app-icons.py 가 만든다 -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/{bg}"/>
    <foreground android:drawable="@mipmap/{fg}"/>
</adaptive-icon>
"""


def rounded(im, r):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    out.paste(im, (0, 0), m)
    return out


def circle(im):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).ellipse([0, 0, im.width - 1, im.height - 1], fill=255)
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    out.paste(im, (0, 0), m)
    return out


def fit(im, scale, up, right=0):
    """줄이고 옮긴다. 비는 곳은 가장자리 줄을 늘여 채운다 (바탕이 거의 한 색인 그림에만)"""
    n = im.width
    k = round(n * scale)
    small = im.resize((k, k), Image.LANCZOS)
    x, y = (n - k) // 2 + round(n * right), (n - k) // 2 - round(n * up)
    out = small.transform((n, n), Image.AFFINE, (1, 0, -x, 0, 1, -y))
    left, top, end, bottom = max(0, x), max(0, y), min(n, x + k), min(n, y + k)
    core = out.crop((left, top, end, bottom))
    if left > 0:
        out.paste(core.crop((0, 0, 1, core.height)).resize((left, core.height)), (0, top))
    if end < n:
        out.paste(core.crop((core.width - 1, 0, core.width, core.height)).resize((n - end, core.height)), (end, top))
    if top > 0:
        out.paste(out.crop((0, top, n, top + 1)).resize((n, top)), (0, 0))
    if bottom < n:
        out.paste(out.crop((0, bottom - 1, n, bottom)).resize((n, n - bottom)), (0, bottom))
    return out


def edge_color(im):
    """원본 가장자리 평균색"""
    rgb, n = im.convert('RGB'), im.width
    px = [rgb.getpixel(p) for i in range(0, n, 8) for p in ((i, 2), (i, n - 3), (2, i), (n - 3, i))]
    return '#' + ''.join(f'{round(sum(c[k] for c in px) / len(px)):02x}' for k in range(3))


def write_colors():
    """12/7 네 가지가 아닌 아이콘의 바탕색.
    원본이 없는 아이콘은 지금 파일의 색을 그대로 둔다 (12/24 QA N7: 하나만 다시 만들어도 24개 원본을 다 읽다가 멈췄다)"""
    path = os.path.join(RES, 'values', 'ic_launcher_colors.xml')
    import re
    old = dict(re.findall(r'name="ic_launcher_(\w+)_background">([^<]+)<', open(path, encoding='utf-8').read())) if os.path.exists(path) else {}
    rows = []
    for n, f in ICONS.items():
        if f.startswith(OLD):
            continue
        if os.path.exists(os.path.join(SRC, f)):
            c = edge_color(load(n))
        elif n in old:
            c = old[n]
            print(f'{n}: 원본이 없어 바탕색을 그대로 둠')
        else:
            raise SystemExit(f'{n}: 원본도 지금 바탕색도 없음 ({os.path.join(SRC, f)})')
        rows.append(f'    <color name="ic_launcher_{n}_background">{c}</color>')
    text = '<?xml version="1.0" encoding="utf-8"?>\n<!-- scripts/app-icons.py 가 만든다 -->\n<resources>\n' + '\n'.join(rows) + '\n</resources>\n'
    open(path, 'w', encoding='utf-8', newline='\n').write(text)


def load(name):
    im = Image.open(os.path.join(SRC, ICONS[name])).convert('RGBA')
    return fit(im, *FIT[name]) if name in FIT else im


def write(name, src, bg='ic_launcher_background'):
    base = 'ic_launcher' if name == 'default' else f'ic_launcher_{name}'
    for d, k in DENS.items():
        folder = os.path.join(RES, f'mipmap-{d}')
        os.makedirs(folder, exist_ok=True)
        fsize, inner, legacy = round(108 * k), round(74 * k), round(48 * k)
        fg = Image.new('RGBA', (fsize, fsize), (0, 0, 0, 0))
        fg.paste(src.resize((inner, inner), Image.LANCZOS), ((fsize - inner) // 2, (fsize - inner) // 2))
        fg.save(os.path.join(folder, f'{base}_foreground.png'), optimize=True)
        small = src.resize((legacy, legacy), Image.LANCZOS)
        rounded(small, round(legacy * 0.22)).save(os.path.join(folder, f'{base}.png'), optimize=True)
        circle(small).save(os.path.join(folder, f'{base}_round.png'), optimize=True)
    any26 = os.path.join(RES, 'mipmap-anydpi-v26')
    for suffix in ('', '_round'):
        open(os.path.join(any26, f'{base}{suffix}.xml'), 'w', encoding='utf-8', newline='\n').write(ADAPTIVE.format(fg=f'{base}_foreground', bg=bg))


def write_slim(name, src):
    """앞 그림 webp 한 장 + 적응형 아이콘 xml"""
    k = DENS['xxxhdpi']
    fsize, inner = 108 * k, 74 * k
    fg = Image.new('RGBA', (fsize, fsize), (0, 0, 0, 0))
    fg.paste(src.resize((inner, inner), Image.LANCZOS), ((fsize - inner) // 2, (fsize - inner) // 2))
    fg.save(os.path.join(RES, 'mipmap-xxxhdpi', f'ic_launcher_{name}_foreground.webp'), quality=92, method=6)
    for suffix in ('', '_round'):
        text = ADAPTIVE.format(fg=f'ic_launcher_{name}_foreground', bg=f'ic_launcher_{name}_background')
        open(os.path.join(RES, 'mipmap-anydpi-v26', f'ic_launcher_{name}{suffix}.xml'), 'w', encoding='utf-8', newline='\n').write(text)


def main():
    thumbs = os.path.join(ROOT, 'public', 'icons')
    os.makedirs(thumbs, exist_ok=True)
    names = sys.argv[1:] or list(ICONS)
    for name in names:
        src = load(name)
        old = ICONS[name].startswith(OLD)
        if name in SLIM:
            write_slim(name, src)
        else:
            write(name, src, 'ic_launcher_background' if old else f'ic_launcher_{name}_background')
        if name == 'kiwi1':
            write('default', src)
        rounded(src.resize((160, 160), Image.LANCZOS), 36).save(os.path.join(thumbs, f'{name}.webp'), quality=88)
        # 알림 안 큰 그림 (src/native/reminder.ts): Clawd 아이콘을 골랐으면 그 그림. 12/7 것은 이미 있다
        if not old and name.startswith('clawd'):
            big = rounded(src.resize((192, 192), Image.LANCZOS), 42)
            if name in SLIM:
                big.save(os.path.join(NOTIF, f'notif_{name}.webp'), quality=90, method=6)
            else:
                big.save(os.path.join(NOTIF, f'notif_{name}.png'), optimize=True)
        print(name)
    write_colors()


if __name__ == '__main__':
    main()
