import { describe, expect, it } from 'vitest'
import { backlogOrder, burySiblings, confusable, failedCheckAt, newWordBudget, pickFrom, reviewCap, spreadTopics } from './session'
import { settings, word } from './testkit'
import type { CardRow } from '@/data/types'

const card = (wordId: string, skill: CardRow['skill'], state = 2): CardRow =>
  ({ id: `${wordId}|${skill}`, wordId, skill, unlocked: 1, due: 0, fsrs: { state } as CardRow['fsrs'] }) as CardRow

describe('burySiblings — D3: 같은 표제어의 다른 품사 줄도 형제', () => {
  it('같은 단어 카드는 하루 하나 (예전 그대로)', () => {
    expect(burySiblings([card('act#v', 'meaning'), card('act#v', 'spelling')], new Set()).map((c) => c.id)).toEqual(['act#v|meaning'])
  })
  it('account#n 과 account#v 는 같은 날 하나만', () => {
    const out = burySiblings([card('account#n', 'meaning'), card('account#v', 'meaning'), card('bank#n', 'meaning')], new Set())
    expect(out.map((c) => c.wordId)).toEqual(['account#n', 'bank#n'])
  })
  it('오늘 account#n 을 봤으면 account#v 도 내일로, 배우는 중(1분·10분) 카드는 예외', () => {
    const seen = new Set(['account#n'])
    expect(burySiblings([card('account#v', 'meaning')], seen)).toEqual([])
    expect(burySiblings([card('account#v', 'meaning', 1)], seen)).toHaveLength(1)
  })
})

describe('pickFrom — C4-2: 떼어 놓는 범위', () => {
  const ctx = (recent: ReturnType<typeof word>[] = [], round = 20) => ({ todayLex: new Set<string>(), recent, round })
  it('한 바퀴에 같은 의미 묶음은 2개까지 (다음 바퀴엔 또 2개)', () => {
    const lemmas = ['court', 'judge', 'trial', 'lawyer', 'verdict', 'jury']
    const pool = lemmas.map((lemma) => word({ lemma, sem: 7 }))
    expect(pickFrom(pool, 6, ctx())).toHaveLength(2)
    expect(pickFrom(pool, 6, ctx([], 2)).map((w) => w.lemma)).toEqual(lemmas)
  })
  it('어제 배운 단어의 가까운 단어(nn)·헷갈리는 철자(conf)는 미룬다 — 양쪽 어느 쪽에 적혀 있어도', () => {
    const adapt = word({ id: 'adapt#v', lemma: 'adapt', conf: ['adopt#v'], introducedAt: Date.now() - 86_400_000 })
    const adopt = word({ id: 'adopt#v', lemma: 'adopt' })
    const adjust = word({ id: 'adjust#v', lemma: 'adjust', nn: ['adapt#v'] })
    const harbor = word({ id: 'harbor#n', lemma: 'harbor' })
    expect(pickFrom([adopt, adjust, harbor], 3, ctx([adapt])).map((w) => w.lemma)).toEqual(['harbor'])
    expect(pickFrom([adopt, adjust, harbor], 3, ctx()).map((w) => w.lemma)).toEqual(['adopt', 'adjust', 'harbor'])
  })
  it('같은 어원 철자 짝(political/politics)은 같이 배워도 된다 (12/10 결정 ⑨)', () => {
    const politics = word({ id: 'politics#n', lemma: 'politics', conf: ['political#adj'], family: ['political'] })
    const political = word({ id: 'political#adj', lemma: 'political', pos: 'adj' })
    expect(pickFrom([political], 1, ctx([politics])).map((w) => w.lemma)).toEqual(['political'])
    expect(pickFrom([politics, political], 2, ctx()).map((w) => w.lemma)).toEqual(['politics', 'political'])
  })
  it('같은 판에서도 서로 가까운 단어는 하나만', () => {
    const a = word({ id: 'joy#n', lemma: 'joy', nn: ['delight#n'] })
    const b = word({ id: 'delight#n', lemma: 'delight' })
    expect(pickFrom([a, b], 2, ctx()).map((w) => w.lemma)).toEqual(['joy'])
  })
  it('직접 넣은 단어는 이 규칙을 안 따른다', () => {
    const recent = word({ id: 'adapt#v', lemma: 'adapt', conf: ['adopt#v'] })
    const mine = word({ id: 'adopt#v', lemma: 'adopt', source: 'user' })
    expect(pickFrom([mine], 1, ctx([recent]))).toHaveLength(1)
  })
})

describe('confusable — D5: 같은 어원(family)이면 떼지 않는다', () => {
  it('철자가 비슷하면 헷갈리는 짝', () => {
    expect(confusable(word({ lemma: 'adapt' }), word({ lemma: 'adopt' }))).toBe(true)
  })
  it('family 로 이어진 단어는 같이 배워도 된다', () => {
    expect(confusable(word({ lemma: 'adapt', family: ['adaptation', 'adept'] }), word({ lemma: 'adept' }))).toBe(false)
  })
})

