import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { appWordMap, ensureOxford } from '@/data/load'
import type { Word } from '@/data/types'
import { db } from '@/db/db'
import { loadHubInfo } from '@/features/hub/hubData'
import { recordMeaningMix } from '@/srs/meaningMix'
import { groupByWord, mistakeCounts, recentMistakes } from '@/srs/mistakes'
import { invalidateModel } from '@/srs/model'
import { addSenseCard, applyReview, flipDecision, pickNewWords } from '@/srs/session'
import { settings, word } from '@/srs/testkit'
import { applyFastBulk, bulkWatch, fastAllowed, reopenBulkLevel, revertBatch, watchSure, type YesNoAnswer } from './yesno'

/* 12/28 밤 검토에서 재현한 것: 거르기, 새 단어 차례, 오답 수 */
const DAY = 86_400_000
const make = (level: Word['level'], n: number, over: Partial<Word> = {}) =>
  Array.from({ length: n }, (_, i) => word({ id: `${level}-${i}#n`, lemma: `${level!.toLowerCase()}word${i}x`, level, priority: i, ...over }))
const yes = (ws: Word[], wrong = 0): YesNoAnswer[] => ws.map((w, i) => ({ item: { text: w.lemma, real: true, word: w }, yes: i >= wrong, ms: 900 }))
const bulkWords = async () => (await db.words.toArray()).filter((w) => w.screened?.bulk)

beforeEach(async () => {
  invalidateModel()
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.batches.clear(), db.kv.clear()])
})

describe('빠른 거르기를 중간에 멈추면', () => {
  const src = { kind: 'placement' as const, label: '시험', at: Date.now() - 1000 }
  it('다 맞히다 멈춘 수준과 묻지 않은 수준은 막지 않는다', async () => {
    const A1 = make('A1', 60)
    await db.words.bulkPut([...A1, ...make('A2', 60)])
    const r = await applyFastBulk(yes(A1.slice(0, 3)), ['A1', 'A2'], src)
    expect(r.map((x) => x.level)).toEqual(['A1'])
    expect(await db.batches.count()).toBe(0)
    expect([await fastAllowed('A1', src), await fastAllowed('A2', src)]).toEqual([true, true])
  })
  it('하나라도 틀렸으면 예전처럼 막는다', async () => {
    const A1 = make('A1', 60)
    await db.words.bulkPut(A1)
    await applyFastBulk(yes(A1.slice(0, 3), 1), ['A1'], src)
    expect(await fastAllowed('A1', src)).toBe(false)
  })
})

it('거르기를 되돌려도 그 뒤에 직접 복습한 단어의 기억은 남는다', async () => {
  const A1 = make('A1', 60)
  await db.words.bulkPut(A1)
  const [r] = await applyFastBulk(yes(A1.slice(0, 20)), ['A1'])
  const w = (await bulkWords())[1]
  await flipDecision(w, 'learn', new Date(Date.now() - 20 * DAY))
  await applyReview((await db.cards.get(`${w.id}|meaning`))!, 3, true, 2000, new Date(Date.now() - 19 * DAY))
  await db.words.update(w.id, { status: 'known', decision: { kind: 'known', at: Date.now(), via: 'words' } })
  expect(await revertBatch(r.batchId!, 'manual')).toBe(39)
  expect((await db.words.get(w.id))!.status).toBe('known')
  expect((await db.cards.get(`${w.id}|meaning`))!.fsrs.reps).toBe(1)
})

it('「다른 뜻」 카드만 본 단어는 새 단어로 돌아오고, 그 카드는 남는다', async () => {
  const A1 = make('A1', 60, { moreSenses: [{ ko: '둘째 뜻' }] })
  await db.words.bulkPut(A1)
  const [r] = await applyFastBulk(yes(A1.slice(0, 20)), ['A1'])
  const w = (await bulkWords())[1]
  await addSenseCard(w, 1)
  const sense = (await db.cards.where('wordId').equals(w.id).toArray()).find((c) => c.skill === 'sense')!
  await applyReview(sense, 3, true, 2000)
  expect(await revertBatch(r.batchId!, 'manual')).toBe(40)
  expect((await db.words.get(w.id))!.status).toBe('new')
  expect((await db.cards.get(sense.id))!.fsrs.reps).toBe(1)
})

