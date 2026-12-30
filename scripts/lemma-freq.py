# -*- coding: utf-8 -*-
# Lemma frequency: sum of wordfreq frequencies over a word's inflected forms (Zipf scale).
# usage: python lemma-freq.py <words.jsonl> <irregular.json> <out.tsv> [spelling-variants.json]
# The other spelling of a headword (colourful / colorful) is counted too: the corpus is mostly American English.
import json, math, re, sys
from wordfreq import word_frequency

VOW = 'aeiou'

def syll(w):
    return len(re.findall(r'[aeiouy]+', w))

def verb_forms(w):
    f = {w}
    if len(w) < 2 or not w.isalpha():
        return f
    if w.endswith(('s', 'x', 'z', 'ch', 'sh', 'o')):
        f.add(w + 'es')
    elif w.endswith('y') and w[-2] not in VOW:
        f.add(w[:-1] + 'ies')
    else:
        f.add(w + 's')
    if w.endswith('ie'):
        f |= {w + 'd', w[:-2] + 'ying'}
    elif w.endswith(('ee', 'ye', 'oe')):
        f |= {w + 'd', w + 'ing'}
    elif w.endswith('e'):
        f |= {w + 'd', w[:-1] + 'ing'}
    elif w.endswith('y') and w[-2] not in VOW:
        f |= {w[:-1] + 'ied', w + 'ing'}
    else:
        cvc = len(w) >= 3 and w[-1] not in VOW + 'wxy' and w[-2] in VOW and (w[-3] not in VOW or w[-3:-1] == 'ui' and w[-4:-3] == 'q')
        if cvc and syll(w) == 1:
            f |= {w + w[-1] + 'ed', w + w[-1] + 'ing'}
        elif cvc:
            f |= {w + 'ed', w + 'ing', w + w[-1] + 'ed', w + w[-1] + 'ing'}
        else:
            f |= {w + 'ed', w + 'ing'}
    return f

def noun_forms(w):
    f = {w}
    if len(w) < 2 or not w.isalpha():
        return f
    if w.endswith(('s', 'x', 'z', 'ch', 'sh')):
        f.add(w + 'es')
    elif w.endswith('y') and w[-2] not in VOW:
        f.add(w[:-1] + 'ies')
    elif w.endswith('o'):
        f |= {w + 's', w + 'es'}
    else:
        f.add(w + 's')
    return f

def main():
    src, irr_path, out = sys.argv[1:4]
    alt = json.load(open(sys.argv[4], encoding='utf-8')) if len(sys.argv) > 4 else {}
    irr = json.load(open(irr_path, encoding='utf-8'))
    rows = [json.loads(l) for l in open(src, encoding='utf-8') if l.strip()]
    # a form that is itself another headword (grind -> ground, build -> building) belongs to that headword
    lemmas = {r['lemma'].lower() for r in rows}
    # forms whose count is mostly a proper noun (United States, United Kingdom)
    skip = {'unite': {'united'}}
    n = 0
    with open(out, 'w', encoding='utf-8', newline='\n') as o:
        for r in rows:
            w = r['lemma'].lower()
            # hyphenated or multi-word lemmas: wordfreq combines the parts' frequencies (make-up comes out like make), so skip them
            if not w.isalpha():
                continue
            pos = r.get('pos') or []
            forms = {w}
            for a in alt.get(w, []) if isinstance(alt.get(w), list) else []:
                a = a.lower()
                if a.isalpha():
                    forms |= {a} | (verb_forms(a) if 'v' in pos else set()) | (noun_forms(a) if 'n' in pos else set())
            if 'v' in pos:
                forms |= verb_forms(w)
                for x in irr.get('verbs', {}).get(r['lemma'], []):
                    forms |= set(x.split('/'))
            if 'n' in pos:
                forms |= noun_forms(w)
                p = irr.get('plurals', {}).get(r['lemma'])
                if p:
                    forms |= set(p.split('/'))
            forms = {x for x in forms if x == w or (x not in lemmas and x not in skip.get(w, ()))}
            total = sum(word_frequency(x, 'en') for x in forms)
            base = word_frequency(w, 'en')
            if total <= 0:
                continue
            o.write('%s|%.2f|%.2f\n' % (r['id'], math.log10(total * 1e9), math.log10(base * 1e9) if base > 0 else 0))
            n += 1
    print('rows', len(rows), 'written', n)

main()