describe('newWordBudget — C1: 시간으로 재기', () => {
  const pace = { reviewSec: 10, newWordSec: 25, availMin: 45, doneToday: 0 }
  it('복습이 적으면 하루 목표 그대로 (늘리지는 않는다)', () => {
    expect(newWordBudget(50, 60, 0, pace)).toBe(50)
  })
  it('이미 다 했으면 0', () => {
    expect(newWordBudget(50, 0, 60, { ...pace, doneToday: 60 })).toBe(0)
  })
  it('하루 목표가 NaN 이면 0 (Duet L1: 목표 날짜를 비웠을 때)', () => {
    expect(newWordBudget(NaN, 60, 0, pace)).toBe(0)
  })
  it('복습 시간을 빼고 남은 시간만큼: 45분 − 200장×10초 = 700초 → 새 단어 28개', () => {
    expect(newWordBudget(50, 200, 0, pace)).toBe(28)
  })
  it('오늘 이미 한 새 단어·복습도 센다', () => {
    // 오늘 새 단어 20개(떠올리기 답 20) + 복습 80장 했고 남은 복습 120장 → 복습 200장 몫 → 오늘 몫 28개 중 20개 했으니 8개
    expect(newWordBudget(50, 120, 20, { ...pace, doneToday: 100 })).toBe(8)
  })
  it('복습만으로 하루 시간을 넘으면 쉰다 (상한 300장까지만 셈)', () => {
    expect(newWordBudget(50, 280, 0, pace)).toBe(0)
    // 900장 밀려도 오늘 볼 300장(50분)만 시간에 넣는다: 120분이면 70분 남아 168개 몫 (하루 목표 200개일 때)
    expect(newWordBudget(200, 900, 0, { ...pace, availMin: 120 })).toBe(Math.floor((7200 - 3000) / 25))
  })
})

describe('backlogOrder — 밀린 날은 기억률이 높은 카드부터', () => {
  it('기억률 내림차순, 같으면 복습일 순서', () => {
    const cs = [card('a#n', 'meaning'), card('b#n', 'meaning'), card('c#n', 'meaning')].map((c, i) => ({ ...c, due: 10 - i }))
    const r: Record<string, number> = { 'a#n|meaning': 0.5, 'b#n|meaning': 0.9, 'c#n|meaning': 0.5 }
    expect(backlogOrder(cs, (c) => r[c.id]).map((c) => c.wordId)).toEqual(['b#n', 'c#n', 'a#n'])
  })
})

describe('reviewCap', () => {
  it('보통(복습 75%)이면 새 단어 1개에 복습 3장까지', () => {
    expect(reviewCap(20, settings({ reviewMode: 'normal' }))).toBe(60)
  })
  it('새 단어가 없거나 복습 위주면 제한 없음', () => {
    expect(reviewCap(0, settings())).toBeNull()
    expect(reviewCap(20, settings({ reviewMode: 'reviewOnly' }))).toBeNull()
    expect(reviewCap(20, settings({ reviewMode: 'reviewFirst' }))).toBeNull()
  })
  it('직접 정한 비율은 0.3~0.9 로 묶는다', () => {
    expect(reviewCap(10, settings({ reviewMode: 'custom', reviewRatio: 0.5 }))).toBe(10)
    expect(reviewCap(10, settings({ reviewMode: 'custom', reviewRatio: 0.99 }))).toBe(90)
  })
})

describe('spreadTopics', () => {
  it('같은 의미 묶음·같은 주제가 바로 붙지 않는다 (섞을 수 있을 때)', () => {
    const ws = [
      ...Array.from({ length: 4 }, (_, i) => word({ lemma: `law${i}`, sem: 1, tags: ['law'] })),
      ...Array.from({ length: 4 }, (_, i) => word({ lemma: `food${i}`, sem: 2, tags: ['food'], pos: 'v' })),
    ]
    const out = spreadTopics(ws)
    expect(out).toHaveLength(8)
    expect(new Set(out.map((w) => w.id)).size).toBe(8)
    for (let i = 1; i < out.length; i++) expect(out[i].sem).not.toBe(out[i - 1].sem)
  })
  it('하나뿐이거나 비었으면 그대로', () => {
    expect(spreadTopics([])).toEqual([])
    const one = [word()]
    expect(spreadTopics(one)).toEqual(one)
  })
})

describe('reviewCapFor — 밀린 날 비율 상한 (12/10 R2)', () => {
  it('평소엔 새 단어 3배, 새 단어가 시간 때문에 줄어든 날은 오늘 복습 ÷ 남은 시간대까지', async () => {
    const { reviewCapFor } = await import('./session')
    const s = settings()
    expect(reviewCapFor(3, s)).toBe(9)
    expect(reviewCapFor(3, s, 250, 3)).toBe(84)
    expect(reviewCapFor(30, s, 60, 3)).toBe(90) // 비율 쪽이 더 크면 그대로
    expect(reviewCapFor(0, s, 250, 3)).toBeNull() // 새 단어가 없으면 제한 없음
  })
})

describe('failedCheckAt — 확인 실패는 오늘 새 단어로 세지 않는다 (Duet L3)', () => {
  const at = 1_700_000_000_000
  it('확인·재확인에서 틀린 순간에 introducedAt 이 적힌 단어', () => {
    expect(failedCheckAt({ introducedAt: at, decision: { kind: 'known', at: 1, check: { at, ok: false } } as never })).toBe(true)
    expect(failedCheckAt({ introducedAt: at, decision: { kind: 'known', at: 1, check: { at: 5, ok: true }, recheck: { at, ok: false } } as never })).toBe(true)
  })
  it('「외울게요」로 소개한 단어, 확인을 맞힌 단어는 그대로 센다', () => {
    expect(failedCheckAt({ introducedAt: at, decision: { kind: 'learn', at } as never })).toBe(false)
    expect(failedCheckAt({ introducedAt: at, decision: { kind: 'known', at: 1, check: { at, ok: true } } as never })).toBe(false)
    expect(failedCheckAt({ introducedAt: at })).toBe(false)
  })
})
