import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, getKV, setKV } from '@/db/db'
import type { CardRow, Word } from '@/data/types'
import { DEEP_REVIEWS_PER_DAY, deepOpenNow, deepStage, forgetDeep, senseModeOf, takeDeepNews } from './depth'
import { askMade, senseKey } from './pos'
import { findPosAsk } from './posAsk'
import { RETENTION, schedulerFor, schedulerPromise } from './scheduler'
import { loadStats } from '@/features/stats/stats'
import { chooseRiddle, riddleable } from '@/fun/riddle'
import { computeGoalForecast } from './forecast'
import { buildQueue, dueCounts, selectDue, toggleSenseCard } from './session'
import { log, settings, word } from './testkit'

/*
 * 대표 뜻 먼저 (12/31): 나머지 뜻을 배우는 때가 언제 열리는지, 그 전에는 물어서 생긴 「다른 뜻」 카드가 쉬는지
 */
const NOW = new Date('2026-12-31T10:00:00').getTime()
const DAY = 86_400_000

const reviewed = (stability: number, reps: number, last: number, due: number) =>
  ({ state: 2, reps, lapses: 0, stability, difficulty: 5, dueAt: new Date(due), lastReviewAt: new Date(last), scheduledDays: Math.round((due - last) / DAY), learningStep: 0, stabilityFast: 1, scheduleStatus: 'review' }) as never

const senseCard = (wordId: string, sense: number, due = NOW - 1000): CardRow => ({ id: `${wordId}|sense${sense}`, wordId, skill: 'sense', sense, unlocked: 1, due, fsrs: reviewed(3, 2, due - 3 * DAY, due) })

/** 목표 수준 단어 n 개 가운데 known 개를 「알아요」로 뺀 상태 */
const fill = async (n: number, known: number): Promise<Word[]> => {
  const ws = Array.from({ length: n }, (_, i) => word({ lemma: `fill${i}`, status: i < known ? 'known' : 'new' }))
  await db.words.bulkPut(ws)
  return ws
}

/** 물었을 때 몰라서 카드가 생긴 단어 */
const askedWord = (lemma: string): Word => word({ lemma, status: 'learning', ko: '요금', moreSenses: [{ ko: '청구하다', pos: 'v' }], posAsk: [{ k: senseKey('청구하다'), at: NOW - 5 * DAY, ok: false }] })
/** 직접 「+ 이 뜻도 외우기」를 누른 단어 */
const manualWord = (lemma: string): Word => word({ lemma, status: 'learning', ko: '수도', moreSenses: [{ ko: '자본' }] })

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
  forgetDeep()
})

describe('설정 읽기', () => {
  it('새 설정이 없으면 옛 「다른 품사 물어보기」를 따른다', () => {
    expect(senseModeOf({})).toBe('goal')
    expect(senseModeOf({ posAsk: false })).toBe('off')
    expect(senseModeOf({ posAsk: false, senseMode: 'now' })).toBe('now')
  })
  it('「다른 뜻」 카드는 대표 뜻보다 느슨하게 복습한다', async () => {
    expect(RETENTION.sense).toBe(0.8)
    expect(await schedulerFor('sense')).not.toBe(await schedulerPromise)
    expect(await schedulerFor('sense')).toBe(await schedulerFor('spelling'))
  })
})

describe('나머지 뜻을 배우는 때', () => {
  it('목표 진도를 채우면 열리고, 한 번 열리면 닫히지 않는다', async () => {
    const ws = await fill(10, 7)
    const s = settings({ goalRatio: 0.8 })
    expect(await deepStage(s, NOW)).toEqual({ mode: 'goal', open: false })
    expect(deepOpenNow()).toBe(false)
    await db.words.update(ws[7].id, { status: 'known' })
    // 닫혀 있다는 결과는 잠깐 기억한다 (복습을 고를 때마다 단어 전체를 읽지 않게)
    expect((await deepStage(s, NOW + 60_000)).open).toBe(false)
    expect(await deepStage(s, NOW + 6 * 60_000)).toEqual({ mode: 'goal', open: true })
    expect(await getKV<number>('deepOpenAt', 0)).toBe(NOW + 6 * 60_000)
    expect(deepOpenNow()).toBe(true)
    // 「아는 단어」가 다시 줄어도 그대로 열려 있다
    await db.words.bulkPut(ws.map((w) => ({ ...w, status: 'new' as const })))
    forgetDeep()
    expect(await deepStage(s, NOW + DAY)).toEqual({ mode: 'goal', open: true })
  })
  it('홈이 복습 수를 세다가 먼저 열어도, 학습 화면이 한 번 알린다', async () => {
    await fill(10, 9)
    // 복습일이 지난 쉬는 카드가 있으면 selectDue 가 단계를 본다
    const w = askedWord('charge')
    await db.words.put(w)
    await db.cards.put(senseCard(w.id, 0))
    expect(await takeDeepNews()).toBe(false)
    await dueCounts(NOW)
    expect(await getKV<number>('deepOpenAt', 0)).toBe(NOW)
    expect(await takeDeepNews()).toBe(true)
    expect(await takeDeepNews()).toBe(false)
    // 그날을 되돌려 닫힌 뒤 다시 열리면 다시 알린다
    await setKV('deepOpenAt', 0)
    forgetDeep()
    expect(await takeDeepNews()).toBe(false)
    await dueCounts(NOW + DAY)
    expect(await takeDeepNews()).toBe(true)
  })
  it('목표 수준에 안 배운 단어가 남지 않아도 열린다', async () => {
    await db.words.bulkPut(Array.from({ length: 5 }, (_, i) => word({ lemma: `l${i}`, status: 'learning' })))
    expect((await deepStage(settings(), NOW)).open).toBe(true)
  })
  it('단어가 없으면 열지 않는다', async () => {
    expect((await deepStage(settings(), NOW)).open).toBe(false)
  })
  it('「지금부터」는 바로 열고, 「끄기」는 목표를 채워도 닫아 둔다', async () => {
    await fill(10, 0)
    expect(await deepStage(settings({ senseMode: 'now' }), NOW)).toEqual({ mode: 'now', open: true })
    await fill(10, 10)
    expect(await deepStage(settings({ senseMode: 'off' }), NOW)).toEqual({ mode: 'off', open: false })
    // 켜고 끄는 것은 「열린 날」을 남기지 않는다
    expect(await getKV<number>('deepOpenAt', 0)).toBe(0)
  })
})

