# 묶음 확인판: 칸마다 단어·대표 뜻을 붙여 4열로 (run.mjs 가 부른다)
# 사용: python contact.py <batch 폴더>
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
        lex[r['id']] = [x['ko'] for x in r['senses']]
ids = [l.strip() for l in open(os.path.join(d, 'words.txt'), encoding='utf-8') if l.strip()]
slug = lambda i: ''.join(c if c.isalnum() or c in '-_' else '_' for c in i.replace('#', '-'))
CW, CH, LAB, PAD, COLS = 480, 360, 54, 16, 4
rows = (len(ids) + COLS - 1) // COLS
sheet = Image.new('RGB', (PAD + COLS * (CW + PAD), PAD + rows * (CH + LAB + PAD)), (15, 17, 21))
dr = ImageDraw.Draw(sheet)
f1 = ImageFont.truetype('C:/Windows/Fonts/malgunbd.ttf', 22)
f2 = ImageFont.truetype('C:/Windows/Fonts/malgun.ttf', 18)
for i, wid in enumerate(ids):
    x = PAD + (i % COLS) * (CW + PAD)
    y = PAD + (i // COLS) * (CH + LAB + PAD)
    # 둘째 뜻 그림(12/12)은 「단어 id~s뜻번호」 → 파일은 <slug>-s<번호>.webp, 이름표는 그 뜻
    base, _, sn = wid.partition('~s')
    k = int(sn) if sn else 0
    p = os.path.join(d, 'cells', slug(base) + (f'-s{k}' if sn else '') + '.webp')
    if os.path.exists(p):
        sheet.paste(Image.open(p).convert('RGB').resize((CW, CH), Image.LANCZOS), (x, y))
    else:
        dr.text((x + 10, y + 10), '없음', fill=(255, 123, 114), font=f1)
    lemma, pos = base.split('#')[:2]
    senses = lex.get(base, [])
    dr.text((x + 4, y + CH + 4), f'{i + 1}. {lemma} ({pos}{f" · 뜻 {k + 1}" if sn else ""})', fill=(236, 238, 242), font=f1)
    dr.text((x + 4, y + CH + 30), (senses[k] if k < len(senses) else '') + (f'   (대표: {senses[0]})' if sn and senses else ''), fill=(154, 161, 173), font=f2)
sheet.save(os.path.join(d, '_확인판.jpg'), quality=85)
