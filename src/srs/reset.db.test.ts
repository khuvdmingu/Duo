import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FilterBatch, Level } from '@/data/types'
import type { Diff } from '@/features/compose/grade'
import type { ComposeLogRow, RoundItem } from '@/features/compose/round'
import type { GP } from '@/features/compose/tokens'

/*
 * 공부 기록 되돌리기 (12/12 QA N2): 그 기간의 빠른 거르기 기록과 문장 만들기 기록도 같이 되돌린다.
 * 되돌리기 직전 자동 백업이 웹 저장소를 쓰도록 Capacitor 는 「웹」으로 흉내 낸다 (backup.test.ts 와 같음).
 */
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false }, registerPlugin: () => ({}) }))
vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Encoding: {}, Filesystem: {} }))
vi.mock('@capacitor/share', () => ({ Share: {} }))

const { db, getKV, setKV } = await import('@/db/db')
const { applyReset, planReset } = await import('./reset')
const { fastAllowed } = await import('@/features/check/yesno')
const { finishComposeRound, loadComposeState, LOG_KEY, recordAnswer } = await import('@/features/compose/round')
const { word } = await import('./testkit')
const { setLab } = await import('@/fun/lab')

// 12/8 · 12/9 는 남기고 12/10 하루를 되돌린다
const D0 = new Date('2026-12-08T10:00:00').getTime()
const D1 = new Date('2026-12-09T10:00:00').getTime()
const D2 = new Date('2026-12-10T10:00:00').getTime()
const DAY2 = '2026-12-10'

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear(), db.batches.clear()])
})

describe('공부 기록 되돌리기 — 빠른 거르기 기록', () => {
  const batch = (p: Partial<FilterBatch> & { id: string; at: number; level: Level }): FilterBatch => ({ source: 'placement', sourceLabel: '어휘량 재기', asked: 20, ok: 20, passed: true, words: 0, state: 'applied', ...p })
  const bulk = (id: string, at: number, batchId: string, level: Level) =>
    word({ id, level, status: 'known', decision: { kind: 'known', at, via: 'check' }, screened: { at, ok: true, bulk: batchId } })

  it('그 기간의 기록을 지운다: 뺀 단어는 새 단어로 돌아가고, 통과 못 한 수준은 다시 권할 수 있다', async () => {
    await db.words.bulkPut([bulk('in1#n', D2, 'fb-in', 'B1'), bulk('in2#n', D2, 'fb-in', 'B1'), bulk('old1#n', D1, 'fb-old', 'A2')])
    await db.batches.bulkPut([
      batch({ id: 'fb-old', at: D1, level: 'A2', words: 1 }),
      batch({ id: 'fb-in', at: D2, level: 'B1', words: 2 }),
      batch({ id: 'fb-fail', at: D2 + 1000, level: 'B2', ok: 15, passed: false, state: 'failed' }),
    ])
    // 통과 못 한 기록이 남아 있으면 같은 근거(그 전에 잰 어휘량)로는 다시 권하지 않는다
    const src = { kind: 'placement' as const, label: '어휘량 재기', at: D1 }
    expect(await fastAllowed('B2', src)).toBe(false)

    expect(await planReset(DAY2, DAY2)).toMatchObject({ batches: 2, knownAgain: 2, compose: 0 })
    await applyReset(DAY2, DAY2)

    expect((await db.batches.toArray()).map((b) => b.id)).toEqual(['fb-old'])
    const back = await db.words.bulkGet(['in1#n', 'in2#n'])
    expect(back.map((w) => w?.status)).toEqual(['new', 'new'])
    expect(back.every((w) => w && !w.screened && !w.decision)).toBe(true)
    // 그 전에 거른 단어와 기록은 그대로
    expect((await db.words.get('old1#n'))?.screened?.bulk).toBe('fb-old')
    expect(await fastAllowed('B2', src)).toBe(true)
  })
})

