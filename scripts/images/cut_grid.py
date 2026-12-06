# 2x2 판 그림을 칸별로 잘라 webp 로 저장한다.
# 사용: python -I cut-grid.py <grid.png> <out_dir> <이름1> <이름2> <이름3> <이름4>   (왼위, 오른위, 왼아래, 오른아래 순)
# 칸 사이 여백은 가장 어두운 남색(#0F1115)이라, 그 색과 다른 픽셀의 범위로 칸을 찾는다.
import os
import sys
import numpy as np
from PIL import Image

GUTTER = np.array([15, 17, 21])
OUT_W = 0  # 0 = 원래 크기 그대로 (키워 봐야 선명해지지 않음, 앱용 크기는 publish 단계에서)


def content_box(a):
    diff = np.abs(a.astype(int) - GUTTER).sum(axis=2) > 30
    rows = np.where(diff.mean(axis=1) > 0.35)[0]
    cols = np.where(diff.mean(axis=0) > 0.35)[0]
    if not len(rows) or not len(cols):
        return 0, 0, a.shape[1], a.shape[0]
    return cols[0], rows[0], cols[-1] + 1, rows[-1] + 1


def main():
    src, out_dir, *names = sys.argv[1:]
    os.makedirs(out_dir, exist_ok=True)
    im = Image.open(src).convert('RGB')
    a = np.asarray(im)
    h, w = a.shape[:2]
    quads = [(0, 0, w // 2, h // 2), (w // 2, 0, w, h // 2), (0, h // 2, w // 2, h), (w // 2, h // 2, w, h)]
    for name, (x0, y0, x1, y1) in zip(names, quads):
        sub = a[y0:y1, x0:x1]
        bx0, by0, bx1, by1 = content_box(sub)
        cell = Image.fromarray(sub[by0:by1, bx0:bx1])
        # 4:3 로 맞춤 (가운데 기준으로 살짝 잘라 냄)
        cw, ch = cell.size
        tw, th = (cw, round(cw * 3 / 4)) if cw * 3 / 4 <= ch else (round(ch * 4 / 3), ch)
        left, top = (cw - tw) // 2, (ch - th) // 2
        cell = cell.crop((left, top, left + tw, top + th))
        if OUT_W and cell.width < OUT_W:
            cell = cell.resize((OUT_W, round(OUT_W * 3 / 4)), Image.LANCZOS)
        out = os.path.join(out_dir, f'{name}.webp')
        cell.save(out, 'WEBP', quality=80, method=6)
        print(f'{name} {cw}x{ch}')


if __name__ == '__main__':
    main()
