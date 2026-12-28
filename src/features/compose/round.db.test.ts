import 'fake-indexeddb/auto'
import { beforeAll, describe, expect, it } from 'vitest'
import { db, getKV, setKV } from '@/db/db'
import type { CardRow, LogRow } from '@/data/types'
import { schedulerPromise } from '@/srs/scheduler'
import { appWordsForTest } from './testdata'
import { buildLexicon } from './tokens'
import { gradeToks } from './grade'
import { buildComposeRound, finishComposeRound, lockedRun, LOG_KEY, recordAnswer, STATE_KEY, type ComposeLogRow } from './round'
import type { ComposeState } from './skill'

/*
 * 1단계 약속 (문서 8.1 · 13장 끝): 문장 만들기를 한 판 해도 카드 · 답 기록(db.logs) · 복습 날짜가 그대로고,
 * 쓰는 곳은 KV 두 칸(composeState · composeLog)과 해석 연습 최근 목록뿐이다.
 */
const DAY = 86_400_000
const NOW = new Date('2026-12-11T09:00:00').getTime()
const all = appWordsForTest()
const pool = all.filter((w) => (w.level === 'B1' || w.level === 'B2') && w.examples.some((e) => e.ko) && (w.collocations?.length ?? 0) > 0).slice(0, 60)

beforeAll(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
  const sched = await schedulerPromise
  await db.words.bulkPut(all.map((w) => ({ ...w, status: pool.includes(w) ? 'learning' : 'new' })))
  const cards: CardRow[] = pool.map((w) => {
    const f = sched.newCard({ now: new Date(NOW - 20 * DAY) })
    return { id: `${w.id}|meaning`, wordId: w.id, skill: 'meaning', unlocked: 1, due: NOW + 5 * DAY, fsrs: { ...f, stability: 12, reps: 3, lastReviewAt: new Date(NOW - 6 * DAY), dueAt: new Date(NOW + 5 * DAY) } }
  })
  await db.cards.bulkPut(cards)
  const logs: LogRow[] = pool.slice(0, 20).map((w, i) => ({ cardId: `${w.id}|meaning`, wordId: w.id, skill: 'meaning', at: NOW - (i + 1) * 3600_000, rating: 3, correct: true, ms: 2500 }))
  await db.logs.bulkAdd(logs)
})

