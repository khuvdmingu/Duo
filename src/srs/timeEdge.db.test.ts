import 'fake-indexeddb/auto'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * 시간대와 폰 시계가 바뀔 때 (12/27). 시간대는 process.env.TZ 로 바꾼다 (Node 는 돌던 중에 바꿔도 따른다).
 * 1월 한국은 UTC+9, 로스앤젤레스는 UTC-8 이라 17시간 차이
 */
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' }, registerPlugin: () => ({}) }))
vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Encoding: {}, Filesystem: {} }))
vi.mock('@capacitor/share', () => ({ Share: {} }))

const { db, getKV, setKV } = await import('@/db/db')
const { dayKey, getDays, keepTravelDay, markTodayDone, recordAnswer, streakOf, travelGap } = await import('./streak')
const { introducedToday, introduceWord, applyReview } = await import('./session')
const { applyWidgetAnswers } = await import('./widgetAnswers')
const { applyReset } = await import('./reset')
const { Rating } = await import('./scheduler')
const { checkAttendance } = await import('@/features/home/HomeSheets')
const { settleStreakPlus } = await import('@/fun/streakPlus')
const { riddleToday, saveRiddle } = await import('@/fun/riddle')
const { mergeNativePos, radioPositions } = await import('@/features/radio/radioStore')
const { word } = await import('./testkit')

const HOME_TZ = process.env.TZ
const KST = 'Asia/Seoul'
const LA = 'America/Los_Angeles'
/** 그곳에서 폰이 가리키는 때 */
function at(zone: string, local: string): Date {
  process.env.TZ = zone
  const d = new Date(local)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(d)
  return new Date(d)
}
const full = { cards: 20, correct: 15, newWords: 0, done: true }
const daysOf = (...ks: string[]) => Object.fromEntries(ks.map((k) => [k, full]))

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear(), db.batches.clear()])
})
afterEach(() => {
  vi.useRealTimers()
})
afterAll(() => {
  if (HOME_TZ === undefined) delete process.env.TZ
  else process.env.TZ = HOME_TZ
})

it('시험에서 시간대가 정말 바뀐다', () => {
  expect(dayKey(at(KST, '2027-01-06T08:00:00'))).toBe('2027-01-06')
  const same = new Date('2027-01-05T23:00:00Z')
  expect(dayKey(same)).toBe('2027-01-06')
  process.env.TZ = LA
  expect(dayKey(same)).toBe('2027-01-05')
})

describe('비행기로 건너뛴 날', () => {
  it('미국에서 밤에 공부하고 이틀 뒤 날짜의 한국 아침에 열어도 연속 기록이 이어진다', async () => {
    await setKV('days', daysOf('2027-01-03', '2027-01-04'))
    at(LA, '2027-01-05T22:00:00')
    await recordAnswer(true)
    expect(await markTodayDone()).toMatchObject({ streak: 3 })
    at(KST, '2027-01-07T08:00:00')
    expect(streakOf(await getDays())).toBe(0)
    expect(await keepTravelDay()).toBe('2027-01-06')
    expect(streakOf(await getDays())).toBe(4)
    expect(await keepTravelDay()).toBeNull()
  })
  it('홈을 거치지 않고 바로 한 판을 끝내도 이어진다', async () => {
    await setKV('days', daysOf('2027-01-03', '2027-01-04'))
    at(LA, '2027-01-05T22:00:00')
    await markTodayDone()
    at(KST, '2027-01-07T20:00:00')
    expect(await markTodayDone()).toMatchObject({ streak: 5 })
  })
  it('정말 하루를 쉬었거나, 멀리 가지 않았거나, 이틀이 비었으면 채우지 않는다', () => {
    const days = daysOf('2027-01-04', '2027-01-05')
    const now = at(KST, '2027-01-07T08:00:00')
    const la = 480
    expect(travelGap(days, { at: now.getTime() - 17 * 3_600_000, tz: la }, now)).toBe('2027-01-06')
    expect(travelGap(days, { at: now.getTime() - 49 * 3_600_000, tz: la }, now)).toBeNull()
    expect(travelGap(days, { at: now.getTime() - 33 * 3_600_000, tz: -540 }, now)).toBeNull()
    expect(travelGap(days, { at: now.getTime() - 33 * 3_600_000, tz: -480 }, now)).toBeNull()
    expect(travelGap(days, null, now)).toBeNull()
    const later = at(KST, '2027-01-08T08:00:00')
    expect(travelGap(days, { at: later.getTime() - 40 * 3_600_000, tz: la }, later)).toBeNull()
  })
})

