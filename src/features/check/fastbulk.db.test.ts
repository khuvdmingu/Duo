import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/db'
import { word } from '@/srs/testkit'
import type { Word } from '@/data/types'
import { applyFastBulk, BULK_CHECK_EVERY, type YesNoAnswer } from './yesno'

/* 빠른 거르기 적용 (12/10 F4): 단어·확인 카드·기록을 한 트랜잭션으로 */
const A2: Word[] = Array.from({ length: 60 }, (_, i) => word({ id: `fa${i}#n`, lemma: `fastword${i}`, level: 'A2' }))
const sample = (k: number, ok = k): YesNoAnswer[] => A2.slice(0, k).map((w, i) => ({ item: { text: w.lemma, real: true, word: w }, yes: i < ok, ms: 900 }))

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.batches.clear()])
  await db.words.bulkPut(A2)
})

describe('applyFastBulk', () => {
  it('통과: 나머지를 아는 단어로, 5개에 하나 확인 카드, 기록 하나 (같은 묶음 id)', async () => {
    const [r] = await applyFastBulk(sample(20), ['A2'])
    expect(r).toMatchObject({ level: 'A2', passed: true, bulk: 40 })
    const rest = (await db.words.toArray()).filter((w) => w.screened?.bulk === r.batchId)
    expect(rest).toHaveLength(40)
    expect(rest.every((w) => w.status === 'known' && w.decision?.via === 'check' && w.introducedAt === undefined)).toBe(true)
    const checks = await db.cards.where('skill').equals('meaning').toArray()
    expect(checks).toHaveLength(40 / BULK_CHECK_EVERY)
    expect(checks.every((c) => c.due > Date.now() + 6 * 86_400_000)).toBe(true)
    expect(await db.batches.get(r.batchId!)).toMatchObject({ state: 'applied', words: 40 })
  })
  it('통과 못 하면 단어는 그대로, 기록만 남긴다', async () => {
    const [r] = await applyFastBulk(sample(20, 17), ['A2'])
    expect(r).toMatchObject({ passed: false, bulk: 0 })
    expect(await db.words.where('status').equals('known').count()).toBe(0)
    expect(await db.batches.get(r.batchId!)).toMatchObject({ state: 'failed', words: 0 })
  })
  it('쓰다가 실패하면 단어·카드·기록이 하나도 안 남는다 (한 트랜잭션)', async () => {
    const orig = db.batches.put.bind(db.batches)
    db.batches.put = (() => Promise.reject(new Error('끊김'))) as unknown as typeof db.batches.put
    try {
      await expect(applyFastBulk(sample(20), ['A2'])).rejects.toThrow()
    } finally {
      db.batches.put = orig
    }
    expect(await db.words.where('status').equals('known').count()).toBe(0)
    expect(await db.cards.count()).toBe(0)
    expect(await db.batches.count()).toBe(0)
  })
})
