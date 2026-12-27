import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/db'
import { word } from '@/srs/testkit'
import { buildMeaningRound, buildRound } from './ConfuseScreen'
import { PAIR_ART_PER_ROUND } from '@/data/pairArt'
import type { CardRow } from '@/data/types'

/* C4-3 (12/9): 비슷한 뜻 구분 — 둘 다 자리 잡은 단어끼리, 해석이 있는 대표 뜻 예문, 뜻이 겹치는 말은 보기에서 빼기 */
const meaningCard = (wordId: string, stability: number): CardRow => ({ id: `${wordId}|meaning`, wordId, skill: 'meaning', unlocked: 1, due: 0, fsrs: { stability } as CardRow['fsrs'] })

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear()])
})

describe('buildMeaningRound', () => {
  it('자리 잡은 가까운 단어끼리 문제를 만든다 (뜻 토막이 겹치는 말은 빼고)', async () => {
    await db.words.bulkPut([
      word({ id: 'abandon#v', lemma: 'abandon', pos: 'v', ko: '버리다', status: 'learning', nn: ['quit#v', 'discard#v'], examples: [{ en: 'They had to [abandon] the car.', ko: '그들은 차를 버려야 했다.' }] }),
      word({ id: 'quit#v', lemma: 'quit', pos: 'v', ko: '그만두다', status: 'known', examples: [] }),
      word({ id: 'discard#v', lemma: 'discard', pos: 'v', ko: '버리다, 폐기하다', status: 'known', examples: [] }),
    ])
    await db.cards.put(meaningCard('abandon#v', 10))
    const qs = await buildMeaningRound()
    const q = qs.find((x) => x.word.id === 'abandon#v')!
    expect(q.options.map((o) => o.lemma).sort()).toEqual(['abandon', 'quit'])
    expect(q.ex.ko).toBe('그들은 차를 버려야 했다.')
  })

  it('아직 자리 잡지 않은 단어(안정도 7일 밑)는 안 낸다', async () => {
    await db.words.bulkPut([
      word({ id: 'abandon#v', lemma: 'abandon', pos: 'v', ko: '버리다', status: 'learning', nn: ['quit#v'], examples: [{ en: 'They had to [abandon] the car.', ko: '차를 버려야 했다.' }] }),
      word({ id: 'quit#v', lemma: 'quit', pos: 'v', ko: '그만두다', status: 'learning', examples: [] }),
    ])
    await db.cards.bulkPut([meaningCard('abandon#v', 10), meaningCard('quit#v', 3)])
    expect(await buildMeaningRound()).toEqual([])
  })
})

describe('buildMeaningRound — 12/10 V1 보기 규칙', () => {
  it('다른 품사 · 유의어 · 문장에 이미 있는 낱말은 보기로 안 쓰고, 변화형 문장은 안 낸다', async () => {
    await db.words.bulkPut([
      word({ id: 'costly#adj', lemma: 'costly', pos: 'adj', ko: '값비싼', status: 'learning', syn: ['expensive'], nn: ['expensive#adj', 'price#n', 'cheap#adj', 'luxury#adj'], examples: [{ en: 'A [costly] mistake, not a cheap one.', ko: '비싼 실수였다.' }] }),
      word({ id: 'expensive#adj', lemma: 'expensive', pos: 'adj', ko: '돈이 많이 드는', status: 'known', examples: [] }),
      word({ id: 'price#n', lemma: 'price', pos: 'n', ko: '가격', status: 'known', examples: [] }),
      word({ id: 'cheap#adj', lemma: 'cheap', pos: 'adj', ko: '싼', status: 'known', examples: [] }),
      word({ id: 'luxury#adj', lemma: 'luxury', pos: 'adj', ko: '고급의', status: 'known', examples: [] }),
      word({ id: 'walk#v', lemma: 'walk', pos: 'v', ko: '걷다', status: 'learning', nn: ['run#v'], examples: [{ en: 'She [walked] home.', ko: '그녀는 집에 걸어갔다.' }] }),
      word({ id: 'run#v', lemma: 'run', pos: 'v', ko: '달리다', status: 'known', examples: [] }),
    ])
    await db.cards.bulkPut([meaningCard('costly#adj', 10), meaningCard('walk#v', 10)])
    const qs = await buildMeaningRound()
    const q = qs.find((x) => x.word.id === 'costly#adj')!
    expect(q.options.map((o) => o.lemma).sort()).toEqual(['costly', 'luxury'])
    expect(qs.some((x) => x.word.id === 'walk#v')).toBe(false)
  })
})

