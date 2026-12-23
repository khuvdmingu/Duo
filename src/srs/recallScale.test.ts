import { DefaultScheduler } from 'ts-fsrs'
import { describe, expect, it } from 'vitest'
import { dayTicks, daysFor, recallExamples, recallTicks, reviewDay, scaleEnd, type Curve } from './recallScale'
import { RETENTION, recallAt, recallCurve, schedulerFor, type Scheduler } from './scheduler'

/* 「떠올릴 확률」 눈금 (12/23): 읽는 법(바로 · 거꾸로)과 눈금 자리, 그리고 눈금의 「복습 날」이 스케줄러가 실제로 잡는 간격과 맞는지 */
const DAY = 86_400_000
/** 손으로 풀리는 곡선: S 일 지나면 90% */
const simple =
  (S: number): Curve =>
  (t) =>
    1 / (1 + t / (9 * S))
/** 앱과 같은 설정에서 간격 흔들기(fuzz)만 끈 스케줄러: 잡는 간격을 그대로 견주려고 */
const plain = () =>
  DefaultScheduler({ desiredRetention: RETENTION.meaning, enableFuzz: false, enableShortTerm: true, learningSteps: ['1m', '10m'], relearningSteps: ['10m'], maximumInterval: 365 }) as unknown as Promise<Scheduler>

describe('daysFor — 거꾸로 읽기', () => {
  it('확률이 그 값까지 내려오는 날. 바로 읽은 값과 서로 맞는다', () => {
    const c = simple(10)
    expect(daysFor(c, 0.9)).toBeCloseTo(10, 6)
    expect(c(daysFor(c, 0.8)!)).toBeCloseTo(0.8, 9)
  })
  it('복습 직후에도 그보다 낮으면 0, 끝까지 그보다 높으면 null', () => {
    expect(daysFor(simple(10), 1)).toBe(0)
    expect(daysFor(simple(10), 0.5, 30)).toBeNull()
  })
})

describe('scaleEnd · dayTicks — 날 쪽 눈금', () => {
  it('필요한 날을 덮는 둥근 날 수', () => {
    expect(scaleEnd(0.5)).toBe(3)
    expect(scaleEnd(37.6)).toBe(40)
    expect(scaleEnd(161)).toBe(180)
    expect(scaleEnd(365)).toBe(365)
    expect(scaleEnd(400)).toBe(420)
  })
  it('0일부터 고른 간격, 끝 값에 붙는 것은 뺀다', () => {
    expect(dayTicks(40)).toEqual([0, 10, 20, 30, 40])
    expect(dayTicks(10)).toEqual([0, 2, 4, 6, 8, 10])
    expect(dayTicks(7)).toEqual([0, 2, 4, 7])
    expect(dayTicks(365)).toEqual([0, 90, 180, 270, 365])
  })
  it('글 자리 간격이 넓으면(큰 글자, 세 자리 수) 칸을 줄인다', () => {
    expect(dayTicks(180, 0.105)).toEqual([0, 30, 60, 90, 120, 150, 180])
    expect(dayTicks(180, 0.21)).toEqual([0, 60, 120, 180])
    expect(dayTicks(365, 0.21)).toEqual([0, 120, 240, 365])
  })
  it('눈금 글은 일곱 개를 넘지 않는다', () => {
    for (const hi of [3, 5, 7, 10, 14, 20, 30, 40, 50, 60, 90, 120, 150, 180, 240, 300, 365, 420, 720]) expect(dayTicks(hi, 0.105).length).toBeLessThanOrEqual(7)
  })
})

