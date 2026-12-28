import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, type LogRow } from '@/data/types'
import { allLogs, db, dropLogs, setKV } from '@/db/db'
import { buildModel, invalidateModel, keepModel, learnerModel } from '@/srs/model'
import { computeRank } from '@/srs/rank'
import { word } from '@/srs/testkit'

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
  dropLogs()
  invalidateModel()
})
const T = new Date('2026-12-01T08:10:00').getTime()
const row = (i: number, x: Partial<LogRow> = {}) => ({ cardId: `w${i % 40}#n|meaning`, wordId: `w${i % 40}#n`, skill: 'meaning', at: T + i * 60_000, rating: i % 4 ? 3 : 1, correct: i % 4 !== 0, ms: 2000, sess: Math.floor(i / 20), ...x }) as LogRow
const same = async () => expect(await allLogs()).toEqual(await db.logs.toArray())

describe('답 기록 한 벌', () => {
  it('덧붙이기, 뒤에서 지우기, 다시 붙이기, 비우기 뒤에도 저장된 것과 같다', async () => {
    await same()
    await db.logs.bulkAdd(Array.from({ length: 60 }, (_, i) => row(i)))
    await same()
    await db.logs.add(row(60))
    await same()
    const last = (await db.logs.orderBy('id').last())!.id!
    await db.logs.delete(last)
    await same()
    await db.logs.delete(last - 5)
    await db.logs.add(row(61))
    await same()
    await db.logs.clear()
    await same()
  })
  it('있던 줄을 고친 곳이 dropLogs 를 부르면 고친 것이 보인다', async () => {
    await db.logs.add(row(1))
    const [l] = await allLogs()
    await db.logs.put({ ...l, cardId: 'x' })
    dropLogs()
    await same()
  })
  it('새로 붙은 줄만 더 읽는다', async () => {
    await db.logs.bulkAdd(Array.from({ length: 50 }, (_, i) => row(i)))
    const a = await allLogs()
    expect(await allLogs()).toBe(a)
    const spy = vi.spyOn(db.logs, 'toArray')
    await Promise.all([allLogs(), allLogs(), db.logs.add(row(50)).then(allLogs)])
    await same()
    spy.mockRestore()
  })
})

describe('실력 계산의 결과 남기기', () => {
  const s = { ...DEFAULT_SETTINGS }
  const seed = async () => {
    await db.words.bulkPut(Array.from({ length: 80 }, (_, i) => word({ id: `w${i}#n`, lemma: `word${i}`, source: 'oxford', level: (['A2', 'B1', 'B2', 'C1'] as const)[i % 4], tags: i % 3 ? ['work'] : ['science'], ...(i < 50 ? { status: i % 2 ? 'learning' : 'known', decision: { kind: i % 2 ? 'learn' : 'known', at: T, via: 'intro', ...(i % 6 === 0 ? { check: { at: T, ok: i % 12 === 0 } } : {}) } } : {}) } as never)))
    await db.logs.bulkAdd(Array.from({ length: 300 }, (_, i) => row(i)))
  }
  /** 앱을 다시 켠 것처럼 */
  const reopen = () => {
    invalidateModel()
    dropLogs()
  }
  it('남긴 결과와 등급이 처음부터 센 것과 같고, 답 기록을 읽지 않는다', async () => {
    await seed()
    const full = await buildModel(s)
    const rank = await computeRank()
    reopen()
    const spy = vi.spyOn(db, 'transaction')
    expect(await learnerModel(s)).toEqual(full)
    expect(spy.mock.calls.filter((c) => c[1] === (db.logs as never))).toHaveLength(0)
    spy.mockRestore()
    reopen()
    expect(await computeRank()).toEqual(rank)
  })
  it.each([
    ['답', () => db.logs.add(row(301, { correct: false }))],
    ['고른 것', () => db.words.update('w1#n', { decision: { kind: 'known', at: T, via: 'list' } } as never)],
    ['확인 결과', () => db.words.update('w2#n', { decision: { kind: 'known', at: T, via: 'intro', check: { at: T, ok: false } } } as never)],
    ['거르기', () => db.words.update('w70#n', { screened: { at: T, ok: false } } as never)],
    ['재기', () => setKV('placements', [{ at: T, levels: { A1: 1, B2: 0.2 }, startLevel: 'B1' }])],
  ])('%s 이 달라지면 다시 센다', async (_, change) => {
    await seed()
    const old = await buildModel(s)
    await change()
    reopen()
    const now = await learnerModel(s)
    expect(now).not.toEqual(old)
    expect(now).toEqual(await buildModel(s))
  })
  it('내 수준을 바꾸면 다시 세고, 한가할 때 남겨 둔 것도 맞다', async () => {
    await seed()
    await buildModel(s)
    const b = { ...s, myGrade: 'C1' }
    reopen()
    await keepModel(b)
    reopen()
    expect(await learnerModel(b)).toEqual(await buildModel(b))
  })
})
