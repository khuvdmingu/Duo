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