describe('복습 고르기', () => {
  it('목표 전에는 물어서 생긴 카드가 쉬고, 직접 고른 뜻은 그대로 나온다', async () => {
    await fill(10, 0)
    const [a, m] = [askedWord('charge'), manualWord('capital')]
    await db.words.bulkPut([a, m])
    await db.cards.bulkPut([senseCard(a.id, 0), senseCard(m.id, 0)])
    expect(askMade(a, 0)).toBe(true)
    expect(askMade(m, 0)).toBe(false)
    const sel = await selectDue(NOW)
    expect(sel.cards.map((c) => c.id)).toEqual([`${m.id}|sense0`])
    expect(sel.deep).toBe(0)
    // 쉬는 카드는 지워지지 않고 복습일도 그대로다
    expect((await db.cards.get(`${a.id}|sense0`))?.due).toBe(NOW - 1000)
  })
  it('열리면 다시 나오고, 새 단어 몫에서는 뺄 수 있게 따로 센다', async () => {
    await fill(10, 0)
    const [a, m] = [askedWord('charge'), manualWord('capital')]
    await db.words.bulkPut([a, m])
    await db.cards.bulkPut([senseCard(a.id, 0), senseCard(m.id, 0)])
    await setKV('settings', { senseMode: 'now' })
    const sel = await selectDue(NOW)
    expect(sel.cards.map((c) => c.id).sort()).toEqual([`${m.id}|sense0`, `${a.id}|sense0`].sort())
    expect(sel.deep).toBe(1)
    expect(await dueCounts(NOW)).toMatchObject({ due: 2, deep: 1 })
    await setKV('settings', { senseMode: 'off' })
    expect((await selectDue(NOW)).cards.map((c) => c.id)).toEqual([`${m.id}|sense0`])
  })
  it('자리 잡은 뒤에도 물어서 생긴 카드로 본다', async () => {
    await fill(10, 0)
    const a = { ...askedWord('charge'), posAsk: [{ k: senseKey('청구하다'), at: NOW - 9 * DAY, ok: true, okAt: NOW - 2 * DAY }] }
    await db.words.put(a)
    await db.cards.put(senseCard(a.id, 0))
    expect((await selectDue(NOW)).cards).toEqual([])
  })
  it('열린 뒤에는 하루 몫만큼만 낸다', async () => {
    await fill(10, 0)
    const ws = Array.from({ length: DEEP_REVIEWS_PER_DAY + 5 }, (_, i) => askedWord(`ask${i}`))
    await db.words.bulkPut(ws)
    await db.cards.bulkPut(ws.map((w, i) => senseCard(w.id, 0, NOW - 100_000 + i)))
    await setKV('settings', { senseMode: 'now' })
    const first = await selectDue(NOW)
    expect(first.cards.length).toBe(DEEP_REVIEWS_PER_DAY)
    expect(first.deep).toBe(DEEP_REVIEWS_PER_DAY)
    // 복습일이 이른 것부터
    expect(first.cards[0].id).toBe(`${ws[0].id}|sense0`)
    // 오늘 다섯 장을 봤으면 남은 몫은 일곱 장
    const seen = ws.slice(0, 5)
    await db.cards.bulkPut(seen.map((w) => senseCard(w.id, 0, NOW + 30 * DAY)))
    await db.logs.bulkAdd(seen.map((w) => log({ wordId: w.id, skill: 'sense', cardId: `${w.id}|sense0`, at: NOW - 60_000 })))
    expect((await selectDue(NOW)).cards.length).toBe(DEEP_REVIEWS_PER_DAY - 5)
  })
  it('지웠다가 직접 다시 고른 뜻은 물어서 생긴 카드가 아니다', async () => {
    await fill(10, 0)
    const a = askedWord('charge')
    await db.words.put(a)
    expect(await toggleSenseCard(a, 0)).toBe(true)
    const got = (await db.words.get(a.id))!
    expect(got.posAsk).toBeUndefined()
    expect(askMade(got, 0)).toBe(false)
    expect((await selectDue(Date.now() + 60_000)).cards.map((c) => c.id)).toEqual([`${a.id}|sense0`])
  })
})

