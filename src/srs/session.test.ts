import { describe, expect, it } from 'vitest'
import { burySiblings, confusable, newWordBudget, reviewCap, spreadTopics } from './session'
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

describe('confusable — D5: 같은 어원(family)이면 떼지 않는다', () => {
  it('철자가 비슷하면 헷갈리는 짝', () => {
    expect(confusable(word({ lemma: 'adapt' }), word({ lemma: 'adopt' }))).toBe(true)
  })
  it('family 로 이어진 단어는 같이 배워도 된다', () => {
    expect(confusable(word({ lemma: 'adapt', family: ['adaptation', 'adept'] }), word({ lemma: 'adept' }))).toBe(false)
  })
})

describe('newWordBudget — B2: 하루 50개 설정에서도 과부하 막기가 걸린다', () => {
  it('밀린 복습이 적으면 남은 새 단어 그대로', () => {
    expect(newWordBudget(50, 100, 0)).toBe(50)
    expect(newWordBudget(50, 100, 20)).toBe(30)
    expect(newWordBudget(50, 200, 0)).toBe(50)
  })
  it('새 단어의 4배를 넘으면 절반으로', () => {
    expect(newWordBudget(50, 201, 0)).toBe(25)
    expect(newWordBudget(50, 250, 40)).toBe(10)
  })
  it('6배를 넘으면 쉰다 — 하루 상한(300장)으로 자르기 전 장수를 넘겨야 걸린다', () => {
    expect(newWordBudget(50, 301, 0)).toBe(0)
    expect(newWordBudget(50, 900, 0)).toBe(0)
  })
  it('이미 다 했으면 0', () => {
    expect(newWordBudget(50, 0, 60)).toBe(0)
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
