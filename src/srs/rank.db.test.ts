import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, setKV } from '@/db/db'
import type { Level, Word } from '@/data/types'
import { word } from './testkit'
import { computeRank } from './rank'

/* 어휘 위치 (12/10 M4): 안 건드린 단어를 「알아요」로 바꿔도 추정 어휘가 내려가지 않는다 */
const LV: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1']
const words: Word[] = LV.flatMap((level) => Array.from({ length: 60 }, (_, i) => word({ id: `r${level}${i}#n`, lemma: `rank${level.toLowerCase()}${i}`, level, source: 'oxford' })))

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
  await db.words.bulkPut(words)
  await setKV('placements', [{ at: Date.now() - 86_400_000, levels: { A1: 0.98, A2: 0.95, B1: 0.85, B2: 0.6, C1: 0.35 }, falseAlarm: 0, startLevel: 'B2', estimatedWords: null }])
})

describe('computeRank — 「알아요」는 추정을 내리지 않는다', () => {
  it('쉬운 수준 단어를 확인 전 「알아요」로 빼도 추정 어휘가 그대로거나 오른다', async () => {
    const before = await computeRank()
    const easy = words.filter((w) => w.level === 'A1' || w.level === 'A2')
    await db.words.bulkPut(easy.map((w) => ({ ...w, status: 'known' as const, decision: { kind: 'known' as const, at: Date.now(), via: 'intro' as const } })))
    const after = await computeRank()
    expect(after.words).toBeGreaterThanOrEqual(before.words)
  })
})

describe('computeGoal — 확인한 N + 확인 전 M (12/10 결정 ⑥)', () => {
  it('확인 전 「알아요」를 따로 세고 통과율을 낸다', async () => {
    const { computeGoal } = await import('./progress')
    const { settings } = await import('./testkit')
    const b2 = words.filter((w) => w.level === 'B2')
    const known = (w: Word, check?: { at: number; ok: boolean }) => ({ ...w, status: 'known' as const, decision: { kind: 'known' as const, at: 1, via: 'intro' as const, ...(check ? { check } : {}) } })
    await db.words.bulkPut([...b2.slice(0, 10).map((w) => known(w)), ...b2.slice(10, 20).map((w) => known(w, { at: 2, ok: true }))])
    const g = await computeGoal(settings())
    expect(g.known).toBe(20)
    expect(g.pending).toBe(10)
    expect(g.pendingPass).toBeCloseTo(19 / 20, 5) // (10 + 9) / (10 + 10)
  })
})

describe('computeRank — 막 배운 단어는 조금만 센다 (12/22 Duet T5)', () => {
  const DAY = 86_400_000
  const put = async (status: 'learning' | 'known', stability: number) => {
    const { schedulerPromise } = await import('./scheduler')
    const { invalidateModel } = await import('./model')
    const sched = await schedulerPromise
    const now = new Date()
    const c1 = words.filter((w) => w.level === 'C1').slice(0, 20)
    await db.words.bulkPut(c1.map((w) => ({ ...w, status, decision: { kind: status === 'known' ? ('known' as const) : ('learn' as const), at: 1, via: 'intro' as const } })))
    await db.cards.bulkPut(c1.map((w) => ({ id: `${w.id}|meaning`, wordId: w.id, skill: 'meaning' as const, unlocked: 1 as const, due: now.getTime() + DAY, fsrs: { ...sched.newCard({ now }), reps: 1, state: 2, stability, lastReviewAt: now } as never })))
    invalidateModel()
    return (await computeRank()).words
  }
  it('안정도 2일이면 2/7 만큼, 7일이면 한 개로. 「원래 앎」은 안정도와 상관없이 그대로', async () => {
    const soft = await put('learning', 2)
    const firm = await put('learning', 7)
    // 20개 × (1 − 2/7) ≈ 14
    expect(firm - soft).toBeGreaterThanOrEqual(13)
    expect(firm - soft).toBeLessThanOrEqual(15)
    expect(Math.abs((await put('known', 2)) - (await put('known', 7)))).toBeLessThanOrEqual(1)
  })

  it('예전 셈법으로 남은 하루 기록은 차이만큼 옮기고 원래 값을 남긴다', async () => {
    const { alignHistory } = await import('./rank')
    const once = alignHistory([{ day: '2026-12-14', words: 3300, top: 80 }], -40)
    expect(once[0]).toMatchObject({ words: 3260, f: 2, was: [3300, 80] })
    expect(alignHistory(once, -40)).toEqual(once)

    await setKV('rankHistory', [{ day: '2026-12-01', words: 3300, top: 80 }])
    await put('learning', 2)
    const { getKV } = await import('@/db/db')
    const h = await getKV<{ words: number; was?: [number, number | null] }[]>('rankHistory', [])
    expect(h[0].was).toEqual([3300, 80])
    expect(h[0].words).toBeLessThan(3300)
  })
})
