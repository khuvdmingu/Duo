import { describe, expect, it } from 'vitest'
import { gradeMixOf, simulate, type ForecastInput } from './forecast'
import { Rating, reviveCard, schedulerFor } from './scheduler'
import type { CardRow } from '@/data/types'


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

describe('목표 예상 — 앱 규칙에 맞추기 (12/10 M1)', async () => {
  const sched = { meaning: await schedulerFor('meaning'), skill: await schedulerFor('spelling') }
  const now = new Date('2026-12-09T09:00:00+09:00').getTime()
  // 「알아요」로 뺀 목표 단어 500개, 뜻 카드 확인이 내일
  const ids = Array.from({ length: 500 }, (_, i) => `g${i}#n`)
  const cards: CardRow[] = ids.map((wordId) => {
    const c = sched.meaning.newCard({ now: new Date(now), cardId: `${wordId}|meaning` })
    return { id: `${wordId}|meaning`, wordId, skill: 'meaning', unlocked: 1, due: now + 86_400_000, fsrs: reviveCard({ ...c, dueAt: new Date(now + 86_400_000) }) }
  })
  const known = base({ goalIds: new Set(ids), knownIds: new Set(ids), lockedIds: new Set(ids), cards, newPool: 0, dailyNew: 0 })

  it('확인을 맞힌 「알아요」 단어는 졸업해서 그 뒤 복습을 덜 한다', async () => {
    const plain = await simulate(known, sched, 0)
    const grad = await simulate({ ...known, pendingCheck: new Set(ids) }, sched, 0)
    expect(grad.avgMinutes).toBeLessThan(plain.avgMinutes * 0.6)
  })
  it('확인에서 틀린 단어는 「원래 앎」에서 빠진다 (예전엔 끝까지 아는 단어로 셈)', async () => {
    const soon = { ...known, goalDate: '2026-12-12', pendingCheck: new Set(ids) }
    const r = await simulate(soon, sched, 0)
    expect(r.known).toBeLessThan(500)
    expect(r.known).toBeGreaterThan(400) // 확인 맞힐 확률 90%
    expect((await simulate({ ...soon, pendingCheck: undefined }, sched, 0)).known).toBe(500)
  })
  it('채점 분포: 「바로 앎」이 많을수록 간격이 길어 같은 시간에 새 단어를 더 넣는다', async () => {
    const lim = base({ limitTime: true })
    const good = await simulate(lim, sched, 0)
    const easy = await simulate({ ...lim, grades: { meaning: { hard: 0, easy: 0.5 }, skill: { hard: 0, easy: 0.5 } } }, sched, 0)
    expect(easy.newWords).toBeGreaterThan(good.newWords)
  })
})

describe('gradeMixOf — 내 채점 분포', () => {
  const now = new Date('2026-12-20T09:00:00').getTime()
  const l = (skill: 'meaning' | 'spelling', rating: number) => ({ skill, at: now - 86_400_000, rating, correct: rating > 1, r: 0.9 as number | undefined })
  it('첫 답(r 없음)·틀린 답은 빼고, 30번 밑이면 모두 「알았음」', () => {
    const xs = [...Array.from({ length: 20 }, () => l('meaning', Rating.Good)), ...Array.from({ length: 10 }, () => l('meaning', Rating.Easy)), ...Array.from({ length: 10 }, () => l('meaning', Rating.Hard)), { ...l('meaning', Rating.Easy), r: undefined }, l('meaning', Rating.Again)]
    const m = gradeMixOf(xs, now)
    expect(m.meaning.easy).toBeCloseTo(10 / 40, 5)
    expect(m.meaning.hard).toBeCloseTo(10 / 40, 5)
    expect(m.skill).toEqual({ hard: 0, easy: 0 })
  })
})
