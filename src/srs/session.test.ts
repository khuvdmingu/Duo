import { describe, expect, it } from 'vitest'
import { newWordBudget, reviewCap, spreadTopics } from './session'
import { settings, word } from './testkit'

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
