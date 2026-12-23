import { evenTicks } from './forecastScale'
import { Rating, recallCurve, type SchedCard, type Scheduler } from './scheduler'

/*
 * 「떠올릴 확률」 눈금 (12/23): 카드 한 장의 기억 곡선을 눈금 한 줄로 읽는다. 「하루 시간을 바꾸면」(forecastScale.ts)과 같은 방식으로
 * 위쪽은 복습하고 지난 날(고른 간격), 아래쪽은 떠올릴 확률(고르지 않은 간격)이다.
 * 처음엔 지난 날 · 안정도 · 확률 세 줄에 곧은 선을 긋는 도표를 생각했는데, 이 앱의 FSRS-7 은 확률을 네 값
 * (지난 날, 안정도, 빠른 안정도, 난이도)으로 계산하고 곡선 둘을 섞어서 곧은 선 한 줄로는 정확히 못 읽는다.
 * 같은 안정도 10일도 난이도 2 면 90% 까지 31일, 난이도 8 이면 4일이다. 그래서 카드 한 장의 곡선을 그대로 쓴다.
 * 여기는 계산만 (화면: components/RecallScale.tsx).
 */

/** 복습하고 days 일 지났을 때 떠올릴 확률 (0~1). 날이 지날수록 내려간다 */
export type Curve = (days: number) => number

const DAY = 86_400_000

/** 거꾸로 읽기: 확률이 target 까지 내려오는 날 (소수). 복습 직후에도 그보다 낮으면 0, max 날이 지나도 그보다 높으면 null */
export function daysFor(curve: Curve, target: number, max = 3650): number | null {
  if (curve(0) <= target) return 0
  if (curve(max) > target) return null
  let lo = 0
  let hi = max
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2
    if (curve(m) > target) lo = m
    else hi = m
  }
  return (lo + hi) / 2
}

/** 스케줄러가 잡는 복습 날: 확률이 target 까지 내려오는 날. 다만 복습 단계의 간격은 가장 짧아도 하루, 가장 길어도 1년이다 */
export function reviewDay(curve: Curve, target: number, maxDays = 365): number {
  const d = daysFor(curve, target, maxDays)
  return d === null ? maxDays : Math.max(1, d)
}

const ENDS = [3, 5, 7, 10, 14, 20, 30, 40, 50, 60, 90, 120, 150, 180, 240, 300, 365]

/** 눈금 끝 날: need 일을 덮는 둥근 날 수. 복습 간격이 가장 길어도 1년이라 보통 365일에서 멈추고, 그보다 오래 묵은 카드만 30일 단위로 늘린다 */
export function scaleEnd(need: number): number {
  return ENDS.find((d) => d >= need) ?? Math.ceil(need / 30) * 30
}

/** 날 쪽 눈금: 0일부터 고른 간격의 둥근 날과 끝 값 */
export function dayTicks(hi: number, gap = 0.16): number[] {
  return evenTicks(hi, [1, 2, 5, 10, 30, 60, 90, 120], gap)
}

/**
 * 확률 쪽 눈금: 양 끝 값(복습 직후 · 눈금 끝 날)과 그 사이 둥근 값이 놓일 자리 (x 는 0 = 왼쪽 끝, 1 = 오른쪽 끝).
 * 확률은 처음에 빨리, 뒤로 갈수록 천천히 내려가서 자리가 고르지 않다.
 * must(복습을 잡는 목표 확률)를 먼저 놓고, 거기에 붙는 다른 글은 뺀다 (gap = 눈금 길이에 대한 비율)
 */
export function recallTicks(curve: Curve, hi: number, gap = 0.16, must: number[] = []): { pct: number; x: number }[] {
  if (hi <= 0) return []
  const top = curve(0)
  const end = curve(hi)
  const out: { pct: number; x: number }[] = []
  const free = (x: number) => out.every((t) => Math.abs(t.x - x) >= gap)
  const put = (pct: number) => {
    const d = daysFor(curve, pct, hi)
    if (d !== null && free(d / hi)) out.push({ pct, x: d / hi })
  }
  for (const m of must) if (m < top && m > end) put(m)
  // 끝 값이 이미 놓인 값과 거의 같으면(2%p 안) 끝 글은 뺀다: 「80 79%」처럼 나란히 놓이면 헷갈린다
  const same = (pct: number) => out.some((t) => Math.abs(t.pct - pct) < 0.02)
  if (free(0) && !same(top)) out.push({ pct: top, x: 0 })
  if (free(1) && !same(end)) out.push({ pct: end, x: 1 })
  const range = (top - end) * 100
  const unit = range >= 30 ? 10 : range >= 12 ? 5 : range >= 5 ? 2 : 1
  const mustPct = new Set(must.map((m) => Math.round(m * 100)))
  for (let v = (Math.ceil((top * 100) / unit - 1e-9) - 1) * unit; v > end * 100 + 1e-9; v -= unit) if (!mustPct.has(v)) put(v / 100)
  return out.sort((a, b) => a.x - b.x)
}

/** 「학습 알고리즘 알아보기」에 보여 줄 보기 카드: 실제 스케줄러로 굴려 만든다 (복습은 뜻 카드처럼 확률이 90% 까지 내려온 날에 한다) */
export interface RecallExample {
  key: 'once' | 'twice' | 'thrice' | 'lapse'
  card: SchedCard
}

export function recallExamples(s: Scheduler, start: Date = new Date(2026, 0, 1, 9)): RecallExample[] {
  const good = (card: SchedCard, now: Date) => s.review({ card, grade: Rating.Good, now }).card
  const dueOf = (card: SchedCard, from: Date) => new Date(from.getTime() + (daysFor(recallCurve(s, card), 0.9) ?? 365) * DAY)
  const once = good(s.newCard({ now: start }), start)
  const t1 = dueOf(once, start)
  const twice = good(once, t1)
  const t2 = dueOf(twice, t1)
  const thrice = good(twice, t2)
  // 세 번째에 잊고(몰랐음), 같은 판에서 10분 뒤 다시 맞힌 카드 (forecast.ts 의 틀린 카드 처리와 같은 차례)
  const lapse = good(s.review({ card: twice, grade: Rating.Again, now: t2 }).card, new Date(t2.getTime() + 600_000))
  return [
    { key: 'once', card: once },
    { key: 'twice', card: twice },
    { key: 'thrice', card: thrice },
    { key: 'lapse', card: lapse },
  ]
}
