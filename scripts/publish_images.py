"""그림을 앱에 넣을 크기로 바꿔 public/img/words/ 에 저장한다 (scripts/lexicon.mjs publish-images 가 부른다).

입력: JSON 파일 [[원본 경로, 결과 경로], ...]
결과: 720x540 webp (화질 78). 2x2 판에서 자른 칸은 원래 약 680x500 이라 더 크게 저장해도 선명해지지 않는다.
"""
import json
import os
import sys

from PIL import Image

W, H, Q = 720, 540, 78


def main():
    pairs = json.load(open(sys.argv[1], encoding='utf-8'))
    done = 0
    total = 0
    for src, dst in pairs:
        im = Image.open(src).convert('RGB')
        # 4:3 으로 가운데 맞춤
        w, h = im.size
        tw, th = (w, round(w * 3 / 4)) if w * 3 / 4 <= h else (round(h * 4 / 3), h)
        left, top = (w - tw) // 2, (h - th) // 2
        im = im.crop((left, top, left + tw, top + th)).resize((W, H), Image.LANCZOS)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        im.save(dst, 'WEBP', quality=Q, method=6)
        done += 1
        total += os.path.getsize(dst)
    print(json.dumps({'count': done, 'kb': round(total / 1024)}))


if __name__ == '__main__':
    main()
