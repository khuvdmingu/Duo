import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import type { LogRow } from '@/data/types'
import { cheer } from '@/data/quotes'
import { db, setKV } from '@/db/db'
import { word } from '@/srs/testkit'
import { loadInsights } from './insights'
import { loadStats } from './stats'

it('헷갈리는 철자에서 틀린 것은 장수와 정답률, 답한 시간에 섞이지 않는다 (12/28)', async () => {
  const at = Date.now()
  await db.words.put(word({ id: 'a#n', status: 'learning' }))
  const row = (x: Partial<LogRow>) => ({ wordId: 'a#n', skill: 'spelling', at, ...x }) as LogRow
  await db.logs.bulkAdd([
    ...Array.from({ length: 10 }, () => row({ correct: true, rating: 3, ms: 6000, fmt: 'type' })),
    ...Array.from({ length: 12 }, () => row({ correct: false, rating: 1, ms: 0, fmt: 'confuse' })),
  ])
  const s = await loadStats()
  expect(s.days.at(-1)).toMatchObject({ cards: 10, correct: 10 })
  expect(s.skills.find((x) => x.skill === 'spelling')).toMatchObject({ cards: 10, correct: 10, medianMs: 6000 })
  expect(s.totalCards).toBe(10)
  expect((await loadInsights()).reviewAcc).toMatchObject({ ok: 10, n: 10 })
})

const DAY = 86_400_000
const cardOf = (w: string, skill: string, due: number) =>
  ({ id: `${w}|${skill}`, wordId: w, skill, unlocked: 1, due, fsrs: { state: 2, reps: 3, lapses: 0, stability: 9, difficulty: 5, dueAt: new Date(due), lastReviewAt: new Date(due - 9 * DAY), scheduledDays: 9, learningStep: 0 } }) as never

it('한 단어의 밀린 카드가 여럿이면 예보에 하루 한 장씩 나눠 센다 (12/28 검토)', async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
  await db.words.put(word({ id: 'b#n', status: 'learning' }))
  await db.cards.bulkPut(['meaning', 'spelling', 'listening'].map((s) => cardOf('b#n', s, Date.now() - DAY)))
  expect((await loadStats()).forecast.map((f) => f.cards)).toEqual([1, 1, 1, 0, 0, 0, 0])
})

it('시험 전이라 당겨 온 카드를 원래 날에 한 번 더 세지 않는다 (12/28 검토)', async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
  const goal = new Date(Date.now() + 3 * DAY)
  await setKV('settings', { goalDate: `${goal.getFullYear()}-${String(goal.getMonth() + 1).padStart(2, '0')}-${String(goal.getDate()).padStart(2, '0')}` })
  await db.words.put(word({ id: 'b#n', status: 'learning' }))
  await db.cards.put({ ...(cardOf('b#n', 'spelling', Date.now() + 5 * DAY) as object), fsrs: { ...(cardOf('b#n', 'spelling', 0) as { fsrs: object }).fsrs, dueAt: new Date(Date.now() + 5 * DAY), lastReviewAt: new Date(Date.now() - 40 * DAY), scheduledDays: 45 } } as never)
  expect((await loadStats()).forecast.map((f) => f.cards)).toEqual([1, 0, 0, 0, 0, 0, 0])
})

it('한 장도 안 푼 날은 남은 것이 없어도 끝냈다고 하지 않는다 (12/28 검토)', () => {
  const o = { allDone: true, streak: 3, slot: null, hour: 14, seed: 0 }
  expect(cheer({ ...o, cardsToday: 0 }).kiwi).not.toBe('gladhop')
  expect(cheer({ ...o, cardsToday: 5 }).kiwi).toBe('gladhop')
})
