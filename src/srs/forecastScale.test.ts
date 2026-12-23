import { describe, expect, it } from 'vitest'
import { minuteScale, simulate, type ForecastInput } from './forecast'
import { goalMinutes, minTicks, minutesFor, monotone, pctTicks, scaleAt, scaleGrid, xOf, type ScalePoint } from './forecastScale'
import { schedulerFor } from './scheduler'

/* 「하루 시간을 바꾸면」 눈금 (12/23): 읽는 법(바로 · 거꾸로)과 눈금 자리, 그리고 실제로 굴린 값이 화면 글의 두 값과 맞는지 */
const p = (min: number, pct: number, fixed?: boolean) => ({ min, pct, newWords: min * 20, backlog: 0, fixed })
const S: ScalePoint[] = monotone([p(0, 0.36), p(15, 0.47), p(30, 0.57), p(45, 0.66), p(60, 0.72), p(70, 0.724)])

describe('scaleGrid — 더 굴려 볼 하루 분', () => {
  it('0분부터 고른 간격, 끝 값에 붙는 것은 뺀다', () => {
    expect(scaleGrid(85)).toEqual([0, 15, 30, 45, 60, 75])
    expect(scaleGrid(70)).toEqual([0, 15, 30, 45, 60])
    expect(scaleGrid(30)).toEqual([0, 5, 10, 15, 20, 25])
    expect(scaleGrid(5)).toEqual([0])
  })
  it('하루 세 시간이어도 일곱 번을 넘지 않는다', () => {
    expect(scaleGrid(180).length).toBeLessThanOrEqual(7)
    expect(scaleGrid(300).length).toBeLessThanOrEqual(7)
  })
})

describe('monotone — 줄지 않게 펴기', () => {
  it('잔 흔들림으로 내려간 점은 앞 점 높이로 올린다', () => {
    const m = monotone([p(0, 0.3), p(10, 0.42), p(20, 0.41), p(30, 0.5)])
    expect(m.map((x) => x.pct)).toEqual([0.3, 0.42, 0.42, 0.5])
  })
  it('화면 글에 쓴 값(fixed)은 그대로 두고, 그 왼쪽 점이 더 높으면 눌러 내린다', () => {
    const m = monotone([p(0, 0.3), p(20, 0.46), p(28, 0.45, true), p(40, 0.6), p(55, 0.59, true)])
    expect(m.map((x) => x.pct)).toEqual([0.3, 0.45, 0.45, 0.59, 0.59])
  })
  it('넣은 차례와 상관없이 분 차례로 놓는다', () => {
    expect(monotone([p(60, 0.7, true), p(28, 0.5, true), p(0, 0.3)]).map((x) => x.min)).toEqual([0, 28, 60])
  })
})

describe('scaleAt · minutesFor — 바로 읽기와 거꾸로 읽기', () => {
  it('점 사이는 곧은 선으로 잇는다', () => {
    expect(scaleAt(S, 15).pct).toBeCloseTo(0.47, 9)
    expect(scaleAt(S, 22.5).pct).toBeCloseTo(0.52, 9)
    expect(scaleAt(S, 22.5).newWords).toBe(450)
  })
  it('눈금 밖은 끝 값', () => {
    expect(scaleAt(S, -5).pct).toBe(0.36)
    expect(scaleAt(S, 200).pct).toBe(0.724)
  })
  it('거꾸로: 그 달성률에 처음 닿는 분. 바로 읽은 값과 서로 맞는다', () => {
    const m = minutesFor(S, 0.6)!
    expect(m).toBeCloseTo(35, 9)
    expect(scaleAt(S, m).pct).toBeCloseTo(0.6, 9)
  })
  it('공부를 안 해도 넘는 값은 0분, 끝까지 못 닿는 값은 null', () => {
    expect(minutesFor(S, 0.3)).toBe(0)
    expect(minutesFor(S, 0.8)).toBeNull()
    expect(goalMinutes(S, 0.8)).toBeNull()
  })
  it('「하루 N분부터」는 분 단위로 올린다 (그 분에서는 목표를 넘는다)', () => {
    const n = goalMinutes(S, 0.7)!
    expect(n).toBe(55)
    expect(scaleAt(S, n).pct).toBeGreaterThanOrEqual(0.7)
    expect(scaleAt(S, n - 1).pct).toBeLessThan(0.7)
    expect(goalMinutes(S, 0.5)).toBe(20) // 19.5분 → 20분
  })
})