describe('buildMeaningRound — 12/27 뜻이 비슷한 짝만', () => {
  it('해석을 봐도 둘 다 맞는 짝은 같이 내지 않는다 (equal 과 identical)', async () => {
    await db.words.bulkPut([
      word({ id: 'equal#adj', lemma: 'equal', pos: 'adj', ko: '같은, 동등한', status: 'learning', nn: ['identical#adj', 'similar#adj'], examples: [{ en: 'The two teams had [equal] scores.', ko: '두 팀은 점수가 같았다.' }] }),
      word({ id: 'identical#adj', lemma: 'identical', pos: 'adj', ko: '똑같은', status: 'known', examples: [] }),
      word({ id: 'similar#adj', lemma: 'similar', pos: 'adj', ko: '비슷한', status: 'known', examples: [] }),
    ])
    await db.cards.put(meaningCard('equal#adj', 10))
    const q = (await buildMeaningRound()).find((x) => x.word.id === 'equal#adj')!
    expect(q.options.map((o) => o.lemma).sort()).toEqual(['equal', 'similar'])
  })

  it('숫자와 대명사는 묻지 않고, 카드 없는 쉬운 단어는 뒤에 낸다', async () => {
    const pair = (a: string, b: string, pos: string, level: 'A1' | 'C1') => [
      word({ id: `${a}#${pos}`, lemma: a, pos, level, ko: `${a} 뜻`, status: 'known', nn: [`${b}#${pos}`], examples: [{ en: `I saw [${a}] there.`, ko: '해석' }] }),
      word({ id: `${b}#${pos}`, lemma: b, pos, level, ko: `${b} 뜻`, status: 'known', examples: [] }),
    ]
    await db.words.bulkPut([...pair('eleven', 'twelve', 'num', 'A1'), ...pair('him', 'he', 'pron', 'A1'), ...pair('monkey', 'banana', 'n', 'A1'), ...pair('hazard', 'threat', 'n', 'C1')])
    for (let k = 0; k < 8; k++) expect((await buildMeaningRound()).map((q) => q.word.lemma)).toEqual(['hazard', 'monkey'])
  })
})