describe('문장 만들기 한 판 — 1단계 약속', () => {
  it('카드 · 답 기록 · 복습 날짜는 그대로, KV 두 칸만 쓴다', async () => {
    const cardsBefore = JSON.stringify(await db.cards.toArray())
    const logsBefore = JSON.stringify(await db.logs.toArray())
    const kvBefore = new Set((await db.kv.toArray()).map((x) => x.key))

    const round = await buildComposeRound(0, NOW)
    expect(round.blocked).toBeUndefined()
    expect(round.items.length).toBe(8)
    const lex = buildLexicon(await db.words.toArray())
    const scores: number[] = []
    for (const [i, it] of round.items.entries()) {
      const g = gradeToks(it, it.ans, lex)
      expect(g.res).toBe('ok')
      await recordAnswer({ item: it, res: g.res, diffs: g.diffs, ms: 6000, hint: i === 0 }, NOW + i * 10_000)
      scores.push(1)
    }
    await finishComposeRound(scores, false, NOW + 100_000)

    expect(JSON.stringify(await db.cards.toArray())).toBe(cardsBefore)
    expect(JSON.stringify(await db.logs.toArray())).toBe(logsBefore)
    // modelSnap 은 문장을 고를 때 쓴 실력 계산의 결과다 (srs/model.ts, 12/28). 문장 만들기의 기록이 아니다
    const kvAfter = (await db.kv.toArray()).map((x) => x.key).filter((k) => !kvBefore.has(k) && k !== 'modelSnap')
    expect(kvAfter.sort()).toEqual(['composeLog', 'composeState', 'translateRecent'].filter((k) => !kvBefore.has(k)).sort())

    const st = await getKV<ComposeState>(STATE_KEY, {} as ComposeState)
    expect(st.items).toBe(8)
    expect(st.rounds).toBe(1)
    expect(st.seen).toHaveLength(8)
    // 첫 판 8개 다 맞힘 → 바로 L3
    expect(st.lv).toBe(3)
    const log = await getKV<ComposeLogRow[]>(LOG_KEY, [])
    expect(log).toHaveLength(8)
    expect(log[0].hint).toBe(true)
    // 덩어리(L0)가 아닌 문장은 해석 연습 최근 목록에도 들어간다
    const tr = await getKV<string[]>('translateRecent', [])
    expect(round.items.filter((x) => !x.colloc).every((x) => tr.includes(x.key))).toBe(true)
  })

  it('힌트를 쓴 문항은 약점 수에 안 든다', async () => {
    await setKV(STATE_KEY, { v: 1, lv: 2, l5: false, gp: {}, recent: {}, pace: {}, box: {}, seen: [] })
    const round = await buildComposeRound(0, NOW)
    const it = round.items[3]
    await recordAnswer({ item: it, res: 'miss', diffs: [{ gp: 'order', sub: 'move', hard: true }], ms: 9000, hint: true }, NOW)
    expect((await getKV<ComposeState>(STATE_KEY, {} as ComposeState)).gp).toEqual({})
    await recordAnswer({ item: it, res: 'miss', diffs: [{ gp: 'order', sub: 'move', hard: true }], ms: 9000 }, NOW)
    const st = await getKV<ComposeState>(STATE_KEY, {} as ComposeState)
    expect(st.gp.order?.err).toBe(1)
    // 틀린 새 문장은 상자 0 (다음 날)
    expect(st.box[it.key]).toEqual({ b: 0, due: '2026-12-12', lv: it.lv })
  })

  it('직접 쓰기(L5): 켜면 L5 판, 「내 문장도 맞아요」(self)는 약점 · 단 · 상자에서 빠지고 쓴 문장만 남는다 (결정 ④)', async () => {
    const base: ComposeState = { v: 1, lv: 4, l5: true, gp: {}, recent: { 5: [1, 1] }, pace: {}, box: {}, seen: [], askL5: 'asked' }
    await setKV(STATE_KEY, base)
    await setKV(LOG_KEY, [])
    const round = await buildComposeRound(0, NOW)
    expect(round.lv).toBe(5)
    const writes = round.items.filter((x) => x.lv === 5)
    expect(writes.length).toBeGreaterThan(0)
    // L5 문항은 조각 · 칸이 없고 원문(대괄호)을 든다
    expect(writes.every((x) => !x.chips.length && !x.slots.length && x.raw?.includes('['))).toBe(true)
    const it = writes[0]
    await recordAnswer({ item: it, res: 'self', diffs: [{ gp: 'order', sub: 'move', hard: true }], ms: 40_000, typed: 'my own sentence' }, NOW)
    const st = await getKV<ComposeState>(STATE_KEY, {} as ComposeState)
    expect(st.gp).toEqual({})
    expect(st.recent[5]).toEqual([1, 1])
    expect(st.lv).toBe(4)
    expect(st.box[it.key]).toBeUndefined()
    const log = await getKV<ComposeLogRow[]>(LOG_KEY, [])
    expect(log.at(-1)).toMatchObject({ res: 'self', lv: 5, typed: 'my own sentence' })
    // 같은 문항을 진짜로 틀리면 그때는 센다
    await recordAnswer({ item: it, res: 'miss', diffs: [{ gp: 'order', sub: 'move', hard: true }], ms: 40_000, typed: 'wrong' }, NOW)
    const st2 = await getKV<ComposeState>(STATE_KEY, {} as ComposeState)
    expect(st2.gp.order?.err).toBe(1)
    expect(st2.recent[5]).toEqual([1, 1, 0])
    // L5 는 지금 단(L4)이 아니라 단은 안 움직인다
    expect(st2.lv).toBe(4)
    expect(st2.box[it.key]?.lv).toBe(5)
  })

  it('「다음」을 빠르게 두 번 눌러도 같은 문항은 한 번만 남는다 (12/12 QA N1)', async () => {
    await setKV(STATE_KEY, { v: 1, lv: 2, l5: false, gp: {}, recent: {}, pace: {}, box: {}, seen: [] })
    await setKV(LOG_KEY, [])
    const round = await buildComposeRound(0, NOW)
    const it = round.items[2]
    // 화면의 answer 와 같은 꼴: 자물쇠 안에서 기록한다. 둘째 누름은 첫 기록이 끝나기 전에 들어온다
    const busy = { current: false }
    const press = () =>
      lockedRun(busy, async () => {
        await recordAnswer({ item: it, res: 'ok', diffs: [], ms: 5000 }, NOW)
      })
    await Promise.all([press(), press()])
    expect(await getKV<ComposeLogRow[]>(LOG_KEY, [])).toHaveLength(1)
    expect((await getKV<ComposeState>(STATE_KEY, {} as ComposeState)).items).toBe(1)
    // 다음 문항이 그려지면 화면이 자물쇠를 푼다 → 그 뒤 누름은 다시 받는다
    busy.current = false
    await press()
    expect(await getKV<ComposeLogRow[]>(LOG_KEY, [])).toHaveLength(2)
    // 기록이 실패하면 바로 풀린다 (다시 누를 수 있게)
    busy.current = false
    await expect(lockedRun(busy, () => Promise.reject(new Error('저장 실패')))).rejects.toThrow('저장 실패')
    expect(busy.current).toBe(false)
  })

  it('배운 단어가 30개 밑이면 막는다', async () => {
    await db.cards.where('wordId').anyOf(pool.slice(10).map((w) => w.id)).modify({ unlocked: 0 })
    const r = await buildComposeRound(0, NOW)
    expect(r.blocked).toEqual({ learned: 10, need: 30 })
    expect(r.items).toEqual([])
  })
})
