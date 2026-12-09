import { describe, expect, it } from 'vitest'
import { simulate, type ForecastInput } from './forecast'
import { schedulerFor } from './scheduler'

/* 1월 목표 예보 (12/9): 앱 안 모의 실험 — 숫자가 scripts/sim-load.mjs 와 같은 방향으로 나오는지 */
const goal = (n: number) => new Set(Array.from({ length: n }, (_, i) => `g${i}#n`))
const base = (over: Partial<ForecastInput> = {}): ForecastInput => ({
  now: new Date('2026-12-09T09:00:00+09:00').getTime(),
  goalDate: '2027-01-31',
  goalIds: goal(2741),
  knownIds: new Set(),
  lockedIds: new Set(),
  cards: [],
  newPool: 2741,
  dailyNew: 50,
  pace: { reviewSec: 10, newWordSec: 25, availMin: 60 },
  limitTime: false,
  ...over,
})

describe('simulate', async () => {
  const sched = { meaning: await schedulerFor('meaning'), skill: await schedulerFor('spelling') }

  it('하루 50개를 시간 제한 없이 다 하면 1/31 에 목표 단어 대부분을 안다 (모의 실험 86% 와 같은 쪽)', async () => {
    const r = await simulate(base(), sched, 0)
    expect(r.days).toBe(53)
    expect(r.newWords).toBe(50 * 53)
    expect(r.pct).toBeGreaterThan(0.75)
    expect(r.avgMinutes).toBeGreaterThan(45) // 하루 50개면 시간이 꽤 든다
  }, 60_000)

  it('하루 60분 안에서만 하면 새 단어가 줄고 1/31 숫자도 낮다', async () => {
    const full = await simulate(base(), sched, 0)
    const limited = await simulate(base({ limitTime: true }), sched, 0)
    expect(limited.newWords).toBeLessThan(full.newWords)
    expect(limited.pct).toBeLessThan(full.pct)
    // 실제로 쓴 초로 자르므로 가장 많은 날도 하루 시간 + 답 두 개를 안 넘는다 (12/10 M0)
    expect(limited.peakMinutes).toBeLessThanOrEqual(60 + (2 * 10) / 60)
  }, 60_000)

  it('같은 입력이면 두 번 굴려도 같은 답이 나온다 (간격 흔들기 씨앗까지 고정, 12/10 M0)', async () => {
    const a = await simulate(base({ limitTime: true }), sched, 0)
    const b = await simulate(base({ limitTime: true }), sched, 0)
    expect(b).toEqual(a)
  }, 60_000)

  it('원래 아는 목표 단어는 그대로 센다', async () => {
    const known = new Set(Array.from({ length: 1000 }, (_, i) => `g${i}#n`))
    const r = await simulate(base({ knownIds: known, newPool: 1741, dailyNew: 0 }), sched, 0)
    expect(r.known).toBe(1000)
    expect(r.pct).toBeCloseTo(1000 / 2741, 5)
  })
})
