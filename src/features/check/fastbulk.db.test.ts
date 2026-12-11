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

describe('applyFastBulk — 12/12: 흔한 절반만 통과', () => {
  // 흔한 절반 30개(fz +0.5) · 드문 절반 30개(fz −0.5)
  const B1: Word[] = Array.from({ length: 60 }, (_, i) => word({ id: `fh${String(i).padStart(2, '0')}#n`, lemma: `halfword${String(i).padStart(2, '0')}`, level: 'B1', fz: i < 30 ? 0.5 : -0.5 }))
  const pick = (from: number, n: number, miss = 0, salvage = false): YesNoAnswer[] =>
    B1.slice(from, from + n).map((w, i) => ({ item: { text: w.lemma, real: true, word: w, band: from < 30 ? ('hi' as const) : ('lo' as const), ...(salvage ? { salvage: true } : {}) }, yes: i >= miss, ms: 900 }))

  beforeEach(async () => {
    await db.words.bulkPut(B1)
  })

  it('수준은 통과 못 해도 흔한 절반이 20개 다 맞으면 그 절반의 나머지만 뺀다', async () => {
    // 수준 표본 20개(흔한 10 · 드문 10 중 3개 틀림) + 흔한 절반만 10개 더
    const answers = [...pick(0, 10), ...pick(30, 10, 3), ...pick(10, 10, 0, true)]
    const [r] = await applyFastBulk(answers, ['B1'])
    expect(r).toMatchObject({ level: 'B1', passed: false, bulk: 0, asked: 20, ok: 17 })
    expect(r.band).toMatchObject({ asked: 20, ok: 20, bulk: 10 })
    const known = (await db.words.toArray()).filter((w) => w.status === 'known')
    expect(known.map((w) => w.id).sort()).toEqual(B1.slice(20, 30).map((w) => w.id))
    expect(known.every((w) => w.screened?.bulk === r.band!.batchId)).toBe(true)
    // 수준 기록은 「통과 못 함」(같은 근거로 다시 못 하게), 뺀 단어는 「흔한 절반」 기록에
    expect(await db.batches.get(r.batchId!)).toMatchObject({ state: 'failed', words: 0 })
    expect(await db.batches.get(r.band!.batchId)).toMatchObject({ state: 'applied', band: 'hi', words: 10, level: 'B1' })
    expect(await db.cards.where('skill').equals('meaning').count()).toBe(10 / BULK_CHECK_EVERY)
  })
  it('흔한 절반을 20개 못 채웠거나 거기서도 틀렸으면 아무것도 안 뺀다', async () => {
    const [a] = await applyFastBulk([...pick(0, 10), ...pick(30, 10, 3)], ['B1'])
    expect(a.band).toBeUndefined()
    const [b] = await applyFastBulk([...pick(0, 10), ...pick(30, 10, 3), ...pick(10, 10, 1, true)], ['B1'])
    expect(b.band).toBeUndefined()
    expect(await db.words.where('status').equals('known').count()).toBe(0)
  })
  it('수준이 통과하면 예전처럼 전체를 한 기록으로', async () => {
    const [r] = await applyFastBulk([...pick(0, 10), ...pick(30, 10)], ['B1'])
    expect(r).toMatchObject({ passed: true, bulk: 40 })
    expect(r.band).toBeUndefined()
    expect((await db.batches.get(r.batchId!))?.band).toBeUndefined()
  })
})
