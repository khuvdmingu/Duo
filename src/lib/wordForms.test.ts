import { describe, expect, it } from 'vitest'
import { word } from '@/srs/testkit'
import { appWordsForTest } from '@/features/compose/testdata'
import { acceptAlts, buildFormIndex, buildFormMap, formKinds, formsOf, variantPairs } from './wordForms'

/*
 * 꼴 표 꺼내기 (12/11 문장 만들기 1단계). 해석 연습(features/translate/round.ts)이 쓰던 formsOf·buildFormMap 을
 * 이 파일로 옮겼다. 해석 연습은 이 둘로 문장 속 배운 단어를 찾고 점수를 매기니, 앱 단어 전체에 돌린 결과의
 * 지문이 옮기기 전과 같으면 같은 문장을 고른다.
 */
function fingerprint(ws = appWordsForTest()) {
  const m = buildFormMap(ws)
  const s = [...m.entries()].map(([f, w]) => f + '>' + w.id).join('\n')
  const f = ws.map((w) => w.id + ':' + formsOf(w).join(',')).join('\n')
  let h = 0x811c9dc5
  for (const c of s + '#' + f) {
    h ^= c.charCodeAt(0)
    h = Math.imul(h, 0x01000193)
  }
  return `${m.size} ${(h >>> 0).toString(36)}`
}

describe('꼴 표 — 해석 연습 동작 그대로', () => {
  it('앱 단어 전체의 꼴 표 지문이 옮기기 전(round.ts 안쪽 함수)과 같다', () => {
    // 옮기기 전 코드로 잰 값 (12/11, 단어 5,322개). 단어 파일이 바뀌면 이 값도 바뀐다 → 옛 코드로 다시 재서 고친다
    // 12/27: 규칙 꼴의 철자를 고쳐(agreing → agreeing, stoped 뺌) 값이 바뀌었다. 전에는 12455 1uaijpp
    // 12/28: lie(거짓말하다)에서 lay, lain 을 빼고 businessmen, spokesmen, spokeswomen 을 넣어 바뀌었다 (진짜 Oxford 목록으로 옛 표와 견줘 이 넷뿐인 것을 확인). 전에는 12327 1uii6nm
    expect(fingerprint()).toBe('12329 1k9riel')
  })

  it('규칙 꼴의 철자가 맞다 (12/27)', () => {
    const v = (lemma: string) => formKinds(word({ lemma, pos: 'v' })).filter(([, k]) => k === 'past' || k === 'ing').map(([f]) => f).join(' ')
    expect(v('agree')).toBe('agreed agreeing')
    expect(v('tie')).toBe('tied tying')
    expect(v('prefer')).toBe('preferred preferring')
    expect(v('offer')).toBe('offered offering')
    expect(v('visit')).toBe('visited visiting')
    expect(v('star')).toBe('starred starring')
    expect(v('stare')).toBe('stared staring')
    expect(v('equip')).toBe('equipped equipping')
    expect(v('panic')).toBe('panicked panicking')
    expect(v('travel')).toBe('traveled travelled traveling travelling')
    expect(v('fix')).toBe('fixed fixing')
    expect(v('enjoy')).toBe('enjoyed enjoying')
    const adj = (lemma: string) => formsOf(word({ lemma, pos: 'adj' }))
    expect(adj('big')).toEqual(expect.arrayContaining(['bigger', 'biggest']))
    expect(adj('big')).not.toContain('biger')
    expect(adj('quiet')).toContain('quieter')
    const n = (lemma: string) => formsOf(word({ lemma, pos: 'n' }))
    expect(n('potato')).toContain('potatoes')
    expect(n('photo')).toContain('photos')
    expect(n('stomach')).toContain('stomachs')
    expect(n('match')).toContain('matches')
  })

  it('문장 속 found 는 설립하다가 아니라 find 로 읽는다 (12/27)', () => {
    const found = word({ lemma: 'found', pos: 'v', level: 'B2' })
    const rise = word({ lemma: 'rise', pos: 'v', level: 'A2', irr: { kind: 'verb', forms: ['rose', 'risen'] } })
    const rose = word({ lemma: 'rose', pos: 'n', level: 'B2' })
    const m = buildFormMap([found, rise, rose])
    // find 를 안 배웠으면(A1) 밑줄을 안 긋는다
    expect(m.get('found')).toBeUndefined()
    expect(m.get('founded')?.lemma).toBe('found')
    expect(m.get('rose')?.lemma).toBe('rise')
    expect(m.get('roses')?.lemma).toBe('rose')
  })

  it('흔한 변화형', () => {
    expect(formsOf(word({ lemma: 'stop', pos: 'v' }))).toEqual(expect.arrayContaining(['stops', 'stopped', 'stopping']))
    expect(formsOf(word({ lemma: 'study', pos: 'v' }))).toEqual(expect.arrayContaining(['studies', 'studied', 'studying']))
    expect(formsOf(word({ lemma: 'make', pos: 'v', irr: { kind: 'verb', forms: ['made', 'made'] } }))).toEqual(expect.arrayContaining(['makes', 'making', 'made']))
  })

  it('A1·기능어·두 글자 단어는 해석 연습 꼴 표에서 뺀다', () => {
    const m = buildFormMap([word({ lemma: 'cat', level: 'A1' }), word({ lemma: 'among', pos: 'prep' }), word({ lemma: 'ox' }), word({ lemma: 'debate' })])
    expect([...new Set(m.values())].map((w) => w.lemma)).toEqual(['debate'])
  })
})

