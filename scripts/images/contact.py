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
        lex[r['id']] = r['senses'][0]['ko'] if r['senses'] else ''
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
    p = os.path.join(d, 'cells', slug(wid) + '.webp')
    if os.path.exists(p):
        sheet.paste(Image.open(p).convert('RGB').resize((CW, CH), Image.LANCZOS), (x, y))
    else:
        dr.text((x + 10, y + 10), '없음', fill=(255, 123, 114), font=f1)
    lemma, pos = wid.split('#')[:2]
    dr.text((x + 4, y + CH + 4), f'{i + 1}. {lemma} ({pos})', fill=(236, 238, 242), font=f1)
    dr.text((x + 4, y + CH + 30), lex.get(wid, ''), fill=(154, 161, 173), font=f2)
sheet.save(os.path.join(d, '_확인판.jpg'), quality=85)