describe('공부 기록 되돌리기 — 문장 만들기', () => {
  const item = (key: string, stake: GP[], p: Partial<RoundItem> = {}): RoundItem =>
    ({ key, wordId: `${key}#n`, lv: 2, ko: '', en: '', ans: [], given: 0, chips: [], traps: [], slots: [], has: stake, stake, alts: [], kind: 'new', ...p }) as RoundItem
  const miss = (gp: GP): Diff[] => [{ gp, sub: 'x', hard: true }]

  it('그 기간의 기록 줄을 지우고, 약점 수 · 하루 판 수를 남은 기록에 맞춘다', async () => {
    const a = item('a', ['art', 'order'])
    const dict = (key: string) => item(key, ['prep'], { mode: 'dict', lv: 5 })
    const fix = (key: string) => item(key, ['agr'], { mode: 'fix', lv: 3 })
    // 12/8: 새 문장을 틀림 → 그 판 끝에 한 번 더(약점 수에 안 듦) · 듣고 쓰기 하나
    await recordAnswer({ item: a, res: 'miss', diffs: miss('art'), ms: 8000 }, D0)
    await recordAnswer({ item: { ...a, kind: 'again' }, res: 'ok', diffs: [], ms: 5000 }, D0 + 60_000)
    await recordAnswer({ item: dict('x'), res: 'near', diffs: miss('prep'), ms: 20_000 }, D0 + 120_000)
    // 12/9: 상자에서 다시(절반 무게) · 힌트 · 「…도 맞아요」(둘 다 약점 수에 안 듦) · 고치기(절반 무게)와 그 한 번 더
    await recordAnswer({ item: { ...a, kind: 'retry' }, res: 'ok', diffs: [], ms: 5000 }, D1)
    await recordAnswer({ item: item('b', ['tense']), res: 'miss', diffs: miss('tense'), ms: 9000, hint: true }, D1 + 60_000)
    await recordAnswer({ item: item('c', ['num']), res: 'self', diffs: miss('num'), ms: 9000 }, D1 + 120_000)
    await recordAnswer({ item: fix('f'), res: 'miss', diffs: miss('agr'), ms: 12_000 }, D1 + 180_000)
    await recordAnswer({ item: { ...fix('f'), kind: 'again' }, res: 'ok', diffs: [], ms: 6000 }, D1 + 240_000)
    await finishComposeRound([1], false, D1 + 300_000)
    const kept = await loadComposeState()
    expect(kept.gp.art).toMatchObject({ err: expect.any(Number), ok: 0.5 })
    expect(kept.gp.agr?.err).toBe(0.5)
    expect(kept.gp.tense).toBeUndefined()
    expect(kept.gp.num).toBeUndefined()

    // 12/10 (되돌릴 날): 만들기 · 듣고 쓰기 · 고치기를 하나씩 하고 한 판을 끝냄
    await recordAnswer({ item: item('d', ['art', 'prep']), res: 'miss', diffs: miss('art'), ms: 8000 }, D2)
    await recordAnswer({ item: dict('y'), res: 'ok', diffs: [], ms: 15_000 }, D2 + 60_000)
    await recordAnswer({ item: fix('g'), res: 'miss', diffs: miss('agr'), ms: 12_000 }, D2 + 120_000)
    await finishComposeRound([0], false, D2 + 180_000)
    const during = await loadComposeState()
    expect(during.day).toEqual({ d: DAY2, n: 1 })
    expect(during.gp).not.toEqual(kept.gp)

    expect((await planReset(DAY2, DAY2)).compose).toBe(3)
    await applyReset(DAY2, DAY2)

    const log = await getKV<ComposeLogRow[]>(LOG_KEY, [])
    expect(log).toHaveLength(8)
    expect(log.every((r) => r.d < DAY2)).toBe(true)
    const st = await loadComposeState()
    // 약점 수는 12/9 까지의 기록으로 다시 계산한 값 = 12/9 끝의 값 그대로
    expect(st.gp).toEqual(kept.gp)
    expect(st.px?.dict?.gp).toEqual(kept.px?.dict?.gp)
    // 그날의 하루 판 수 · 「오늘 했어요」 표시는 지운다 (둘 다 오늘 날짜일 때만 쓰는 값이라 그 전 값으로 되살리지 않는다)
    expect(st.day).toBeUndefined()
    expect(st.px?.dict?.d).toBeUndefined()
    expect(st.px?.fix?.d).toBeUndefined()
    // 단 · 상자 · 푼 문항 수는 건드리지 않는다
    expect(st.lv).toBe(during.lv)
    expect(st.box).toEqual(during.box)
    expect(st.items).toBe(during.items)
  })

  it('문장 만들기를 안 한 기간이면 아무것도 쓰지 않는다', async () => {
    await recordAnswer({ item: item('a', ['art']), res: 'ok', diffs: [], ms: 5000 }, D1)
    const before = JSON.stringify(await db.kv.toArray())
    expect((await planReset(DAY2, DAY2)).compose).toBe(0)
    await applyReset(DAY2, DAY2)
    const keys = (rows: { key: string }[]) => rows.filter((x) => x.key === 'composeState' || x.key === 'composeLog')
    expect(JSON.stringify(keys(await db.kv.toArray()))).toBe(JSON.stringify(keys(JSON.parse(before))))
  })
})

