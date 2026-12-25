import { describe, expect, it } from 'vitest'
import { Rating, notAfter, recallAt, reviewCard, schedulerFor } from './scheduler'

/*
 * 폰 시계가 뒤로 간 카드 (12/25 QA 2차).
 * 시계를 앞으로 돌려 공부한 뒤 되돌리면 「마지막 복습」이 지금보다 늦은 카드가 남는다.
 * ts-fsrs 는 지난 날이 음수면 오류를 내므로, 그런 카드는 방금 본 카드로 보고 채점한다.
 */
const DAY = 86_400_000

describe('reviewCard — 마지막 복습이 지금보다 늦은 카드', async () => {
  const s = await schedulerFor('meaning')
  const t0 = new Date('2026-12-25T10:00:00+09:00')
  const seen = () => {
    const first = s.review({ card: s.newCard({ now: t0, cardId: 'clock#n|meaning' }), grade: Rating.Good, now: t0 }).card
    return s.review({ card: first, grade: Rating.Good, now: new Date(t0.getTime() + 2 * DAY) }).card
  }

  it('라이브러리를 그대로 부르면 오류가 난다 (이 보호가 필요한 까닭)', () => {
    expect(() => s.review({ card: seen(), grade: Rating.Good, now: new Date(t0.getTime() + DAY) })).toThrow(/elapsedDays/)
  })

  it('오류 없이 채점하고, 마지막 복습과 다음 복습을 지금 기준으로 다시 잡는다', () => {
    const now = new Date(t0.getTime() + DAY)
    const card = seen()
    const next = reviewCard(s, card, Rating.Good, now).card
    expect(new Date(next.lastReviewAt!).getTime()).toBe(now.getTime())
    expect(next.dueAt.getTime()).toBeGreaterThan(now.getTime())
    expect(next.reps).toBe(card.reps + 1)
    // 방금 본 카드로 보므로 안정도가 크게 뛰지 않는다 (같은 날 다시 본 것과 같다)
    expect(next.stability).toBeLessThan(card.stability * 1.5)
  })

  it('틀린 답도 받는다: 10분 뒤 다시 나온다', () => {
    const now = new Date(t0.getTime() + DAY)
    const next = reviewCard(s, seen(), Rating.Again, now).card
    expect(next.lapses).toBe(1)
    expect(next.dueAt.getTime() - now.getTime()).toBeLessThanOrEqual(20 * 60_000)
  })

  it('보통 카드는 손대지 않는다 (라이브러리를 그대로 부른 것과 같은 결과)', () => {
    const card = seen()
    const now = new Date(t0.getTime() + 9 * DAY)
    expect(notAfter(card, now)).toBe(card)
    expect(reviewCard(s, card, Rating.Good, now).card).toEqual(s.review({ card, grade: Rating.Good, now }).card)
  })

  it('처음 보는 카드와 같은 시각의 답은 그대로', () => {
    const fresh = s.newCard({ now: t0, cardId: 'fresh#n|meaning' })
    expect(notAfter(fresh, t0.getTime() - DAY)).toBe(fresh)
    const card = seen()
    expect(notAfter(card, new Date(card.lastReviewAt!))).toBe(card)
    // 떠올릴 확률은 원래부터 음수 날짜를 0일로 본다
    expect(recallAt(s, card, t0.getTime())).toBeGreaterThan(0.99)
  })
})
