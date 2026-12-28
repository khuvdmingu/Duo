import 'fake-indexeddb/auto'
import { beforeAll, describe, expect, it } from 'vitest'
import { db, getKV } from '@/db/db'
import type { CardRow } from '@/data/types'
import { schedulerPromise } from '@/srs/scheduler'
import { appWordsForTest } from './testdata'
import { gradeFix, gradeToks, gradeWrite } from './grade'
import { ZERO } from './items'
import { buildComposeRound, buildPracticeRound, finishPracticeRound, LOG_KEY, recordAnswer, STATE_KEY, type ComposeLogRow } from './round'
import type { ComposeState } from './skill'
import * as T from './tuning'

/*
 * 연습 꼴 (12/12, docs/handoff/sentence-plus.md 2장 약속): 듣고 쓰기 · 고치기 · 빠르게 다시를 한 판씩 해도
 * 카드 · 답 기록(db.logs) · 복습 날짜가 그대로고, 만들기의 단 · 상자 · 하루 판 수 · 최근 문장도 그대로다.
 */
const DAY = 86_400_000
const NOW = new Date('2026-12-12T09:00:00').getTime()
const all = appWordsForTest()
const pool = all.filter((w) => (w.level === 'B1' || w.level === 'B2') && w.examples.some((e) => e.ko) && (w.collocations?.length ?? 0) > 0).slice(0, 120) // 60개면 판을 무작위로 뽑다가 가끔 한 문항이 모자랐다

beforeAll(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
  const sched = await schedulerPromise
  await db.words.bulkPut(all.map((w) => ({ ...w, status: pool.includes(w) ? 'learning' : 'new' })))
  const cards: CardRow[] = pool.map((w) => {
    const f = sched.newCard({ now: new Date(NOW - 20 * DAY) })
    return { id: `${w.id}|meaning`, wordId: w.id, skill: 'meaning', unlocked: 1, due: NOW + 5 * DAY, fsrs: { ...f, stability: 12, reps: 3, lastReviewAt: new Date(NOW - 6 * DAY), dueAt: new Date(NOW + 5 * DAY) } }
  })
  await db.cards.bulkPut(cards)
})