/*
 * 쉬는 카드가 다른 길로 새지 않는지 (1/1 통합하며 더함): 복습을 고르는 곳(selectDue)만 막으면,
 * 통계의 7일 예보에는 계속 잡히고 「1분 퀴즈」는 곧 나올 카드로 당겨 냈다
 */
describe('쉬는 카드는 다른 곳에서도 쉰다', () => {
  it('통계의 7일 예보에 세지 않는다', async () => {
    const now = Date.now()
    await fill(10, 0)
    const [a, b] = [askedWord('charge'), askedWord('object')]
    await db.words.bulkPut([a, b])
    await db.cards.bulkPut([senseCard(a.id, 0, now - DAY), senseCard(b.id, 0, now + 2 * DAY)])
    expect((await loadStats()).forecast.reduce((n, f) => n + f.cards, 0)).toBe(0)
    await setKV('settings', { senseMode: 'now' })
    expect((await loadStats()).forecast.reduce((n, f) => n + f.cards, 0)).toBe(2)
  })
  it('「1분 퀴즈」가 당겨 오지 않는다', async () => {
    const now = Date.now()
    await fill(10, 0)
    const [a, m] = [askedWord('charge'), manualWord('capital')]
    await db.words.bulkPut([a, m])
    await db.cards.bulkPut([senseCard(a.id, 0, now + 2 * DAY), senseCard(m.id, 0, now + 2 * DAY)])
    const ids = async () => (await buildQueue(now, { limit: 10 })).map((q) => (q.kind === 'review' ? q.card.id : q.kind)).sort()
    expect(await ids()).toEqual([`${m.id}|sense0`])
    await setKV('settings', { senseMode: 'now' })
    expect(await ids()).toEqual([`${a.id}|sense0`, `${m.id}|sense0`].sort())
  })
  it('목표 예상이 날마다 나오는 복습으로 치지 않는다', async () => {
    await fill(10, 0)
    const ws = Array.from({ length: 20 }, (_, i) => askedWord(`asked${i}`))
    await db.words.bulkPut(ws)
    await db.cards.bulkPut(ws.map((w) => senseCard(w.id, 0)).map((c) => ({ ...c, fsrs: { ...c.fsrs, cardId: c.id } })))
    const s = settings({ reviewMode: 'reviewOnly' })
    expect((await computeGoalForecast(s, NOW)).full.avgMinutes).toBe(0)
    expect((await computeGoalForecast({ ...s, senseMode: 'now' }, NOW)).full.avgMinutes).toBeGreaterThan(0)
  })
  it('「하루 한 단어」가 쉬는 카드가 달린 단어도 낸다', async () => {
    await fill(10, 0)
    const now = new Date(NOW)
    const a = { ...askedWord('charge'), def: 'the amount of money you pay for something', examples: [{ en: 'There is a small [charge] for parking.', ko: '주차에 적은 요금이 있다.' }] } as Word
    await db.words.put(a)
    const meaning: CardRow = { id: `${a.id}|meaning`, wordId: a.id, skill: 'meaning', unlocked: 1, due: NOW + 9 * DAY, fsrs: reviewed(9, 3, NOW - DAY, NOW + 9 * DAY) }
    await db.cards.bulkPut([meaning, senseCard(a.id, 0)])
    expect(riddleable(a)).toBe(true)
    expect((await chooseRiddle('2026-12-31', now))?.id).toBe(a.id)
    // 나머지 뜻을 배우는 때에는 오늘 복습에 나오는 단어라 비켜 간다
    await setKV('settings', { senseMode: 'now' })
    expect(await chooseRiddle('2026-12-31', now)).toBeNull()
  })
})

describe('한 번 묻기', () => {
  it('목표 전에는 뜻을 묻지 않는다', async () => {
    const w = word({ lemma: 'charge', status: 'learning', ko: '요금', moreSenses: [{ ko: '청구하다', pos: 'v' }] })
    await db.words.put(w)
    const c: CardRow = { id: `${w.id}|meaning`, wordId: w.id, skill: 'meaning', unlocked: 1, due: NOW, fsrs: reviewed(9, 3, NOW - DAY, NOW) }
    expect(await findPosAsk(w.id, c, new Date(NOW))).toBeNull()
    expect((await findPosAsk(w.id, c, new Date(NOW), true))?.ask).toMatchObject({ kind: 'sense', ko: '청구하다' })
  })
})