describe('눈금 자리', () => {
  it('시간 쪽: 여섯 칸 안의 둥근 분과 끝 값', () => {
    expect(minTicks(70)).toEqual([0, 15, 30, 45, 70])
    expect(minTicks(85)).toEqual([0, 15, 30, 45, 60, 85])
    expect(minTicks(30)).toEqual([0, 5, 10, 15, 20, 25, 30])
    expect(minTicks(180)).toEqual([0, 30, 60, 90, 120, 150, 180])
  })
  it('달성률 쪽: 양 끝 값은 늘 있고, 사이에는 둥근 값이 닿는 자리에 놓인다 (자리가 고르지 않다)', () => {
    const t = pctTicks(S)
    expect(t[0]).toEqual({ pct: 0.36, x: 0 })
    expect(t.at(-1)).toEqual({ pct: 0.724, x: 1 })
    const mid = t.slice(1, -1)
    // 40% 는 왼쪽 끝 값(36%)에 붙어서 빠진다
    expect(mid.map((x) => Math.round(x.pct * 100))).toEqual([50, 60, 70])
    // 50% 는 19.5분, 60% 는 35분, 70% 는 55분 자리: 같은 10% 인데 칸이 점점 넓어진다
    expect(mid[0].x).toBeCloseTo(19.5 / 70, 9)
    expect(mid[1].x).toBeCloseTo(35 / 70, 9)
    expect(mid[2].x).toBeCloseTo(55 / 70, 9)
    // 서로 붙지 않는다
    for (let i = 1; i < t.length; i++) expect(t[i].x - t[i - 1].x).toBeGreaterThanOrEqual(0.16)
  })
  it('필요한 것보다 더 하는 중이면 가장 높은 값은 처음 닿는 자리에 쓴다', () => {
    const wide = monotone([p(0, 0.6), p(15, 0.8), p(30, 0.9, true), p(60, 0.9, true)])
    expect(pctTicks(wide).at(-1)).toEqual({ pct: 0.9, x: 0.5 })
    expect(xOf(wide, 45)).toBe(0.75)
  })
  it('더 오를 것이 없으면 끝 값 하나만', () => {
    expect(pctTicks(monotone([p(0, 0.9), p(5, 0.9, true)]))).toEqual([{ pct: 0.9, x: 0 }])
  })
})

describe('minuteScale — 실제로 굴린 눈금', async () => {
  const sched = { meaning: await schedulerFor('meaning'), skill: await schedulerFor('spelling') }
  const known = new Set(Array.from({ length: 1000 }, (_, i) => `g${i}#n`))
  const input: Omit<ForecastInput, 'limitTime'> = {
    now: new Date('2026-12-23T09:00:00+09:00').getTime(),
    goalDate: '2027-01-31',
    goalIds: new Set(Array.from({ length: 2741 }, (_, i) => `g${i}#n`)),
    knownIds: known,
    lockedIds: new Set(),
    cards: [],
    newPool: 1741,
    dailyNew: 30,
    pace: { reviewSec: 10, newWordSec: 25, availMin: 60 },
  }
  const avail = 28
  const limited = await simulate({ ...input, pace: { ...input.pace, availMin: avail }, limitTime: true }, sched, 0)
  const full = await simulate({ ...input, limitTime: false }, sched, 0)
  const scale = await minuteScale(input, sched, limited, full, avail)
  const cap = Math.ceil(full.peakMinutes / 5) * 5

  it('0분에서 시작해 하루 몫을 다 하는 시간에서 끝나고, 줄지 않는다', () => {
    expect(scale[0].min).toBe(0)
    expect(scale[0].pct).toBeCloseTo(1000 / 2741, 5) // 공부를 안 하면 원래 아는 단어만
    expect(scale.at(-1)!.min).toBe(cap)
    for (let i = 1; i < scale.length; i++) expect(scale[i].pct).toBeGreaterThanOrEqual(scale[i - 1].pct)
  })
  it('요즘 평균의 점은 「이대로면」, 끝 점은 「다 하면」과 같은 값', () => {
    expect(scaleAt(scale, avail).pct).toBe(limited.pct)
    expect(scale.at(-1)!.pct).toBe(full.pct)
    expect(scale.at(-1)!.newWords).toBe(full.newWords)
  })
  it('끝 점만큼 시간을 주면 시간 제한에 안 걸려 「다 하면」과 똑같이 굴러간다 (그래서 다시 굴리지 않는다)', async () => {
    const atCap = await simulate({ ...input, pace: { ...input.pace, availMin: cap }, limitTime: true }, sched, 0)
    expect(atCap).toEqual(full)
  })
  it('목표에 닿는 분을 거꾸로 읽으면 요즘 평균보다 길고 끝 점보다 짧다', () => {
    expect(limited.pct).toBeLessThan(0.65)
    expect(full.pct).toBeGreaterThan(0.65)
    const n = goalMinutes(scale, 0.65)!
    expect(n).toBeGreaterThan(avail)
    expect(n).toBeLessThan(cap)
  })
  it('필요한 것보다 더 하는 중이면 눈금이 거기까지 늘고 그 사이는 평평하다', async () => {
    const more = cap + 20
    const lim2 = await simulate({ ...input, pace: { ...input.pace, availMin: more }, limitTime: true }, sched, 0)
    const wide = await minuteScale(input, sched, lim2, full, more)
    expect(wide.at(-1)!.min).toBe(more)
    expect(scaleAt(wide, cap).pct).toBe(scaleAt(wide, more).pct)
  })
}, 120_000)