describe('공부 기록 되돌리기 — 다른 품사 한 번 묻기 (12/24 QA)', () => {
  const card = (id: string, wordId: string, sense?: number) =>
    ({ id, wordId, skill: sense === undefined ? 'meaning' : 'sense', ...(sense === undefined ? {} : { sense }), unlocked: 1, due: D2, fsrs: { state: 2, reps: 3, lapses: 0, stability: 9, difficulty: 5, dueAt: new Date(D2), lastReviewAt: new Date(D1), scheduledDays: 1, learningStep: 0 } }) as never
  const charge = (posAsk: { k: string; at: number; ok: boolean; okAt?: number }[]) =>
    word({ id: 'charge#n', lemma: 'charge', ko: '요금', status: 'learning', introducedAt: D0, moreSenses: [{ ko: '청구하다', pos: 'v' }, { ko: '돌격', pos: 'n' }], posAsk })

  it('그 기간에 모른다고 답해 만든 「다른 뜻」 카드와 하루 몫을 같이 지운다', async () => {
    await db.words.put(charge([{ k: 's:청구하다', at: D2, ok: false }]))
    await db.cards.bulkPut([card('charge#n|meaning', 'charge#n'), card('charge#n|sense0', 'charge#n', 0)])
    await setKV('posAskDay', { day: DAY2, n: 3 })
    await applyReset(DAY2, DAY2)
    expect((await db.words.get('charge#n'))?.posAsk).toBeUndefined()
    expect((await db.cards.toArray()).map((c) => c.id)).toEqual(['charge#n|meaning'])
    expect(await getKV('posAskDay', 'x')).toBeNull()
  })

  it('그 기간 밖에서 복습한 카드와 그 전에 물은 기록, 다른 날의 하루 몫은 그대로 둔다', async () => {
    await db.words.put(charge([{ k: 's:돌격', at: D1, ok: false }, { k: 's:청구하다', at: D2, ok: false }]))
    await db.cards.bulkPut([card('charge#n|meaning', 'charge#n'), card('charge#n|sense0', 'charge#n', 0), card('charge#n|sense1', 'charge#n', 1)])
    // 12/10 에 만든 카드를 12/11 에 한 번 복습했다
    await db.logs.add({ cardId: 'charge#n|sense0', wordId: 'charge#n', skill: 'sense', at: D2 + 86_400_000, rating: 3, correct: true, ms: 2000 } as never)
    await setKV('posAskDay', { day: '2026-12-11', n: 1 })
    await applyReset(DAY2, DAY2)
    expect((await db.words.get('charge#n'))?.posAsk).toEqual([{ k: 's:돌격', at: D1, ok: false }])
    expect((await db.cards.toArray()).map((c) => c.id).sort()).toEqual(['charge#n|meaning', 'charge#n|sense0', 'charge#n|sense1'])
    expect(await getKV('posAskDay', null)).toEqual({ day: '2026-12-11', n: 1 })
  })

  const senseLog = (at: number) => db.logs.add({ cardId: 'charge#n|sense0', wordId: 'charge#n', skill: 'sense', at, rating: 3, correct: true, ms: 2000 } as never)

  it('그 기간에 물어서 만든 카드가 그 기간 안에 자리 잡았어도 같이 지운다 (12/25 검토)', async () => {
    // 12/9 에 몰라서 카드를 만들었고 12/10 에 자리 잡았다. 이틀을 다 되돌린다
    await db.words.put(charge([{ k: 's:청구하다', at: D1, ok: true, okAt: D2 }]))
    await db.cards.bulkPut([card('charge#n|meaning', 'charge#n'), card('charge#n|sense0', 'charge#n', 0)])
    await senseLog(D2)
    await applyReset('2026-12-09', DAY2)
    expect((await db.words.get('charge#n'))?.posAsk).toBeUndefined()
    expect((await db.cards.toArray()).map((c) => c.id)).toEqual(['charge#n|meaning'])
  })

  it('그 전에 물었고 그 기간에 자리 잡은 뜻은 「아는 뜻」만 없던 일로 하고 카드는 둔다', async () => {
    await db.words.put(charge([{ k: 's:청구하다', at: D1, ok: true, okAt: D2 }, { k: 's:돌격', at: D2, ok: true }]))
    await db.cards.bulkPut([card('charge#n|meaning', 'charge#n'), card('charge#n|sense0', 'charge#n', 0)])
    await senseLog(D2)
    await applyReset(DAY2, DAY2)
    // 12/10 에 「안다」고 답한 「돌격」 기록은 지워지고, 「청구하다」는 12/9 에 물은 기록(모름)으로 돌아간다
    expect((await db.words.get('charge#n'))?.posAsk).toEqual([{ k: 's:청구하다', at: D1, ok: false }])
    expect((await db.cards.toArray()).map((c) => c.id).sort()).toEqual(['charge#n|meaning', 'charge#n|sense0'])
  })

  it('물은 적 없이 직접 만든 카드는 그 기간에 자리 잡았어도 지우지 않는다', async () => {
    await db.words.put(charge([{ k: 's:청구하다', at: D2, ok: true }]))
    await db.cards.bulkPut([card('charge#n|meaning', 'charge#n'), card('charge#n|sense0', 'charge#n', 0)])
    await senseLog(D2)
    await applyReset(DAY2, DAY2)
    expect((await db.words.get('charge#n'))?.posAsk).toBeUndefined()
    expect((await db.cards.toArray()).map((c) => c.id).sort()).toEqual(['charge#n|meaning', 'charge#n|sense0'])
  })
})

