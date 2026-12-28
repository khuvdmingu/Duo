import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { db } from '@/db/db'
import { introduceWord } from '@/srs/session'
import { word } from '@/srs/testkit'
import { restore, snapshot, validate, type BackupFile } from './backup'

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
  const w = word({ id: 'stone#n', source: 'user' })
  await db.words.put(w)
  await introduceWord(w)
})
const file = async () => JSON.parse(JSON.stringify(await snapshot())) as BackupFile

it('일부가 빠지거나 카드가 깨진 백업은 받지 않는다 (Duet Z3)', async () => {
  const good = await file()
  expect(validate(good).cards).toHaveLength(3)
  expect(() => validate({ ...good, cards: good.cards.slice(1) })).toThrow('일부가 빠져')
  expect(() => validate({ ...good, counts: undefined, words: [] })).toThrow('하나도 없어요')
  expect(() => validate({ ...good, cards: good.cards.map((c) => ({ ...c, fsrs: undefined })) })).toThrow('깨져')
  expect(() => validate({ ...good, cards: good.cards.map((c) => ({ ...c, fsrs: { a: 1 } })) })).toThrow('깨져')
  expect(validate({ ...good, kv: [{ key: 'days', value: null }, { key: 'bestStreak', value: 3 }] as never }).kv).toEqual([{ key: 'bestStreak', value: 3 }])
  // 수를 적지 않던 옛 백업은 그대로 받는다
  expect(validate({ ...good, counts: undefined }).cards).toHaveLength(3)
})
it('기억 상태가 깨진 카드가 몇 장뿐이면 그 카드만 새 카드로 바꿔 받는다 (12/28)', async () => {
  const b = await file()
  Object.assign(b.cards[0].fsrs, { stability: null }) // NaN 은 파일에 null 로 적힌다
  const r = await restore(validate(b))
  expect(r).toEqual({ dropped: 0, fixed: 1 })
  const c = (await db.cards.get(b.cards[0].id))!
  expect(Number.isFinite(c.fsrs.stability)).toBe(true)
  expect(c).toMatchObject({ wordId: b.cards[0].wordId, skill: b.cards[0].skill, unlocked: b.cards[0].unlocked })
  expect(await db.cards.count()).toBe(3)
})
it('날짜가 깨진 카드도 되돌린 뒤 복습에 나온다', async () => {
  const b = await file()
  Object.assign(b.cards[0], { due: null })
  Object.assign(b.cards[0].fsrs, { dueAt: '없음', lastReviewAt: '없음' })
  await restore(validate(b))
  const c = (await db.cards.get(b.cards[0].id))!
  expect(c.due).toBeLessThanOrEqual(Date.now())
  expect(c.fsrs.dueAt.getTime()).toBe(c.due)
  expect(c.fsrs.lastReviewAt).toBeNull()
})
