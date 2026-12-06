"""Oxford 3000/5000 'by CEFR level' PDF 에서 뽑은 텍스트(pdftotext 기본 모드)를 단어 목록으로 바꾼다.

사용: python -I scripts/parse_oxford.py <3000.txt> <5000.txt> <word-list words.txt> > out.json
결과: [{"lemma", "pos": [...], "level", "note", "list"}]  (note = 같은 철자 다른 뜻 구분, 예: "money")

Oxford 의 수준 분류는 저장소에 넣지 않는다. 빌드할 때 공식 PDF 에서 뽑아 쓴다.
"""
import json
import re
import sys

POS_MAP = {
    'n.': 'n', 'noun.': 'n', 'v.': 'v', 'adj.': 'adj', 'adv.': 'adv', 'prep.': 'prep', 'conj.': 'conj',
    'pron.': 'pron', 'det.': 'det', 'exclam.': 'exclam', 'number': 'num',
    'modal v.': 'v', 'auxiliary v.': 'v', 'linking v.': 'v',
    'indefinite article': 'det', 'definite article': 'det', 'infinitive marker': 'prep',
}
POS_ALT = '|'.join(sorted((re.escape(p) for p in POS_MAP), key=len, reverse=True))
POS_GROUP = rf'(?:{POS_ALT})(?:\s*[,/]\s*(?:{POS_ALT}))*'
ENTRY = re.compile(rf'(?P<head>[^\s].*?)\s+(?P<pos>{POS_GROUP})(?=\s|$)')
LEVEL = re.compile(r'^(A1|A2|B1|B2|C1)$')
NOISE = re.compile(r'(Oxford University Press|The Oxford [35]000(TM|™)? by CEFR level|^\s*\d+\s*/\s*\d+\s*$|^The Oxford [35]000 (is|is an))')


def load_words(path):
    with open(path, encoding='utf-8') as f:
        return set(w.strip() for w in f if w.strip())


# 여러 단어 항목의 뒷말 (PDF 에서 띄어쓰기가 빠지는 경우: becauseof, haveto, icecream, noone)
TAIL_WORDS = {'of', 'to', 'one', 'cream', 'right', 'more', 'than', 'that', 'as', 'if', 'though', 'well', 'front', 'out', 'up', 'on'}


def fix_spacing(head, words):
    """PDF 에서 띄어쓰기가 빠진 여러 단어 항목을 되살린다 (becauseof → because of)."""
    if ' ' in head or '-' in head or head[:1].isupper() or head.lower() in words:
        return head
    low = head.lower()
    for i in range(2, len(low) - 1):
        if low[i:] in TAIL_WORDS and low[:i] in words:
            return head[:i] + ' ' + head[i:]
    return head


def parse(text, list_name, words):
    level = None
    out = []
    lines = []
    for line in text.splitlines():
        s = line.strip()
        if not s or NOISE.search(s):
            continue
        m = LEVEL.match(s)
        if m:
            if lines:
                out += parse_block(' '.join(lines), level, list_name, words)
                lines = []
            level = m.group(1)
            continue
        lines.append(s)
    if lines:
        out += parse_block(' '.join(lines), level, list_name, words)
    return out


def parse_block(text, level, list_name, words):
    rows = []
    for m in ENTRY.finditer(text):
        head = m.group('head').strip()
        pos = [POS_MAP[p.strip()] for p in re.split(r'\s*[,/]\s*', m.group('pos'))]
        note = None
        nm = re.search(r'\(([^)]*)\)', head)
        if nm:
            note = nm.group(1).strip()
            head = (head[: nm.start()] + head[nm.end():]).strip()
        head = head.replace('’', "'").replace('™', '').replace('TM', '') if head.endswith('TM') or '™' in head or '’' in head else head
        head = re.sub(r'(?<=[A-Za-z])\s?\d+$', '', head).strip()  # do1, do 1 → do
        if head.startswith('a, an'):
            head = 'a'
        head = fix_spacing(head, words)
        if not head or not level:
            continue
        rows.append({'lemma': head, 'pos': list(dict.fromkeys(pos)), 'level': level, 'note': note, 'list': list_name})
    return rows


def main():
    t3, t5, wl = sys.argv[1:4]
    words = load_words(wl)
    rows = parse(open(t3, encoding='utf-8', errors='replace').read(), '3000', words)
    rows += parse(open(t5, encoding='utf-8', errors='replace').read(), '5000', words)
    sys.stdout.reconfigure(encoding='utf-8')  # Windows 기본(cp949) 대신 UTF-8 로
    json.dump(rows, sys.stdout, ensure_ascii=False)


if __name__ == '__main__':
    main()