describe('연습 꼴 한 판 — 약속', () => {
  it('카드 · 답 기록은 그대로, 만들기의 단 · 상자 · 하루 판 수 · 최근 문장도 그대로', async () => {
    const cardsBefore = JSON.stringify(await db.cards.toArray())
    const logsBefore = await db.logs.count()

    const dict = await buildPracticeRound('dict', 0, NOW)
    expect(dict.blocked).toBeUndefined()
    expect(dict.mode).toBe('dict')
    expect(dict.band).toBe(T.DICT_START_BAND)
    expect(dict.items.length).toBe(T.DICT_SIZE)
    for (const [i, it] of dict.items.entries()) {
      const g = gradeWrite(it, it.en, dict.lex!, it.raw ?? it.en)
      expect(g.res).toBe('ok')
      await recordAnswer({ item: it, res: g.res, diffs: g.diffs, ms: 25_000, plays: 2 }, NOW + i * 30_000)
    }
    await finishPracticeRound('dict', NOW + 200_000)

    const fix = await buildPracticeRound('fix', 0, NOW + 300_000)
    expect(fix.items.length).toBe(T.FIX_SIZE)
    // 듣고 쓰기에서 낸 문장은 고치기에 안 나온다
    for (const x of fix.items) expect(dict.items.map((y) => y.key)).not.toContain(x.key)
    for (const [i, it] of fix.items.entries()) {
      const f = it.fix!
      const g = i === 0 ? gradeFix(it, true, f.wrong === ZERO ? ZERO : f.wrong, fix.lex!) : gradeFix(it, true, f.how === 'pick' ? (f.right === ZERO ? ZERO : it.ans[f.at].k) : f.right, fix.lex!)
      expect(g.res).toBe(i === 0 ? 'miss' : 'ok')
      await recordAnswer({ item: it, res: g.res, diffs: g.diffs, ms: 12_000 }, NOW + 300_000 + i * 15_000)
    }
    await finishPracticeRound('fix', NOW + 500_000)

    expect(JSON.stringify(await db.cards.toArray())).toBe(cardsBefore)
    expect(await db.logs.count()).toBe(logsBefore)

    const st = await getKV<ComposeState>(STATE_KEY, {} as ComposeState)
    expect(st.lv).toBe(T.START_LV)
    expect(st.box).toEqual({})
    expect(st.seen).toEqual([])
    expect(st.day).toBeUndefined()
    expect(st.rounds).toBeUndefined()
    expect(st.items).toBeUndefined()
    expect(st.px!.dict).toMatchObject({ n: T.DICT_SIZE, rounds: 1, band: T.DICT_START_BAND + 1 })
    expect(st.px!.fix).toMatchObject({ n: T.FIX_SIZE, rounds: 1 })
    expect(st.pseen!.length).toBe(T.DICT_SIZE + T.FIX_SIZE)
    // 고치기에서 틀린 지점만 만들기 약점 모델에 절반 무게로 들어간다
    const g0 = fix.items[0].fix!.gp
    expect(st.gp[g0]!.err).toBeCloseTo(T.FIX_WEIGHT, 1)

    const log = await getKV<ComposeLogRow[]>(LOG_KEY, [])
    expect(log.length).toBe(T.DICT_SIZE + T.FIX_SIZE)
    expect(log.filter((r) => r.m === 'dict').every((r) => r.plays === 2 && r.lv === 5)).toBe(true)
    expect(log.filter((r) => r.m === 'fix').length).toBe(T.FIX_SIZE)

    // 그 판 끝에 한 번 더 낸 문항(again)은 기록 줄만 남고 셈은 그대로
    const before = JSON.stringify(await getKV<ComposeState>(STATE_KEY, {} as ComposeState))
    await recordAnswer({ item: { ...fix.items[0], kind: 'again' }, res: 'ok', diffs: [], ms: 5000 }, NOW + 550_000)
    expect(JSON.stringify(await getKV<ComposeState>(STATE_KEY, {} as ComposeState))).toBe(before)
    expect((await getKV<ComposeLogRow[]>(LOG_KEY, [])).filter((r) => r.retry && r.m === 'fix').length).toBe(1)

    // 만들기 판은 연습 꼴에서 낸 문장을 건너뛴다
    const make = await buildComposeRound(0, NOW + 600_000)
    expect(make.items.length).toBe(T.ROUND_SIZE)
    for (const x of make.items.filter((y) => !y.colloc)) expect(st.pseen).not.toContain(x.key)
  })

  it('빠르게 다시: 맞힌 문장이 쌓이기 전엔 막히고, 쌓이면 그 문장으로 한 판 — 만들기 상태는 그대로', async () => {
    const HOUR = 3_600_000
    const none = await buildPracticeRound('fast', 0, NOW)
    expect(none.items).toEqual([])
    expect(none.fastShort).toEqual({ have: 0, need: T.FAST_MIN })

    // 만들기 두 판을 두 시간 전에 다 맞힌 것으로
    const made: string[] = []
    for (let r = 0; r < 2; r++) {
      const round = await buildComposeRound(0, NOW - 2 * HOUR + r * 600_000)
      for (const [i, it] of round.items.entries()) {
        const g = gradeToks(it, it.ans, round.lex!)
        await recordAnswer({ item: it, res: g.res, diffs: g.diffs, ms: 9000 }, NOW - 2 * HOUR + r * 600_000 + i * 10_000)
        if (!it.colloc) made.push(it.key)
      }
    }
    const before = await getKV<ComposeState>(STATE_KEY, {} as ComposeState)

    const fast = await buildPracticeRound('fast', 0, NOW)
    expect(fast.fastShort).toBeUndefined()
    expect(fast.mode).toBe('fast')
    expect(fast.band).toBe(T.FAST_START_BAND)
    expect(fast.items.length).toBe(T.FAST_SIZE)
    for (const x of fast.items) expect(made).toContain(x.key)
    for (const [i, it] of fast.items.entries()) await recordAnswer({ item: it, res: 'ok', diffs: [], ms: 7000, over: i === 0 }, NOW + i * 8000)
    await finishPracticeRound('fast', NOW + 100_000)

    const st = await getKV<ComposeState>(STATE_KEY, {} as ComposeState)
    expect(st.lv).toBe(before.lv)
    expect(st.seen).toEqual(before.seen)
    expect(st.box).toEqual(before.box)
    expect(st.gp).toEqual(before.gp)
    expect(st.pseen).toEqual(before.pseen)
    expect(st.day).toEqual(before.day)
    expect(st.px!.fast).toMatchObject({ n: T.FAST_SIZE, rounds: 1 })
    const log = await getKV<ComposeLogRow[]>(LOG_KEY, [])
    expect(log.filter((r) => r.m === 'fast').length).toBe(T.FAST_SIZE)
    expect(log.filter((r) => r.m === 'fast' && r.over).length).toBe(1)

    // 다시 만들면 지난번 걸린 시간이 붙는다
    const again = await buildPracticeRound('fast', 0, NOW + 200_000)
    expect(again.items.some((x) => x.prevMs === 7000)).toBe(true)
  })
})

describe('이어서 여러 판 (12/28)', () => {
  it('문장을 다 돌아도 막히지 않고 오래전에 낸 문장부터 다시 낸다', async () => {
    await db.kv.clear()
    const rounds: string[][] = []
    for (let r = 0; r < 20; r++) {
      const at = NOW + r * DAY
      const b = await buildPracticeRound('dict', 0, at)
      rounds.push(b.items.map((x) => x.key))
      for (const [i, item] of b.items.entries()) await recordAnswer({ item, res: 'ok', diffs: [], ms: 9000, plays: 1 }, at + i * 9000)
      await finishPracticeRound('dict', at + 100_000)
    }
    // 예전엔 120단어로 열 판이면 「낼 문장이 없어요」였다
    for (const r of rounds) expect(r.length).toBeGreaterThanOrEqual(T.DICT_SIZE / 2)
    // 바로 앞 판의 문장은 되풀이하지 않는다
    for (let r = 1; r < rounds.length; r++) for (const k of rounds[r]) expect(rounds[r - 1]).not.toContain(k)
  }, 30_000)
})