describe('buildMeaningRound: 그림 있는 짝 (12/27)', () => {
  /** 서로 가까운 짝 40개: 당기지 않으면 glance 가 10문제 안에 들 확률이 넷에 하나쯤이다 */
  const plain = Array.from({ length: 40 }, (_, k) => [
    word({ id: `plain${k}#v`, lemma: `plain${k}`, pos: 'v', level: 'C1', ko: `뜻 ${k}`, status: 'known', nn: [`plaim${k}#v`], examples: [{ en: `They [plain${k}] here.`, ko: '해석' }] }),
    word({ id: `plaim${k}#v`, lemma: `plaim${k}`, pos: 'v', level: 'C1', ko: `딴 뜻 ${k}`, status: 'known', examples: [] }),
  ]).flat()
  const glance = (over = {}) => word({ id: 'glance#v', lemma: 'glance', pos: 'v', ko: '흘끗 보다', level: 'C1', status: 'known', nn: ['plain1#v', 'plain2#v', 'stare#v'], examples: [{ en: 'Did you [glance] at the clock?', ko: '시계를 흘끗 봤니?' }], ...over })
  const stare = (over = {}) => word({ id: 'stare#v', lemma: 'stare', pos: 'v', ko: '빤히 쳐다보다', level: 'B2', status: 'known', nn: ['glance#v'], examples: [{ en: 'Do not [stare] at people.', ko: '사람을 빤히 쳐다보지 마.' }], ...over })

  it('둘 다 자리 잡은 단어면 꼭 나오고, 보기에 짝이 같이 있다. 한 짝에서는 한 문제만', async () => {
    await db.words.bulkPut([...plain, glance(), stare()])
    const at = new Set<number>()
    for (let n = 0; n < 12; n++) {
      const qs = await buildMeaningRound()
      expect(qs).toHaveLength(10)
      const hit = qs.filter((q) => ['glance', 'stare'].includes(q.word.lemma))
      expect(hit).toHaveLength(1)
      expect(hit[0].options.map((o) => o.lemma)).toEqual(expect.arrayContaining(['glance', 'stare']))
      at.add(qs.indexOf(hit[0]))
    }
    expect(at.size).toBeGreaterThan(1) // 늘 같은 자리에 나오지 않는다
  })

  it('짝의 한쪽이 아직 자리 잡지 않았으면 당기지 않고, 그림 없이 지금처럼 낸다', async () => {
    await db.words.bulkPut([glance(), stare({ status: 'learning' }), ...plain.slice(0, 6)])
    await db.cards.put(meaningCard('stare#v', 2))
    const q = (await buildMeaningRound()).find((x) => x.word.id === 'glance#v')!
    expect(q.options.map((o) => o.lemma)).not.toContain('stare')
  })

  it('짝이 문장에 이미 나오면 그 짝으로는 안 낸다', async () => {
    await db.words.bulkPut([glance({ examples: [{ en: 'Do not stare, just [glance] at it.', ko: '빤히 보지 말고 흘끗 봐.' }] }), stare({ examples: [] }), ...plain.slice(0, 6)])
    const q = (await buildMeaningRound()).find((x) => x.word.id === 'glance#v')!
    expect(q.options.map((o) => o.lemma)).not.toContain('stare')
  })
})

