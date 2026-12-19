# -*- coding: utf-8 -*-
"""단어 원본의 표제어마다 영어 빈도(Zipf 0~8)를 뽑아 `lemma|zipf` 줄로 낸다 (12/12).

  <wordfreq 가 깔린 파이썬> scripts/freq-wordfreq.py data/lexicon/words.jsonl out.txt
  node scripts/lexicon.mjs import-freq out.txt --source wordfreq-3.1.1
  node scripts/build-words.mjs

자료: wordfreq (https://github.com/rspeer/wordfreq, 코드 Apache-2.0 · 자료 CC BY-SA 4.0).
값이 0 인(목록에 없는) 표제어는 내지 않는다 → 그 단어는 「같은 수준 평균」으로 친다.
낱말이 둘 넘는 표제어(ice cream · well-being)도 내지 않는다: wordfreq 는 낱말 빈도를 합쳐 어림하는데 make-up 처럼 흔한 낱말 둘이면 터무니없이 높게 나온다.
"""
import io, json, re, sys
from wordfreq import zipf_frequency

src, out = sys.argv[1], sys.argv[2]
lemmas = []
seen = set()
for line in io.open(src, encoding='utf-8'):
    line = line.strip()
    if not line:
        continue
    lemma = json.loads(line)['lemma']
    if lemma not in seen:
        seen.add(lemma)
        lemmas.append(lemma)
n = 0
with io.open(out, 'w', encoding='utf-8', newline='\n') as f:
    for lemma in lemmas:
        if re.search(r"[\s\-']", lemma):
            continue
        z = zipf_frequency(lemma, 'en', wordlist='best')
        if z > 0:
            f.write('%s|%.2f\n' % (lemma, z))
            n += 1
sys.stdout.write('%d / %d\n' % (n, len(lemmas)))