describe('공부 기록 되돌리기: 알리는 수, 헷갈린 뜻, 최고 연속 (12/25)', () => {
  const log = (wordId: string, at: number) => ({ cardId: `${wordId}|meaning`, wordId, skill: 'meaning', at, rating: 3, correct: true, ms: 2000 }) as never

  it('새 단어로 돌아가는 단어는 그 뒤에 한 답도 지울 수에 넣는다', async () => {
    await db.words.bulkPut([word({ id: 'new#n', status: 'learning', introducedAt: D2 }), word({ id: 'old#n', status: 'learning', introducedAt: D0 })])
    await db.logs.bulkAdd([log('new#n', D2), log('new#n', D2 + 86_400_000), log('old#n', D0), log('old#n', D2), log('old#n', D2 + 86_400_000)])
    const before = await db.logs.count()
    const plan = await planReset(DAY2, DAY2)
    expect(plan.logs).toBe(3)
    await applyReset(DAY2, DAY2)
    expect(before - (await db.logs.count())).toBe(plan.logs)
  })

  it('헷갈린 뜻은 그 기간의 것과 새 단어로 돌아간 단어의 것만 지운다', async () => {
    await db.words.bulkPut([word({ id: 'new#n', status: 'learning', introducedAt: D2 }), word({ id: 'old#n', status: 'learning', introducedAt: D0 })])
    const mix = (wordId: string, at: number) => ({ wordId, ko: '다른 뜻', at, src: 'check' })
    await setKV('meaningMix', [mix('old#n', D1), mix('old#n', D2), mix('new#n', D2 + 86_400_000)])
    await applyReset(DAY2, DAY2)
    expect(await getKV('meaningMix', [])).toEqual([mix('old#n', D1)])
  })

  it('실험실 「연속 기록 다시 짜기」를 켰으면 10장 푼 날도 최고 연속에 든다', async () => {
    const day = (cards: number, done: boolean) => ({ cards, correct: cards, newWords: 0, done })
    const days = { '2026-12-07': day(20, true), '2026-12-08': day(12, false), '2026-12-09': day(20, true), [DAY2]: day(20, true) }
    try {
      setLab({ lab: { streak: true } })
      await setKV('days', days)
      await applyReset(DAY2, DAY2)
      expect(await getKV('bestStreak', 0)).toBe(3)
      setLab({ lab: {} })
      await setKV('days', days)
      await applyReset(DAY2, DAY2)
      expect(await getKV('bestStreak', 0)).toBe(1)
    } finally {
      setLab({ lab: {} })
    }
  })
})