describe('날짜가 하루 돌아가거나 폰 시계가 앞섰을 때', () => {
  it('출석은 같은 날을 두 번 세지 않고, 시계가 한참 앞섰던 뒤에도 다음 날 다시 센다', async () => {
    await setKV('attendance', { count: 40, last: '2027-01-09' })
    at(KST, '2027-01-10T09:00:00')
    expect(await checkAttendance({})).toMatchObject({ count: 41 })
    at(KST, '2027-01-11T01:00:00')
    expect(await checkAttendance({})).toMatchObject({ count: 42 })
    at(LA, '2027-01-10T14:00:00')
    expect(await checkAttendance({})).toBeNull()
    at(LA, '2027-01-11T09:00:00')
    expect(await checkAttendance({})).toBeNull()
    at(LA, '2027-01-12T09:00:00')
    expect(await checkAttendance({})).toMatchObject({ count: 43 })
    await setKV('attendance', { count: 50, last: '2027-02-20' })
    expect(await checkAttendance({})).toBeNull()
    at(LA, '2027-01-13T09:00:00')
    expect(await checkAttendance({})).toMatchObject({ count: 51 })
  })
  it('앞선 시계로 배운 단어는 오늘 배운 수에 들지 않고, 위젯의 「몰랐어」도 버리지 않는다', async () => {
    const w = word({ id: 'river#n' })
    await db.words.put(w)
    const ahead = at(KST, '2027-01-17T09:00:00')
    await introduceWord(w, { now: ahead })
    await applyReview((await db.cards.get('river#n|meaning'))!, Rating.Good, true, 1000, ahead)
    expect(await introducedToday()).toBe(1)
    const now = at(KST, '2027-01-10T09:00:00')
    expect(await introducedToday()).toBe(0)
    expect(await applyWidgetAnswers([{ id: 'river#n', known: false, at: now.getTime() - 1000 }], now)).toBe(1)
  })
  it('쉬는 날 카드: 아직 오지 않은 날을 막은 것은 돌려준다', async () => {
    await setKV('days', daysOf('2027-01-09', '2027-01-10'))
    await setKV('streakFreezes', 2)
    at(KST, '2027-01-13T09:00:00')
    expect(await settleStreakPlus()).toMatchObject({ freezes: 0 })
    at(KST, '2027-01-10T21:00:00')
    expect(await settleStreakPlus()).toMatchObject({ freezes: 2 })
    expect(await getKV('streakFreezes', 0)).toBe(2)
    expect((await getDays())['2027-01-11']?.frozen).toBeFalsy()
  })
  it('하루 한 단어: 날짜가 하루 돌아가도 앞서 푼 것이 오늘 것이다', async () => {
    at(KST, '2027-01-11T01:00:00')
    await saveRiddle({ day: '2027-01-11', id: 'river#n', guesses: [], end: 'solved' })
    at(LA, '2027-01-10T14:00:00')
    expect(await riddleToday()).toBe('solved')
    at(LA, '2027-01-12T09:00:00')
    expect(await riddleToday()).toBe('new')
  })
  it('라디오: 앞선 시계로 적힌 자리가 있어도 화면을 끄고 들은 새 자리를 받아들인다', async () => {
    const now = at(KST, '2027-01-10T09:00:00')
    await setKV('radioPos', { ep: { pos: 60, dur: 600, heard: 60, at: now.getTime() + 7 * 86_400_000 } })
    expect((await radioPositions()).ep.at).toBe(now.getTime())
    at(KST, '2027-01-10T09:30:00')
    await mergeNativePos('ep', 300, 600, Date.now())
    expect((await radioPositions()).ep.pos).toBe(300)
  })
})

it('학습 기록 되돌리기: 23시간인 날(미국 서머타임 시작)에 다음 날 새벽의 답은 남긴다', async () => {
  at(LA, '2027-03-15T12:00:00')
  const w = word({ id: 'stone#n' })
  await db.words.put(w)
  await introduceWord(w, { now: new Date('2027-03-01T09:00:00') })
  for (const t of ['2027-03-01T09:00:00', '2027-03-14T10:00:00', '2027-03-15T00:30:00'])
    await applyReview((await db.cards.get('stone#n|meaning'))!, Rating.Good, true, 1000, new Date(t))
  await applyReset('2027-03-14', '2027-03-14')
  expect((await db.logs.toArray()).map((l) => dayKey(new Date(l.at)))).toEqual(['2027-03-01', '2027-03-15'])
})

it('학습 기록 되돌리기: 비행기로 건너뛴 날과 쉬는 날 카드로 막은 날은 출석 수에서 빼지 않는다 (12/28)', async () => {
  at(KST, '2027-01-10T12:00:00')
  const empty = { cards: 0, correct: 0, newWords: 0, done: false }
  await setKV('days', { ...daysOf('2027-01-05', '2027-01-07', '2027-01-09'), '2027-01-06': { ...empty, travel: true }, '2027-01-08': { ...empty, frozen: true } })
  await setKV('attendance', { count: 3, last: '2027-01-09' })
  await applyReset('2027-01-06', '2027-01-09')
  expect(await getKV('attendance', null)).toEqual({ count: 1, last: '2027-01-05' })
})
