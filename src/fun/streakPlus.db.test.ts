import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { db, getKV, setKV } from '@/db/db'
import { DEFAULT_SETTINGS } from '@/data/types'
import { addDays, dayKey, getDays, recordAnswer, streakOf, unrecordAnswer, unrecordSession } from '@/srs/streak'
import { setLab } from './lab'
import { afterAnswerStreak, REPAIR_CARDS, undoRepair } from './streakPlus'

const ago = (n: number) => dayKey(addDays(new Date(), -n))
const done = { cards: 20, correct: 15, newWords: 0, done: true }
beforeEach(async () => {
  await db.kv.clear()
  setLab({ ...DEFAULT_SETTINGS, lab: { streak: true } } as never)
  await setKV('days', { [ago(3)]: done, [ago(2)]: done })
  await setKV('bestStreak', 2)
})
afterEach(() => setLab(DEFAULT_SETTINGS))
const solve = async (n: number) => {
  for (let i = 0; i < n; i++) await afterAnswerStreak(await recordAnswer(true))
}

it('30장을 풀어 어제를 되살린 판을 버리면 되살린 것과 최고 기록도 되돌아간다 (Duet L6)', async () => {
  await solve(REPAIR_CARDS)
  expect(streakOf(await getDays())).toBe(4)
  expect(await getKV('bestStreak', 0)).toBe(4)
  await unrecordSession({ cards: REPAIR_CARDS, correct: REPAIR_CARDS, newWords: 0 })
  expect(await undoRepair()).toBe(true)
  expect(streakOf(await getDays())).toBe(0)
  expect(await getKV('bestStreak', 0)).toBe(2)
})
it('되돌린 뒤에도 30장이 남으면 그대로 두고, 밑으로 내려가면 되돌렸다가 다시 풀면 되살린다', async () => {
  await solve(REPAIR_CARDS + 1)
  await unrecordAnswer(true)
  expect(await undoRepair()).toBe(false)
  await unrecordAnswer(true)
  expect(await undoRepair()).toBe(true)
  await solve(1)
  expect((await getDays())[ago(1)]?.repaired).toBe(true)
})
