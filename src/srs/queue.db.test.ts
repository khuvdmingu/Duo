import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/* 학습 줄 세우기 buildQueue (DB 를 읽어서 fake-indexeddb 로). 위젯 답은 가짜로 바꿔 끼운다 */
const widget = vi.hoisted(() => ({ answers: [] as { id: string; known: boolean; at: number }[] }))
vi.mock('@/native/widget', () => ({
  takeWidgetAnswers: async () => {
    const xs = widget.answers
    widget.answers = []
    return xs
  },
}))

import { db } from '@/db/db'
import { buildQueue, introduceWord } from './session'
import { word } from './testkit'

const DAY = 86_400_000

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
  widget.answers = []
})

describe('buildQueue — 위젯 「몰랐어」 (12/10 Q5)', () => {
  it('홈을 안 거치고 바로 학습에 들어와도 위젯에서 몰랐던 단어가 오늘 복습에 든다', async () => {
    const now = Date.now()
    const w = word({ id: 'sturdy#a', lemma: 'sturdy', pos: 'a', level: 'B2' })
    await db.words.put(w)
    await introduceWord(w, { now: new Date(now - 3 * DAY) })
    // 뜻 카드는 열흘 뒤 복습 예정
    const card = (await db.cards.get('sturdy#a|meaning'))!
    await db.cards.put({ ...card, due: now + 10 * DAY, fsrs: { ...card.fsrs, reps: 2, dueAt: new Date(now + 10 * DAY) } })
    expect((await buildQueue(now, { newCount: 0 })).some((q) => q.kind === 'review' && q.card.wordId === 'sturdy#a')).toBe(false)

    widget.answers = [{ id: 'sturdy#a', known: false, at: now }]
    const q = await buildQueue(now, { newCount: 0 })
    expect(q.some((x) => x.kind === 'review' && x.card.id === 'sturdy#a|meaning')).toBe(true)
  })
})

describe('applyReview — 첫 답 상한 (12/10 P1)', () => {
  it('새 단어 첫 뜻 답이 「바로 앎」이어도 「알았음」으로 넣는다: 다음 복습 5일 안쪽, 철자·듣기 안 열림, 기록에 표시', async () => {
    const { applyReview } = await import('./session')
    const { Rating, reviveCard } = await import('./scheduler')
    const now = new Date('2026-12-10T09:00:00')
    const w = word({ id: 'brisk#a', lemma: 'brisk', pos: 'a', level: 'B2' })
    await db.words.put(w)
    await introduceWord(w, { now })
    const m = (await db.cards.get('brisk#a|meaning'))!
    const out = await applyReview({ ...m, fsrs: reviveCard(m.fsrs) }, Rating.Easy, true, 900, new Date(now.getTime() + 600_000), undefined, undefined, undefined, { fmt: 'card' })
    expect((out.card.due - now.getTime()) / DAY).toBeLessThan(10) // 「바로 앎」이면 54일 (간격 흔들기가 있어 4.8일 언저리)
    expect(out.unlockedNow).toBe(false)
    expect((await db.cards.get('brisk#a|spelling'))!.unlocked).toBe(0)
    const [l] = await db.logs.where('wordId').equals('brisk#a').toArray()
    expect(l).toMatchObject({ rating: Rating.Good, capped: true })
  })
  it('빈칸 카드 첫 답도 「알았음」까지만 (「바로 앎」이면 140일 넘게 → 「알았음」 몇 주)', async () => {
    const { applyReview } = await import('./session')
    const { Rating, reviveCard } = await import('./scheduler')
    const now = new Date('2026-12-10T09:00:00')
    const w = word({ id: 'gleam#v', lemma: 'gleam', pos: 'v', level: 'B2' })
    await db.words.put(w)
    await introduceWord(w, { now })
    const s = (await db.cards.get('gleam#v|spelling'))!
    const out = await applyReview({ ...s, unlocked: 1, fsrs: reviveCard(s.fsrs) }, Rating.Easy, true, 2000, now)
    expect((out.card.due - now.getTime()) / DAY).toBeLessThan(40)
  })
})

describe('easyStrictNow — 한 번 켜지면 유지 (12/10)', () => {
  it('KV 에 남아 있으면 기록이 없어도 켜져 있다', async () => {
    const { easyStrictNow } = await import('./session')
    const { setKV } = await import('@/db/db')
    expect(await easyStrictNow()).toBe(false)
    await setKV('easyStrict', true)
    expect(await easyStrictNow()).toBe(true)
  })
})

describe('빈칸·듣기 간격 상한 (12/10 결정 ②: 0.8 + 시험 전 21일)', () => {
  it('목표 날짜 전에는 빈칸 카드 다음 복습이 21일을 안 넘고, 목표 날짜 뒤엔 넘을 수 있다', async () => {
    const { applyReview } = await import('./session')
    const { Rating, reviveCard, SKILL_MAX_BEFORE_GOAL } = await import('./scheduler')
    const { setKV } = await import('@/db/db')
    const w = word({ id: 'thrive#v', lemma: 'thrive', pos: 'v', level: 'B2' })
    await db.words.put(w)
    const before = new Date('2026-12-10T09:00:00')
    await introduceWord(w, { now: before })
    await setKV('settings', { goalDate: '2027-01-31' })
    const s = (await db.cards.get('thrive#v|spelling'))!
    // 이미 여러 번 맞혀 안정도가 큰 빈칸 카드 (상한 없는 스케줄러로 복습을 쌓아 만든다)
    const { schedulerFor } = await import('./scheduler')
    const free = await schedulerFor('spelling')
    const grow = async (end: Date) => {
      let c = free.newCard({ now: new Date(end.getTime() - 200 * DAY), cardId: 'thrive#v|spelling' })
      for (let i = 0; i < 4; i++) c = free.review({ card: c, grade: Rating.Good, now: new Date(Math.min(c.dueAt.getTime(), end.getTime() - DAY)) }).card
      return reviveCard({ ...c, dueAt: end })
    }
    const a = await applyReview({ ...s, unlocked: 1, fsrs: await grow(before) }, Rating.Good, true, 3000, before)
    expect((a.card.due - before.getTime()) / DAY).toBeLessThanOrEqual(SKILL_MAX_BEFORE_GOAL + 0.01)
    const after = new Date('2027-02-03T09:00:00')
    const b = await applyReview({ ...s, unlocked: 1, fsrs: await grow(after) }, Rating.Good, true, 3000, after)
    expect((b.card.due - after.getTime()) / DAY).toBeGreaterThan(SKILL_MAX_BEFORE_GOAL + 1)
  })
})
