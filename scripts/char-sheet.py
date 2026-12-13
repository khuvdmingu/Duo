# 캐릭터 시안 판 (12/12): scripts/char-sheet.mjs 가 뽑은 <판>.rgba + <판>.json 을 PNG(멈춘 장면) · WebP(움직임)로.
#   python scripts/char-sheet.py <폴더> [판 이름…]
# 첫 장은 멈춘 장면(몸짓마다 잘 보이는 순간), 나머지는 12fps 움직임. 글자는 여기서 얹는다 (맑은 고딕).
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FONT = "C:/Windows/Fonts/malgun.ttf"
BOLD = "C:/Windows/Fonts/malgunbd.ttf"


def font(size, bold=False):
    try:
        return ImageFont.truetype(BOLD if bold else FONT, size)
    except OSError:
        return ImageFont.load_default()


def main():
    folder = Path(sys.argv[1])
    only = set(sys.argv[2:])
    for meta_path in sorted(folder.glob("*.json")):
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        if only and meta["id"] not in only:
            continue
        w, h, n = meta["w"], meta["h"], meta["frames"]
        raw = (folder / f"{meta['id']}.rgba").read_bytes()
        size = w * h * 4
        # 글자 판 (투명) 을 한 번 만들어 모든 장면에 얹는다
        text = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(text)
        for lb in meta["labels"]:
            x, y = lb["x"], lb["y"]
            if lb.get("code"):
                f = font(lb["size"] - 1, True)
                d.text((x, y), lb["code"], font=f, fill=(140, 158, 255, 255))
                x += d.textlength(lb["code"], font=f) + 6
            d.text((x, y), lb["text"], font=font(lb["size"], lb.get("bold", False)), fill=(236, 232, 222, 255))
        frames = []
        for i in range(n + 1):
            im = Image.frombuffer("RGBA", (w, h), raw[i * size : (i + 1) * size], "raw", "RGBA", 0, 1)
            frames.append(Image.alpha_composite(im, text).convert("RGB"))
        frames[0].save(folder / f"{meta['id']}.png")
        if n == 0:
            print(meta["id"], "→ png", f"{w}x{h}")
            continue
        frames[1].save(
            folder / f"{meta['id']}.webp",
            save_all=True,
            append_images=frames[2:],
            duration=round(1000 / meta["fps"]),
            loop=0,
            quality=82,
            method=4,
        )
        print(meta["id"], "→ png · webp", f"{w}x{h}")


main()