describe('꼴 종류 (문장 만들기)', () => {
  it('-s: 명사만이면 pl, 동사만이면 3sg, 둘 다면 pl', () => {
    const k = (lemma: string, posList: string[]) => formKinds(word({ lemma, pos: posList[0], posList })).find(([f]) => f === lemma + 's')?.[1]
    expect(k('decision', ['n'])).toBe('pl')
    expect(k('decide', ['v'])).toBe('3sg')
    expect(k('plan', ['n', 'v'])).toBe('pl')
  })

  it('불규칙 동사는 과거·과거분사, 규칙 -ed 는 과거이면서 과거분사', () => {
    const go = formKinds(word({ lemma: 'go', pos: 'v', irr: { kind: 'verb', forms: ['went', 'gone'] } }))
    expect(go).toContainEqual(['went', 'past', undefined])
    expect(go).toContainEqual(['gone', 'pp', undefined])
    expect(go.some(([f]) => f === 'goed')).toBe(false)
    const make = formKinds(word({ lemma: 'make', pos: 'v', irr: { kind: 'verb', forms: ['made', 'made'] } }))
    expect(make).toContainEqual(['made', 'past', true])
    expect(formKinds(word({ lemma: 'decide', pos: 'v' }))).toContainEqual(['decided', 'past', true])
  })

  it('모든 단어 꼴 표: 표제어 칸이 앞, 여러 단어가 걸리면 모두', () => {
    const idx = buildFormIndex([word({ lemma: 'saw', pos: 'n' }), word({ lemma: 'see', pos: 'v', irr: { kind: 'verb', forms: ['saw', 'seen'] } })])
    expect(idx.get('saw')!.map((e) => [e.lemma, e.kind])).toEqual([['saw', undefined], ['see', 'past']])
  })
})

