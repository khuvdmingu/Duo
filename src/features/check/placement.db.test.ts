import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, getKV } from '@/db/db'
import { word } from '@/srs/testkit'
import type { Level, PlacementResult, Word } from '@/data/types'
import type { MeaningCheckResult } from './MeaningCheck'
import { fastAllowed, MEANING_CHECK_MIN, monotoneLevels, pickRiskyForCheck, revertLow, riskyYes, scorePlacement, type YesNoAnswer } from './yesno'

/* 어휘량 재기 점수 (12/10 F7): 뜻 확인 한두 개로 모든 수준이 깎이지 않게 · 중간에 저장한 재기로는 빠른 거르기를 되돌리지 않게 */

const LV: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1']
const words: Word[] = LV.flatMap((level) => Array.from({ length: 12 }, (_, i) => word({ id: `${level}w${i}#n`, lemma: `${level.toLowerCase()}word${i}`, level })))
/** 수준마다 앞의 k개를 「안다」 */
const answers = (k: Partial<Record<Level, number>>): YesNoAnswer[] => [
  ...words.map((w, i) => ({ item: { text: w.lemma, real: true, word: w }, yes: i % 12 < (k[w.level as Level] ?? 12), ms: 900 })),
  ...Array.from({ length: 30 }, (_, i) => ({ item: { text: `zorbel${i}`, real: false }, yes: false, ms: 900 })),
]
const check = (ok: boolean, level: Level = 'A1', i = 0): MeaningCheckResult => ({ wordId: `${level}w${i}#n`, level, ok })

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.kv.clear(), db.batches.clear()])
  await db.words.bulkPut(words)
})

describe('scorePlacement — 뜻 확인 보정', () => {
  it(`뜻 확인이 ${MEANING_CHECK_MIN}개 밑이면 하나 틀려도 수준값을 깎지 않는다`, async () => {
    const r = await scorePlacement(answers({}), [check(false)])
    for (const lv of LV) expect(r.levels[lv]).toBe(1)
    expect(r.meaningCheck).toBeUndefined()
    expect(r.startLevel).toBe('C1')
  })
  it(`${MEANING_CHECK_MIN}개 넘게 확인했으면 예전처럼 보정한다`, async () => {
    const checks = [check(false, 'A1', 0), ...LV.map((lv) => check(true, lv, 1))]
    const r = await scorePlacement(answers({}), checks)
    expect(r.meaningCheck).toMatchObject({ asked: 6, correct: 5 })
    expect(r.levels.B2!).toBeLessThan(1)
  })
})

describe('scorePlacement — 중간에 저장한 재기', () => {
  const applied = async () => {
    await db.batches.put({ id: 'fb-1-A1', at: 1, level: 'A1', source: 'placement', sourceLabel: '어휘량 재기', asked: 20, ok: 20, passed: true, words: 3, state: 'applied' })
    await db.words.bulkPut(
      Array.from({ length: 3 }, (_, i) => word({ id: `bulkA1w${i}#n`, lemma: `bulka${i}`, level: 'A1', status: 'known', decision: { kind: 'known', at: 1, via: 'check' }, screened: { at: 1, ok: true, bulk: 'fb-1-A1' } })),
    )
  }
  it('A1 이 낮게 나와도 중간에 저장한 재기면 빠른 거르기를 되돌리지 않는다', async () => {
    await applied()
    const r = await scorePlacement(answers({ A1: 6 }).slice(0, 40), [], { partial: true })
    expect(r.levels.A1!).toBeLessThan(0.75)
    expect(r.partial).toBe(true)
    expect(r.reverted).toBeUndefined()
    expect((await db.batches.get('fb-1-A1'))?.state).toBe('applied')
    expect((await db.words.get('bulkA1w0#n'))?.status).toBe('known')
  })
  it('끝까지 한 재기도 저절로 되돌리지 않고 묻는다 — 「다시 거르기」를 누르면 그 수준만 되돌린다 (12/10 결정 ⑤)', async () => {
    await applied()
    const r = await scorePlacement(answers({ A1: 6 }))
    expect(r.reverted).toBeUndefined()
    expect(r.lowBatches).toEqual([{ level: 'A1', words: 3, rate: r.levels.A1 }])
    expect((await db.batches.get('fb-1-A1'))?.state).toBe('applied')
    const rv = await revertLow(r, ['A1'])
    expect(rv[0]).toMatchObject({ level: 'A1', words: 3 })
    expect((await db.batches.get('fb-1-A1'))?.state).toBe('reverted')
    const saved = (await getKV<PlacementResult[]>('placements', [])).at(-1)!
    expect(saved.reverted?.[0]).toMatchObject({ level: 'A1', words: 3 })
    expect(saved.lowBatches).toEqual([])
  })
})

