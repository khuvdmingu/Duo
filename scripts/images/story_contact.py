# 두 컷 확인판: 한 줄에 단어 둘 (앞·뒤 컷 나란히), 단어·뜻 표시 (story.mjs 가 부른다)
# 사용: python story_contact.py <story 폴더>
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

d = sys.argv[1]
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
lex = {}
for line in open(os.path.join(root, 'data', 'lexicon', 'words.jsonl'), encoding='utf-8'):
    if line.strip():
        r = json.loads(line)
        lex[r['id']] = r['senses'][0]['ko'] if r['senses'] else ''
ids = [l.strip() for l in open(os.path.join(d, 'words.txt'), encoding='utf-8') if l.strip()]
slug = lambda i: ''.join(c if c.isalnum() or c in '-_' else '_' for c in i.replace('#', '-'))
CW, CH, LAB, PAD, GAP = 400, 300, 44, 16, 6
COLS = 2
rows = (len(ids) + COLS - 1) // COLS
W = PAD + COLS * (2 * CW + GAP + PAD)
sheet = Image.new('RGB', (W, PAD + rows * (CH + LAB + PAD)), (15, 17, 21))
dr = ImageDraw.Draw(sheet)
f1 = ImageFont.truetype('C:/Windows/Fonts/malgunbd.ttf', 22)
for i, wid in enumerate(ids):
    x = PAD + (i % COLS) * (2 * CW + GAP + PAD)
    y = PAD + (i // COLS) * (CH + LAB + PAD)
    for k in (1, 2):
        p = os.path.join(d, 'cells', f'{slug(wid)}-{k}.webp')
        if os.path.exists(p):
            sheet.paste(Image.open(p).convert('RGB').resize((CW, CH), Image.LANCZOS), (x + (k - 1) * (CW + GAP), y))
    dr.text((x, y + CH + 8), f"{wid.split('#')[0]}  {lex.get(wid, '')}", fill=(236, 238, 242), font=f1)
out = os.path.join(d, '_확인판.jpg')
sheet.save(out, 'JPEG', quality=82)
print(out)