describe('정답으로 받아 줄 다른 철자 (12/20 K1·K2·K5)', () => {
  const begin = word({ lemma: 'begin', pos: 'v', irr: { kind: 'verb', forms: ['began', 'begun'] }, forms: ['began', 'begun'] })
  const burn = word({ lemma: 'burn', pos: 'v', irr: { kind: 'verb', forms: ['burned/burnt', 'burned/burnt'] }, forms: ['burned', 'burnt', 'burned', 'burnt'] })
  const flavour = word({ lemma: 'flavour', pos: 'n', forms: ['flavor'] })
  const realize = word({ lemma: 'realize', pos: 'v', forms: ['realise'] })
  const be = word({ lemma: 'be', pos: 'v', irr: { kind: 'verb', forms: ['was/were', 'been'] }, forms: ['was', 'were', 'been'] })
  const fish = word({ lemma: 'fish', pos: 'n', irr: { kind: 'plural', forms: ['fish/fishes'] }, forms: ['fish', 'fishes'] })

  it('K2: 다른 칸의 불규칙 꼴은 넣지 않고, 같은 칸의 a/b 만', () => {
    expect(acceptAlts(begin, 'began')).toEqual([])
    expect(acceptAlts(begin, 'begin')).toEqual([])
    expect(acceptAlts(burn, 'burnt')).toEqual(['burned'])
    expect(acceptAlts(be, 'was')).toEqual([])
    expect(acceptAlts(fish, 'fish')).toEqual([])
  })

  it('K5: 영·미 철자는 같은 꼴끼리', () => {
    expect(acceptAlts(flavour, 'flavour')).toEqual(['flavor'])
    expect(acceptAlts(flavour, 'flavours')).toEqual(['flavors'])
    expect(acceptAlts(realize, 'realized')).toEqual(['realised'])
    expect(acceptAlts(realize, 'realize')).toEqual(['realise'])
    // 표에 빠져 있던 짝 (12/27): 철자 카드에서도, 단어장 찾기에서도
    for (const [id, us] of [['neighbourhood#n', 'neighborhood'], ['fibre#n', 'fiber'], ['practise#v', 'practice']]) {
      const w = appWordsForTest().find((x) => x.id === id)!
      expect(acceptAlts(w, w.lemma)).toEqual([us])
      expect(formsOf(w)).toContain(us)
    }
  })

  it('K1: 짝 표는 양쪽으로, 표제어와 같은 불규칙형은 거꾸로 잇지 않는다', () => {
    const m = variantPairs([flavour, burn, be, fish])
    expect(m.get('flavors')?.has('flavours')).toBe(true)
    expect(m.get('burned')?.has('burnt')).toBe(true)
    expect(m.get('was')).toBeUndefined()
    expect(m.get('fish')).toBeUndefined()
  })
})

describe('정답으로 받아 줄 다른 철자 (12/24 QA G1~G3)', () => {
  const get = word({ lemma: 'get', pos: 'v', irr: { kind: 'verb', forms: ['got', 'got/gotten'] }, forms: ['got', 'got', 'gotten'] })
  const bear = word({ lemma: 'bear', pos: 'v', irr: { kind: 'verb', forms: ['bore', 'born/borne'] }, forms: ['bore', 'born', 'borne'] })
  const old = word({ lemma: 'old', pos: 'adj', irr: { kind: 'compare', forms: ['older/elder', 'oldest/eldest'] }, forms: ['older', 'elder', 'oldest', 'eldest'] })
  const cancel = word({ lemma: 'cancel', pos: 'v' })

  it('G1: 과거형 got 자리에 gotten 은 받지 않고, 과거분사 gotten 자리의 got 은 받는다 (짝 표도 한쪽으로만)', () => {
    expect(acceptAlts(get, 'got')).toEqual([])
    expect(acceptAlts(get, 'gotten')).toEqual(['got'])
    const m = variantPairs([get])
    expect(m.get('got')).toBeUndefined()
    expect(m.get('gotten')?.has('got')).toBe(true)
  })

  it('G2: 비교급 a/b 와 뜻이 갈리는 짝은 받지 않는다', () => {
    expect(acceptAlts(old, 'older')).toEqual([])
    expect(acceptAlts(bear, 'born')).toEqual([])
  })

  it('G3: 영국식 겹 l 은 확인한 동사만', () => {
    expect(acceptAlts(cancel, 'cancelled')).toEqual(['canceled'])
    expect(acceptAlts(cancel, 'canceling')).toEqual(['cancelling'])
    expect(variantPairs([cancel]).get('cancelled')?.has('canceled')).toBe(true)
    expect(acceptAlts(word({ lemma: 'control', pos: 'v' }), 'controlled')).toEqual([])
  })
})

describe('불규칙 복수 (12/27)', () => {
  const kinds = (o: Parameters<typeof word>[0]) => formKinds(word(o)).map(([f, k]) => `${f}:${k}`)
  it('children 이 있는 말에는 childs 를 만들지 않는다', () => {
    const k = kinds({ lemma: 'child', pos: 'n', irr: { kind: 'plural', forms: ['children'] } })
    expect(k).toContain('children:pl')
    expect(k.some((x) => x.startsWith('childs'))).toBe(false)
  })
})
