# -*- coding: utf-8 -*-
"""가짜 단어 목록에서 진짜로 쓰이는 말을 뺀다 (12/27). make-pseudowords.mjs 로 다시 만든 뒤에도 한 번 돌린다.

  <wordfreq 가 깔린 파이썬> scripts/pseudowords-clean.py

만들 때 쓴 단어 목록(word-list)에는 이름과 몇몇 낱말이 없어서 ghana, megan, semen 이 가짜로 들어가 있었다.
- 영어 글에 실제로 나오는 말 (Zipf 1 넘음): 안다고 하면 맞는 답인데 틀린 것으로 쳐서 어휘량이 깎인다
- 흔한 단어 12,000개에서 글자 하나만 다른 여섯 글자 넘는 말 (metalic, miscrable): 어휘가 아니라 오타 찾기가 된다
- 몸이나 성을 떠올리게 하는 말
"""
import io, json, re, sys
from wordfreq import top_n_list, zipf_frequency

PATH = 'src/data/pseudowords.json'
AWKWARD = re.compile(r'sexu|sext|phall|semen|semin|pissy|porn|anal$|nigr|nigg|homut')
ABC = 'abcdefghijklmnopqrstuvwxyz'
common = {w for w in top_n_list('en', 12000) if len(w) >= 5 and w.isalpha()}


def typo_of(w):
    for i in range(len(w) + 1):
        head, tail = w[:i], w[i:]
        if any(head + c + tail in common for c in ABC):
            return True
        if tail and (head + tail[1:] in common or any(head + c + tail[1:] in common for c in ABC)):
            return True
        if len(tail) > 1 and head + tail[1] + tail[0] + tail[2:] in common:
            return True
    return False


words = json.load(io.open(PATH, encoding='utf-8'))
used = [w for w in words if zipf_frequency(w, 'en') >= 1]
typo = [w for w in words if len(w) >= 6 and w not in used and typo_of(w)]
odd = [w for w in words if AWKWARD.search(w) and w not in used and w not in typo]
drop = set(used) | set(typo) | set(odd)
keep = [w for w in words if w not in drop]
with io.open(PATH, 'w', encoding='utf-8', newline='\n') as f:
    f.write(json.dumps(keep, separators=(',', ':')))
sys.stdout.write('used %d, typo %d, odd %d (%s) -> %d left\n' % (len(used), len(typo), len(odd), ' '.join(odd), len(keep)))
