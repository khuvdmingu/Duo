"""앱 아이콘 4종(키위 머리띠 · 키위 번쩍 · Clawd 머리띠 · Clawd 번쩍)을 안드로이드 아이콘 자원으로 만든다.

  python scripts/app-icons.py ../duo-assets/icon-2026-12-07

- 원본(1024 정사각, 가운데 60% 안에 주인공)은 저장소 밖 duo-assets 에 둔다. 여기서 만든 것만 커밋.
- 적응형 아이콘: 바탕색(#181c2c) + 앞 그림(108dp 판 가운데 74dp 에 원본 전체). 기기 모양(원·스쿼클)으로 잘려도 원본 모서리만 조금 잘린다.
- 기본 아이콘(ic_launcher)은 키위 머리띠. 나머지는 AndroidManifest 의 activity-alias(IconKiwi4 …)가 쓴다.
- 앱 설정 「앱 아이콘」 미리보기용 작은 그림은 public/icons/<이름>.webp
"""
import os
import sys
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res')
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', 'duo-assets', 'icon-2026-12-07')
ICONS = {'kiwi1': 'icon-1.png', 'kiwi4': 'icon-4.png', 'clawd1': 'clawd-codex-1.png', 'clawd4': 'clawd-codex-2.png'}
DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}

ADAPTIVE = """<?xml version="1.0" encoding="utf-8"?>
<!-- scripts/app-icons.py 가 만든다 -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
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


def write(name, src):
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
        open(os.path.join(any26, f'{base}{suffix}.xml'), 'w', encoding='utf-8', newline='\n').write(ADAPTIVE.format(fg=f'{base}_foreground'))


def main():
    thumbs = os.path.join(ROOT, 'public', 'icons')
    os.makedirs(thumbs, exist_ok=True)
    for name, file in ICONS.items():
        src = Image.open(os.path.join(SRC, file)).convert('RGBA')
        write(name, src)
        if name == 'kiwi1':
            write('default', src)
        rounded(src.resize((160, 160), Image.LANCZOS), 36).save(os.path.join(thumbs, f'{name}.webp'), quality=88)
        print(name)


if __name__ == '__main__':
    main()