describe('recallTicks — 확률 쪽 눈금', () => {
  const c = simple(10)
  it('왼쪽에서 오른쪽으로 확률이 내려가고, 서로 gap 보다 붙지 않는다', () => {
    for (const gap of [0.105, 0.16, 0.2]) {
      const t = recallTicks(c, 60, gap, [0.9, 0.8])
      for (let i = 1; i < t.length; i++) {
        expect(t[i].x - t[i - 1].x).toBeGreaterThanOrEqual(gap - 1e-9)
        expect(t[i].pct).toBeLessThan(t[i - 1].pct)
      }
    }
  })
  it('자리는 그 확률까지 내려오는 날이다', () => {
    const t = recallTicks(c, 60, 0.105, [0.9])
    expect(t.find((x) => x.pct === 0.9)!.x).toBeCloseTo(10 / 60, 6)
    expect(t[0]).toEqual({ pct: 1, x: 0 })
    expect(t[t.length - 1].x).toBe(1)
    expect(t[t.length - 1].pct).toBeCloseTo(c(60), 9)
  })
  it('목표 확률(must)이 먼저다: 왼쪽 끝 글이 붙으면 끝 글을 뺀다', () => {
    // 90% 가 눈금의 1/9 자리 (10일 / 90일)
    const wide = recallTicks(c, 90, 0.105, [0.9])
    const tight = recallTicks(c, 90, 0.16, [0.9])
    expect(wide.map((x) => x.pct).slice(0, 2)).toEqual([1, 0.9])
    expect(tight[0].pct).toBe(0.9)
  })
  it('끝 값이 목표 확률과 거의 같으면 끝 글을 뺀다 (80 옆에 79% 를 또 적지 않는다)', () => {
    // 80% 가 80일째(눈금의 89% 자리), 눈금 끝 90일의 확률은 78.0%: 자리는 떨어져 있어도 값이 거의 같다
    const c2 = simple(35.5)
    expect(c2(90)).toBeGreaterThan(0.78)
    const t = recallTicks(c2, 90, 0.105, [0.9, 0.8])
    expect(t[t.length - 1].pct).toBe(0.8)
    expect(t[t.length - 1].x).toBeLessThan(0.9)
  })
  it('눈금 밖의 목표 확률은 놓지 않는다', () => {
    expect(recallTicks(c, 5, 0.105, [0.9, 0.8]).some((x) => x.pct === 0.9 || x.pct === 0.8)).toBe(false)
  })
})

describe('실제 스케줄러 — 보기 카드', () => {
  it('맞힐수록 같은 확률까지 걸리는 날이 길어지고, 한 번 잊으면 짧아진다', async () => {
    const s = await plain()
    const ex = Object.fromEntries(recallExamples(s).map((e) => [e.key, recallCurve(s, e.card)]))
    const d90 = (k: string) => daysFor(ex[k], 0.9)!
    // scheduler.ts 머리말의 값: 첫 「알았음」 뒤 뜻 카드 4.8일, 목표 0.8 이면 37.6일
    expect(d90('once')).toBeCloseTo(4.78, 1)
    expect(daysFor(ex.once, 0.8)).toBeCloseTo(37.6, 0)
    expect(d90('twice')).toBeGreaterThan(d90('once') * 3)
    expect(d90('thrice')).toBeGreaterThan(d90('twice') * 3)
    expect(d90('lapse')).toBeLessThan(d90('twice') / 3)
    expect(d90('lapse')).toBeLessThan(1)
    expect(reviewDay(ex.lapse, 0.9)).toBe(1)
    expect(reviewDay(ex.thrice, 0.8)).toBe(365)
  })
  it('눈금의 복습 날이 스케줄러가 잡는 뜻 카드 간격과 같다 (간격 흔들기 없이). 잊었다가 맞힌 카드는 90% 가 반나절인데 간격은 하루다', async () => {
    const s = await plain()
    for (const e of recallExamples(s)) {
      if (e.card.state !== 2) continue
      const ivl = (e.card.dueAt.getTime() - e.card.lastReviewAt!.getTime()) / DAY
      expect(reviewDay(recallCurve(s, e.card), 0.9)).toBeCloseTo(ivl, 2)
    }
  })
  it('곡선은 복습 직후 100% 에서 줄곧 내려가고, recallAt 과 같은 값을 낸다', async () => {
    const s = await schedulerFor('meaning')
    for (const e of recallExamples(s)) {
      const c = recallCurve(s, e.card)
      expect(c(0)).toBeCloseTo(1, 3)
      let prev = 1.0001
      for (const t of [0, 0.5, 1, 2, 5, 10, 30, 90, 365]) {
        expect(c(t)).toBeLessThan(prev)
        prev = c(t)
      }
      expect(recallAt(s, e.card, e.card.lastReviewAt!.getTime() + 7 * DAY)).toBeCloseTo(c(7), 9)
    }
  })
})
