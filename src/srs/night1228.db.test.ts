import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@/data/types'
import { db, getKV, setKV } from '@/db/db'
import { loadStats } from '@/features/stats/stats'
import { setLab } from '@/fun/lab'
import { afterAnswerStreak, settleStreakPlus } from '@/fun/streakPlus'
import { Rating } from './scheduler'
import { addSenseCard, applyReview, dueCounts, introducedToday, introduceWord } from './session'
import { addDays, dayKey, getDays, markTodayDone, recordAnswer, streakOf, unrecordSession } from './streak'
import { word } from './testkit'

/* 12/28 밤 검토에서 재현한 것 */
const go = (s: string) => vi.setSystemTime(new Date(s))
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  go('2026-12-28T10:00:00')
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
})
afterEach(() => {
  setLab(DEFAULT_SETTINGS)
  vi.useRealTimers()
})
const full = { cards: 20, correct: 15, newWords: 0, done: true }
const ago = (n: number) => dayKey(addDays(new Date(), -n))

it('답을 보다가 지운 「다른 뜻」 카드는 채점해도 되살아나지 않는다', async () => {
  const w = word({ id: 'bank#n', moreSenses: [{ ko: '강둑' }] })
  await db.words.put(w)
  await addSenseCard(w, 0)
  const card = (await db.cards.get('bank#n|sense0'))!
  await db.cards.delete(card.id)
  expect((await applyReview(card, Rating.Good, true, 1000)).againAt).toBeNull()
  expect(await db.cards.get(card.id)).toBeUndefined()
  expect(await db.logs.count()).toBe(0)
})

describe('도파민 모드 연속 기록: 최고 기록', () => {
  beforeEach(async () => {
    setLab({ ...DEFAULT_SETTINGS, lab: { streak: true } } as never)
    await setKV('days', Object.fromEntries([1, 2, 3, 4].map((n) => [ago(n), full])))
    await setKV('bestStreak', 4)
  })
  const solve = async (n: number) => {
    for (let i = 0; i < n; i++) await afterAnswerStreak(await recordAnswer(true))
  }
  it('10장을 넘겨 판을 끝내면 최고 기록 경신으로 알린다', async () => {
    await solve(12)
    expect(await markTodayDone(Date.now() - 60_000)).toMatchObject({ streak: 5, best: 5, record: true })
  })
  it('12장을 풀고 판을 버리면 최고 기록도 그대로다', async () => {
    await solve(12)
    await unrecordSession({ cards: 12, correct: 12, newWords: 0 })
    expect(streakOf(await getDays())).toBe(4)
    expect(await getKV('bestStreak', 0)).toBe(4)
  })
  it('10장만 풀고 나간 날은 다음 날 홈을 열 때 최고 기록에 들어간다', async () => {
    await solve(12)
    go('2026-12-29T10:00:00')
    await settleStreakPlus()
    expect(await getKV('bestStreak', 0)).toBe(5)
  })
})

it('자정 전에 다 풀고 끝 화면만 자정을 넘기면 푼 날만 끝낸 날이다', async () => {
  go('2026-12-28T23:50:00')
  const from = Date.now()
  await recordAnswer(true)
  go('2026-12-29T00:00:01')
  expect(await markTodayDone(from)).toMatchObject({ streak: 1, first: true, day: '2026-12-28' })
  expect((await getDays())['2026-12-29']).toBeUndefined()
  // 자정 뒤에도 풀었으면 두 날 모두
  await recordAnswer(true)
  expect(await markTodayDone(from)).toMatchObject({ streak: 2, day: '2026-12-29' })
})

it('통계의 복습 예정은 학습에서 뺀 단어를 세지 않아 홈과 같다', async () => {
  for (let i = 0; i < 5; i++) {
    const w = word({ id: `w${i}#n`, lemma: `word${i}` })
    await db.words.put(w)
    await introduceWord(w, { now: new Date('2026-12-20T10:00:00') })
    if (i < 3) await db.words.update(w.id, { status: 'suspended' })
  }
  expect((await loadStats(14)).forecast[0].cards).toBe((await dueCounts()).due)
  expect((await dueCounts()).due).toBe(2)
})

describe('몇 달을 쓴 사람 (12/28 흉내)', () => {
  it('확인을 「겨우」로 통과한 단어를 나중에 틀려도 오늘 새 단어로 세지 않는다', async () => {
    const w = word({ id: 'a#n', status: 'known', decision: { kind: 'known', at: Date.now(), via: 'intro' } })
    await db.words.put(w)
    await introduceWord(w, { asKnown: true, checkInDays: 3, via: 'intro' })
    go('2026-12-31T10:00:00')
    await applyReview((await db.cards.get('a#n|meaning'))!, Rating.Hard, true, 1000, new Date())
    go('2027-01-08T10:00:00')
    await applyReview((await db.cards.get('a#n|meaning'))!, Rating.Again, false, 1000, new Date())
    expect(await introducedToday()).toBe(0)
    expect((await db.words.get('a#n'))!.decision).toMatchObject({ check: { ok: true }, recheck: { ok: false } })
  })
  it('소리를 껐을 때 못 내는 듣기 카드는 밀린 복습과 통계의 「오늘」에 세지 않는다', async () => {
    const w = word({ id: 'a#n', status: 'learning' })
    await db.words.put(w)
    await introduceWord(w)
    const c = (await db.cards.get('a#n|meaning'))!
    await db.cards.bulkPut([
      { ...c, due: Date.now() + 40 * 86_400_000 },
      { ...c, id: 'a#n|listening', skill: 'listening', unlocked: 1, due: Date.now() - 3 * 86_400_000 },
    ])
    expect(await dueCounts()).toMatchObject({ due: 1, overdue: 1 })
    expect((await loadStats()).forecast[0].cards).toBe(1)
    await setKV('settings', { muted: true })
    expect(await dueCounts()).toMatchObject({ due: 0, overdue: 0, held: 1 })
    expect((await loadStats()).forecast[0].cards).toBe(0)
  })
})