describe('buildRound (헷갈리는 철자)', () => {
  it('그림 있는 짝의 단어는 다른 짝이 많아도 한 판에 들어온다 (12/26)', async () => {
    // 다른 짝 40개 사이에 affect, effect 한 짝. 당기지 않으면 10문제 안에 들 확률이 절반이 안 된다
    const rows = Array.from({ length: 40 }, (_, k) => [
      word({ id: `plain${k}#n`, lemma: `plain${k}`, status: 'known', conf: [`plaim${k}#n`], examples: [{ en: `We saw a [plain${k}] there.`, ko: '뜻' }] }),
      word({ id: `plaim${k}#n`, lemma: `plaim${k}`, status: 'new', examples: [] }),
    ]).flat()
    await db.words.bulkPut([
      ...rows,
      word({ id: 'affect#v', lemma: 'affect', pos: 'v', ko: '영향을 주다', status: 'known', conf: ['effect#n'], examples: [{ en: 'The weather can [affect] your mood.', ko: '날씨는 기분에 영향을 줄 수 있다.' }] }),
      word({ id: 'effect#n', lemma: 'effect', ko: '효과, 영향', status: 'known', conf: ['affect#v'], examples: [{ en: 'The medicine had no [effect] on him.', ko: '그 약은 그에게 효과가 없었다.' }] }),
    ])
    for (let n = 0; n < 5; n++) {
      const qs = await buildRound()
      expect(qs).toHaveLength(10)
      const hit = qs.filter((q) => q.word.lemma === 'affect' || q.word.lemma === 'effect')
      expect(hit.length).toBeGreaterThanOrEqual(1)
      expect(hit[0].options.map((o) => o.lemma).sort()).toEqual(['affect', 'effect'])
    }
  })

  it('그림 있는 짝이 내 단어에 없으면 아직 안 배운 단어에서 하나를 넣는다', async () => {
    // 내 단어(아는 단어)만으로도 10문제가 차지만, 그림 있는 짝 하나는 꼭 들어온다
    const rows = Array.from({ length: 15 }, (_, k) => [
      word({ id: `plain${k}#n`, lemma: `plain${k}`, status: 'known', conf: [`plaim${k}#n`], examples: [{ en: `We saw a [plain${k}] there.`, ko: '뜻' }] }),
      word({ id: `plaim${k}#n`, lemma: `plaim${k}`, status: 'new', examples: [] }),
    ]).flat()
    await db.words.bulkPut([
      ...rows,
      word({ id: 'affect#v', lemma: 'affect', pos: 'v', ko: '영향을 주다', status: 'new', conf: ['effect#n'], examples: [{ en: 'The weather can [affect] your mood.', ko: '날씨는 기분에 영향을 줄 수 있다.' }] }),
      word({ id: 'effect#n', lemma: 'effect', ko: '효과, 영향', status: 'new', conf: ['affect#v'], examples: [{ en: 'The medicine had no [effect] on him.', ko: '그 약은 그에게 효과가 없었다.' }] }),
    ])
    for (let n = 0; n < 5; n++) {
      const qs = await buildRound()
      expect(qs).toHaveLength(10)
      expect(qs.filter((q) => q.word.lemma === 'affect' || q.word.lemma === 'effect')).toHaveLength(1)
    }
  })

  it('문제로 만들 수 없는 단어는 당기지 않고 같은 짝의 다른 단어를 쓴다', async () => {
    const rows = Array.from({ length: 15 }, (_, k) => [
      word({ id: `plain${k}#n`, lemma: `plain${k}`, status: 'known', conf: [`plaim${k}#n`], examples: [{ en: `We saw a [plain${k}] there.`, ko: '뜻' }] }),
      word({ id: `plaim${k}#n`, lemma: `plaim${k}`, status: 'new', examples: [] }),
    ]).flat()
    await db.words.bulkPut([
      ...rows,
      // affect 는 예문이 변화형뿐이라 문제가 안 된다 (보기는 기본형)
      word({ id: 'affect#v', lemma: 'affect', pos: 'v', ko: '영향을 주다', status: 'known', conf: ['effect#n'], examples: [{ en: 'The news [affected] everyone.', ko: '그 소식은 모두에게 영향을 줬다.' }] }),
      word({ id: 'effect#n', lemma: 'effect', ko: '효과, 영향', status: 'new', conf: ['affect#v'], examples: [{ en: 'The medicine had no [effect] on him.', ko: '그 약은 그에게 효과가 없었다.' }] }),
    ])
    for (let n = 0; n < 5; n++) {
      const qs = await buildRound()
      expect(qs).toHaveLength(10)
      expect(qs.some((q) => q.word.lemma === 'affect')).toBe(false)
      const hit = qs.filter((q) => q.word.lemma === 'effect')
      expect(hit).toHaveLength(1)
      expect(hit[0].options.map((o) => o.lemma).sort()).toEqual(['affect', 'effect'])
    }
  })

  it('그림 있는 짝이 열을 넘으면 한 판에 서로 다른 두 짝을 넣는다 (12/26)', async () => {
    expect(PAIR_ART_PER_ROUND).toBe(2)
    const rows = Array.from({ length: 15 }, (_, k) => [
      word({ id: `plain${k}#n`, lemma: `plain${k}`, status: 'known', conf: [`plaim${k}#n`], examples: [{ en: `We saw a [plain${k}] there.`, ko: '뜻' }] }),
      word({ id: `plaim${k}#n`, lemma: `plaim${k}`, status: 'new', examples: [] }),
    ]).flat()
    await db.words.bulkPut([
      ...rows,
      word({ id: 'lose#v', lemma: 'lose', pos: 'v', ko: '잃다', status: 'new', conf: ['loose#adj'], examples: [{ en: 'Try not to [lose] your ticket.', ko: '표를 잃어버리지 않도록 해.' }] }),
      word({ id: 'loose#adj', lemma: 'loose', pos: 'adj', ko: '헐거운, 느슨한', status: 'new', conf: ['lose#v'], examples: [{ en: 'One button is [loose].', ko: '단추 하나가 헐겁다.' }] }),
      word({ id: 'desert#n', lemma: 'desert', ko: '사막', status: 'new', conf: ['dessert#n'], examples: [{ en: 'They crossed the [desert] at night.', ko: '그들은 밤에 사막을 건넜다.' }] }),
      word({ id: 'dessert#n', lemma: 'dessert', ko: '디저트, 후식', status: 'new', conf: ['desert#n'], examples: [{ en: 'We had cake for [dessert].', ko: '우리는 후식으로 케이크를 먹었다.' }] }),
      word({ id: 'raise#v', lemma: 'raise', pos: 'v', ko: '올리다', status: 'new', conf: ['rise#n'], examples: [{ en: 'Please [raise] your hand.', ko: '손을 들어 주세요.' }] }),
      word({ id: 'rise#n', lemma: 'rise', ko: '증가, 상승', status: 'new', conf: ['raise#v'], examples: [{ en: 'There was a [rise] in prices.', ko: '물가가 올랐다.' }] }),
    ])
    const pairOf = (l: string) => (l === 'lose' || l === 'loose' ? 0 : l === 'desert' || l === 'dessert' ? 1 : 2)
    for (let n = 0; n < 5; n++) {
      const qs = await buildRound()
      expect(qs).toHaveLength(10)
      // 그림 있는 짝 셋 가운데 둘만 당기고, 한 짝에서는 한 문제만 낸다 (내 단어 열다섯으로 나머지가 찬다)
      const hit = qs.filter((q) => ['lose', 'loose', 'desert', 'dessert', 'raise', 'rise'].includes(q.word.lemma))
      expect(hit).toHaveLength(2)
      expect(new Set(hit.map((q) => pairOf(q.word.lemma))).size).toBe(2)
      for (const q of hit) expect(q.options).toHaveLength(2)
    }
  })

  it('문법 낱말끼리 품사까지 같은 짝만 고르기 전에 해석을 보여 준다 (12/27: whenever 와 wherever 는 둘 다 맞을 수 있었다)', async () => {
    await db.words.bulkPut([
      word({ id: 'wherever#conj', lemma: 'wherever', pos: 'conj', ko: '어디든지', status: 'learning', conf: ['whenever#conj', 'whoever#pron'], examples: [{ en: 'You can study [wherever] you have a quiet space.', ko: '조용한 공간이 있으면 어디서든 공부할 수 있다.' }] }),
      word({ id: 'whenever#conj', lemma: 'whenever', pos: 'conj', ko: '~할 때마다', status: 'new', conf: ['wherever#conj'], examples: [] }),
      word({ id: 'whoever#pron', lemma: 'whoever', pos: 'pron', ko: '누구든지', status: 'new', conf: [], examples: [] }),
      // 품사가 다른 짝, 품사가 같아도 문법 낱말이 아닌 짝은 그대로 영어 문장만
      word({ id: 'lose#v', lemma: 'lose', pos: 'v', ko: '잃다', status: 'learning', conf: ['loose#adj'], examples: [{ en: 'Try not to [lose] your ticket.', ko: '표를 잃어버리지 않도록 해.' }] }),
      word({ id: 'loose#adj', lemma: 'loose', pos: 'adj', ko: '헐거운', status: 'new', conf: [], examples: [] }),
      word({ id: 'desert#n', lemma: 'desert', pos: 'n', ko: '사막', status: 'learning', conf: ['dessert#n'], examples: [{ en: 'They crossed the [desert] at night.', ko: '그들은 밤에 사막을 건넜다.' }] }),
      word({ id: 'dessert#n', lemma: 'dessert', pos: 'n', ko: '디저트', status: 'new', conf: [], examples: [] }),
    ])
    const qs = await buildRound()
    const hint = (l: string) => !!qs.find((q) => q.word.lemma === l)!.hint
    expect([hint('wherever'), hint('lose'), hint('desert')]).toEqual([true, false, false])
  })

  it('문장에 다른 보기도 어울린다고 적어 둔 단어도 해석을 먼저 보여 준다 (12/27: minister 와 ministry)', async () => {
    await db.words.bulkPut([
      word({ id: 'minister#n', lemma: 'minister', pos: 'n', ko: '장관', status: 'learning', conf: ['ministry#n'], examples: [{ en: 'The health [minister] announced new rules for hospitals.', ko: '보건부 장관이 병원에 관한 새 규정을 발표했다.' }] }),
      word({ id: 'ministry#n', lemma: 'ministry', pos: 'n', ko: '부처', status: 'new', conf: ['minister#n'], examples: [] }),
    ])
    const qs = await buildRound()
    expect(qs.find((q) => q.word.lemma === 'minister')!.hint).toBe(true)
  })
})