describe('공부 기록 되돌리기: 출석 (12/28)', () => {
  it('앱만 열고 공부하지 않은 날을 되돌려도 그날 출석을 다시 세지 않는다', async () => {
    await setKV('attendance', { count: 6, last: DAY2 })
    await applyReset(DAY2, DAY2)
    expect(await getKV('attendance', null)).toEqual({ count: 6, last: DAY2 })
  })
  it('공부한 날이면 출석도 하나 빼고, 그날 다시 셀 수 있다', async () => {
    await setKV('days', { [DAY2]: { cards: 5, correct: 5, newWords: 0, done: true } })
    await setKV('attendance', { count: 6, last: DAY2 })
    await applyReset(DAY2, DAY2)
    expect(await getKV('attendance', null)).toMatchObject({ count: 5, last: '' })
  })
})

it('「다시 걸러 볼까요?」를 넘긴 수는 되돌린 뒤 남은 확인 수까지만 낮춘다 (12/28)', async () => {
  const w = (id: string, level: Level, at: number) => word({ id, level, status: 'known', decision: { kind: 'known', at: D0, via: 'check', check: { at, ok: true } }, screened: { at: D0, ok: true, bulk: 'fb' } })
  await db.words.bulkPut([w('x1#n', 'A1', D1), w('x2#n', 'A1', D1)])
  await setKV('bulkWatchDismiss', { A1: 2, A2: 12 })
  await applyReset(DAY2, DAY2)
  expect(await getKV('bulkWatchDismiss', null)).toEqual({ A1: 2, A2: 0 })
})

it('확인을 통과한 뒤 졸업 전에 틀린 「알아요」 단어는 되돌려도 배우는 단어로 다시 센다 (12/28 검토)', async () => {
  const at = (d: number) => new Date(`2026-12-${String(d).padStart(2, '0')}T10:00:00`).getTime()
  const t0 = at(1)
  await db.words.put(word({ id: 'a#n', status: 'learning', introducedAt: at(5), decision: { kind: 'known', at: t0, via: 'intro', check: { at: at(4), ok: true }, recheck: { at: at(5), ok: false } } }))
  await db.cards.put({ id: 'a#n|meaning', wordId: 'a#n', skill: 'meaning', unlocked: 1, due: D2, fsrs: { state: 2, reps: 5, lapses: 1, stability: 9, difficulty: 5, dueAt: new Date(D2), lastReviewAt: new Date(D2), scheduledDays: 3, learningStep: 0 } } as never)
  // 겨우, 틀림, 알았음, 알았음, 그리고 되돌릴 날의 알았음
  for (const [d, rating] of [[4, 2], [5, 1], [6, 3], [8, 3], [10, 3]])
    await db.logs.add({ cardId: 'a#n|meaning', wordId: 'a#n', skill: 'meaning', at: at(d), rating, correct: rating > 1, ms: 2000 } as never)
  await applyReset(DAY2, DAY2)
  const c = (await db.cards.get('a#n|meaning'))!
  expect(c.grad).toBeUndefined()
  expect(c.fsrs.stability).toBeLessThan(30)
  expect((await db.words.get('a#n'))!).toMatchObject({ status: 'learning', decision: { check: { ok: true }, recheck: { ok: false } } })
})

it('그 기간에 배우고 나서 「빼기」 한 단어는 되돌려도 뺀 채로 둔다 (12/28)', async () => {
  await db.words.bulkPut([
    word({ id: 'out#n', status: 'suspended', suspendedFrom: 'learning', introducedAt: D2 }),
    word({ id: 'in#n', status: 'learning', introducedAt: D2 }),
  ])
  for (const id of ['out#n', 'in#n']) {
    await db.cards.put({ id: `${id}|meaning`, wordId: id, skill: 'meaning', unlocked: 1, due: D2, fsrs: { state: 1, reps: 1, lapses: 0, stability: 1, difficulty: 5, dueAt: new Date(D2), lastReviewAt: new Date(D2), scheduledDays: 0, learningStep: 0 } } as never)
    await db.logs.add({ cardId: `${id}|meaning`, wordId: id, skill: 'meaning', at: D2, rating: 3, correct: true, ms: 2000 } as never)
  }
  expect((await planReset(DAY2, DAY2)).newAgain).toBe(1)
  await applyReset(DAY2, DAY2)
  expect(await db.words.get('out#n')).toMatchObject({ status: 'suspended', suspendedFrom: 'new' })
  expect((await db.words.get('in#n'))!.status).toBe('new')
  expect(await db.cards.count()).toBe(0)
})
