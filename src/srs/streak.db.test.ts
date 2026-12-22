import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, setKV } from '@/db/db'
import { addDays, dayKey, markTodayDone, recordAnswer } from './streak'

beforeEach(async () => {
  await db.kv.clear()
})

/** 어제까지 n일 이어서 끝냄 */
async function daysBefore(n: number) {
  const days = Object.fromEntries(Array.from({ length: n }, (_, i) => [dayKey(addDays(new Date(), -(i + 1))), { cards: 20, correct: 15, newWords: 0, done: true }]))
  await setKV('days', days)
}

describe('markTodayDone 최고 기록 (12/22)', () => {
  it('첫날은 기록 경신이 아니다', async () => {
    await recordAnswer(true)
    expect(await markTodayDone()).toMatchObject({ streak: 1, best: 1, first: true, record: false })
  })
  it('예전 최고를 넘은 날 첫 판에만 참, 같은 날 두 번째 판은 거짓', async () => {
    await daysBefore(4)
    await setKV('bestStreak', 4)
    expect(await markTodayDone()).toMatchObject({ streak: 5, best: 5, first: true, record: true })
    expect(await markTodayDone()).toMatchObject({ streak: 5, best: 5, first: false, record: false })
  })
  it('예전 최고와 같으면 경신이 아니다', async () => {
    await daysBefore(4)
    await setKV('bestStreak', 5)
    expect(await markTodayDone()).toMatchObject({ streak: 5, best: 5, record: false })
  })
})