it('다시 거른 수준은 되돌리기 전의 확인 결과로 다시 묻지 않는다', async () => {
  const A1 = make('A1', 100)
  await db.words.bulkPut(A1)
  await applyFastBulk(yes(A1.slice(0, 20)), ['A1'])
  for (const [i, w] of (await bulkWords()).slice(0, 10).entries())
    await db.words.update(w.id, { status: i < 5 ? 'learning' : 'known', decision: { ...w.decision!, check: { at: Date.now(), ok: i >= 5 } } })
  expect(await bulkWatch()).toMatchObject([{ level: 'A1', checked: 10, ok: 5 }])
  await reopenBulkLevel('A1')
  await new Promise((r) => setTimeout(r, 5))
  const left = await db.words.where('status').equals('new').toArray()
  const [again] = await applyFastBulk(yes(left.slice(0, 20)), ['A1'], { kind: 'placement', label: '시험', at: Date.now() })
  expect(again.passed).toBe(true)
  expect(await bulkWatch()).toEqual([])
})

it('빠른 거르기 감시는 우연히 두 번 틀린 것으로는 묻지 않고, 재확인에서 틀린 단어도 센다 (3차 B7)', async () => {
  // 90% 아는 수준에서 여덟 번에 두 번 이상 틀릴 확률은 19%, 세 번 이상은 4%
  expect(watchSure(6, 8)).toBe(false)
  expect(watchSure(5, 8)).toBe(true)
  const A1 = make('A1', 100)
  await db.words.bulkPut(A1)
  await applyFastBulk(yes(A1.slice(0, 20)), ['A1'])
  const ws = (await bulkWords()).slice(0, 8)
  const at = Date.now()
  for (const [i, w] of ws.entries()) await db.words.update(w.id, { status: i < 2 ? 'learning' : 'known', decision: { ...w.decision!, check: { at, ok: i >= 2 } } })
  expect(await bulkWatch()).toEqual([])
  await db.words.update(ws[7].id, { status: 'learning', decision: { ...ws[7].decision!, check: { at, ok: true }, recheck: { at, ok: false } } })
  expect(await bulkWatch()).toMatchObject([{ level: 'A1', checked: 8, ok: 5 }])
})

it('「맨 앞으로」 옮긴 단어는 수준이 목표 밖이어도 새 단어의 맨 앞이다', async () => {
  await db.words.bulkPut([...make('B2', 60), ...make('C1', 60), word({ lemma: 'harbor', level: 'A2', priority: -2 }), word({ lemma: 'zeal', level: 'C1', priority: -1 })])
  const got = await pickNewWords(20, 'normal', ['B2', 'C1'], 'B2', null)
  expect(got.slice(0, 2).map((w) => w.lemma)).toEqual(['harbor', 'zeal'])
})

it('홈과 메뉴의 오답 수는 오답노트와 같다 (뜻 고르기에서 틀린 것도)', async () => {
  const ws = make('A1', 4)
  await db.words.bulkPut(ws)
  for (const w of ws) await recordMeaningMix({ wordId: w.id, ko: '다른 뜻', at: Date.now(), src: 'check' } as Parameters<typeof recordMeaningMix>[0])
  const notebook = groupByWord(await recentMistakes(7)).length
  expect(notebook).toBe(4)
  expect((await mistakeCounts()).wrong7).toBe(notebook)
  expect((await loadHubInfo(settings())).wrong7).toBe(notebook)
})

it('기본 단어에 직접 넣은 문장은 목록을 새로 받아도 남는다', async () => {
  const o = [...(await appWordMap()).values()].find((x) => x.senses?.length && x.examples?.length)!
  await db.words.put(word({ id: o.id, lemma: o.lemma, pos: o.pos[0], source: 'seed', status: 'learning', examples: [{ en: `My own [${o.lemma}] sentence.`, user: true }, { en: `Old seed [${o.lemma}].` }] }))
  await ensureOxford()
  const ex = (await db.words.get(o.id))!.examples
  expect(ex.filter((e) => e.user)).toHaveLength(1)
  expect(ex.some((e) => e.en.startsWith('Old seed'))).toBe(false)
})