describe('scorePlacement — 시작 수준·범위·문항 (12/10 R5)', () => {
  it('수준값을 단조로 다듬어 시작 수준을 정한다', () => {
    expect(monotoneLevels([0.8, 0.95, 0.7])).toEqual([0.875, 0.875, 0.7])
    expect(monotoneLevels([0.99, 0.9, 0.6])).toEqual([0.99, 0.9, 0.6])
  })
  it('뜻 확인 비율은 전체로 한 번: 한 수준에서 둘 다 틀려도 그 수준만 깎이지 않는다', async () => {
    const checks = [check(false, 'B1', 0), check(false, 'B1', 1), ...(['A1', 'A2', 'B2', 'C1'] as const).map((lv) => check(true, lv, 1))]
    const r = await scorePlacement(answers({}), checks)
    expect(r.levels.B1).toBeCloseTo(r.levels.A1!, 9)
  })
  it('± 범위는 가짜 단어와 뜻 확인이 적은 몫까지 넣는다 (3차 B6)', async () => {
    // 수준마다 412개(표본 12 + 400), 모두 「안다」: 단어 표본의 흔들림은 0 이다
    await db.words.bulkPut(LV.flatMap((level) => Array.from({ length: 400 }, (_, i) => word({ id: `${level}x${i}#n`, lemma: `${level.toLowerCase()}fill${i}`, level, source: 'oxford' }))))
    expect((await scorePlacement(answers({}))).estimatedRange).toBe(0)
    // 가짜 단어 서른에 셋을 「안다」로: 1.96 × 2060 × √(0.1 × 0.9 ÷ 30) ≈ 220
    const fooled = answers({}).map((a) => (['zorbel0', 'zorbel1', 'zorbel2'].includes(a.item.text) ? { ...a, yes: true } : a))
    expect((await scorePlacement(fooled)).estimatedRange).toBe(220)
    // 뜻 확인 열에 여덟: 1.96 × 2060 × √(0.8 × 0.2 ÷ 10) ≈ 510
    const checks = LV.flatMap((lv, k) => [check(k > 1, lv, 0), check(true, lv, 1)])
    expect((await scorePlacement(answers({}), checks)).estimatedRange).toBe(510)
  })
  it('문항별 답을 남긴다', async () => {
    const r = await scorePlacement(answers({ A1: 11 }))
    expect(r.items).toHaveLength(words.length + 30)
    expect(r.items!.find((x) => x[0] === 'A1w11#n')).toEqual(['A1w11#n', 0, 900])
    expect(r.items!.some((x) => x[0].startsWith('~zorbel'))).toBe(true)
  })
})

describe('fastAllowed — 통과 못 한 수준은 다음 재기 전까지 막기 (12/10 결정 ④)', () => {
  it('통과 못 한 기록 뒤의 재기로만 다시 권한다', async () => {
    await db.batches.put({ id: 'fb-50-A2', at: 50, level: 'A2', source: 'placement', sourceLabel: '어휘량 재기', asked: 20, ok: 18, passed: false, words: 0, state: 'failed' })
    expect(await fastAllowed('A2', { kind: 'placement', label: '', at: 40 })).toBe(false)
    expect(await fastAllowed('A2', { kind: 'scores', label: '' })).toBe(false)
    expect(await fastAllowed('A2', { kind: 'placement', label: '', at: 60 })).toBe(true)
    expect(await fastAllowed('B1', { kind: 'placement', label: '', at: 40 })).toBe(true)
  })
})

describe('scorePlacement — 12/12: 「본 적만 있는 단어」를 위험한 답에서 더 묻는다', () => {
  /** 쉬운 수준(A1·A2)은 바로, 어려운 수준(B2·C1)은 오래 걸려 「안다」 */
  const timed = (): YesNoAnswer[] => answers({}).map((a) => (a.item.word ? { ...a, ms: ['B2', 'C1'].includes(a.item.word.level!) ? 3800 : 800 } : a))

  it('위험한 답 = 오래 걸렸거나 어려운 단어 쪽 절반', () => {
    const risky = riskyYes(timed())
    expect(risky.size).toBe(30)
    expect([...risky].filter((id) => id.startsWith('C1') || id.startsWith('B2'))).toHaveLength(24)
    expect([...risky].some((id) => id.startsWith('A1'))).toBe(false)
  })
  it('뜻 확인 10개 중 6개를 위험한 답에서 고른다', () => {
    const a = timed()
    const risky = riskyYes(a)
    const pick = pickRiskyForCheck(a, 10)
    expect(pick).toHaveLength(10)
    expect(pick.filter((w) => risky.has(w.id))).toHaveLength(6)
  })
  it('위험한 답에서만 틀리면 어려운 수준이 더 깎이고 쉬운 수준은 덜 깎인다', async () => {
    const checks = [
      ...[0, 1, 2].map((i) => check(false, 'C1', i)),
      ...[0, 1, 2].map((i) => check(true, 'B2', i)),
      ...[0, 1].map((i) => check(true, 'A1', i)),
      ...[0, 1].map((i) => check(true, 'A2', i)),
    ]
    const r = await scorePlacement(timed(), checks)
    expect(r.meaningCheck).toMatchObject({ asked: 10, correct: 7, risky: [6, 3], clear: [4, 4] })
    expect(r.levels.C1!).toBeLessThan(0.7)
    expect(r.levels.A1!).toBeGreaterThan(0.9)
    expect(r.levels.C1!).toBeLessThan(r.levels.A1! - 0.2)
  })
})
