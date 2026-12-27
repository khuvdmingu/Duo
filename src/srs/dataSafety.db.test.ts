import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CardRow, Word } from '@/data/types'

/*
 * 공부 기록이 사라지거나 되돌아가던 길 (12/27, 저장 경로를 처음부터 다시 읽어 찾은 것).
 * 웹 자동 백업을 쓰도록 Capacitor 는 「웹」으로 흉내 낸다 (backup.test.ts 와 같음).
 */
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false }, registerPlugin: () => ({}) }))
vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Encoding: {}, Filesystem: {} }))
vi.mock('@capacitor/share', () => ({ Share: {} }))

const { db, getKV, setKV } = await import('@/db/db')
const { markTodayDone, recordAnswer, unrecordAnswer, unrecordSession } = await import('./streak')
const { applyReview, flipDecision, introduceWord } = await import('./session')
const { migrateGraduates } = await import('./graduate')
const { applyReset } = await import('./reset')
const { autoBackup, restore, snapshot, validate } = await import('@/backup/backup')
const { runDataMigrations } = await import('@/db/migrate')
const { hydrateWords, slimWords } = await import('@/data/load')
const { slotsAfterLoad } = await import('@/data/senses')
const { Rating, reviveCard } = await import('./scheduler')
const { word } = await import('./testkit')

const DAY = 86_400_000
const at = (s: string) => new Date(s)
const meaning = async (id: string): Promise<CardRow> => (await db.cards.get(`${id}|meaning`))!
const setClock = (d: Date) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(d)
  return d.getTime()
}

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear(), db.batches.clear()])
})
afterEach(() => {
  vi.useRealTimers()
})

describe('자정을 넘긴 판의 연속 기록', () => {
  const week = () =>
    setKV('days', Object.fromEntries(['20', '21', '22', '23', '24', '25', '26'].map((d) => [`2026-12-${d}`, { cards: 20, correct: 15, newWords: 0, done: true }])))

  it('밤 11시 50분에 시작해 자정을 넘겨 끝내면 시작한 날도 끝낸 날이라 연속 기록이 이어진다', async () => {
    await week()
    const from = setClock(at('2026-12-27T23:50:00'))
    await recordAnswer(true)
    setClock(at('2026-12-28T00:05:00'))
    await recordAnswer(true)
    expect(await markTodayDone(from)).toMatchObject({ streak: 9, first: true })
    expect(await getKV('days', {})).toMatchObject({ '2026-12-27': { cards: 1, done: true }, '2026-12-28': { cards: 1, done: true } })
  })
  it('아침에 풀다 켜 둔 판을 다음 날 끝내면 시작한 날은 끝낸 날로 치지 않는다', async () => {
    await week()
    const from = setClock(at('2026-12-27T09:00:00'))
    await recordAnswer(true)
    setClock(at('2026-12-28T20:00:00'))
    expect(await markTodayDone(from)).toMatchObject({ streak: 1 })
  })
  it('시작한 날에 답한 것이 남아 있지 않으면 치지 않고, 되돌리기와 버리기는 답한 날에서 뺀다', async () => {
    const from = setClock(at('2026-12-27T23:58:00'))
    await recordAnswer(true)
    await recordAnswer(false)
    setClock(at('2026-12-28T00:03:00'))
    await recordAnswer(true)
    await unrecordAnswer(false, from)
    expect(await getKV('days', {})).toMatchObject({ '2026-12-27': { cards: 1, correct: 1 }, '2026-12-28': { cards: 1, correct: 1 } })
    await unrecordSession({ cards: 2, correct: 2, newWords: 0 }, from)
    expect(await getKV('days', {})).toMatchObject({ '2026-12-27': { cards: 0, correct: 0 }, '2026-12-28': { cards: 0, correct: 0 } })
    await markTodayDone(from)
    expect(await getKV('days', {})).toMatchObject({ '2026-12-27': { done: false }, '2026-12-28': { done: true } })
  })
  it('같은 때에 적은 답 셋이 서로를 지우지 않는다', async () => {
    await Promise.all([recordAnswer(true), recordAnswer(false), recordAnswer(true)])
    expect(Object.values(await getKV<Record<string, { cards: number; correct: number }>>('days', {}))).toMatchObject([{ cards: 3, correct: 2 }])
  })
})

describe('고른 단어에서 바꾸기: 복습한 단어의 기록을 지키기', () => {
  /** 두 달 동안 외운 단어 */
  async function learned(id: string): Promise<Word> {
    const w = word({ id, lemma: id.split('#')[0] })
    await db.words.put(w)
    const t0 = at('2026-10-20T09:00:00')
    await introduceWord(w, { now: t0 })
    for (const d of [0, 4, 15, 45]) await applyReview(await meaning(id), Rating.Good, true, 1000, new Date(t0.getTime() + d * DAY))
    return (await db.words.get(id))!
  }
  const now = at('2026-12-27T17:00:00')

  it('「알아요로」는 상태만 바꾸고 카드와 일정은 그대로다', async () => {
    const w = await learned('river#n')
    const before = await db.cards.where('wordId').equals(w.id).toArray()
    expect(await flipDecision(w, 'known', now)).toBe(0)
    expect(await db.cards.where('wordId').equals(w.id).toArray()).toEqual(before)
    expect(await db.words.get(w.id)).toMatchObject({ status: 'known', decision: { kind: 'known', via: 'list' } })
  })
  it('「외울게요로」는 기억 상태를 두고 오늘 복습으로 당긴다', async () => {
    const w = await learned('stone#n')
    await flipDecision(w, 'known', now)
    const c = await meaning(w.id)
    expect(c.due).toBeGreaterThan(now.getTime())
    expect(await flipDecision((await db.words.get(w.id))!, 'learn', now)).toBe(0)
    const back = await meaning(w.id)
    expect(back.due).toBe(now.getTime())
    expect(back.fsrs).toMatchObject({ reps: 4, stability: c.fsrs.stability })
    expect(await db.words.get(w.id)).toMatchObject({ status: 'learning', introducedAt: w.introducedAt })
  })
  it('오늘 외우기로 한 단어와 아직 확인 전인 단어는 예전처럼 새 카드로 바꾼다', async () => {
    const w = word({ id: 'cloud#n' })
    await db.words.put(w)
    await introduceWord(w, { now })
    expect(await flipDecision((await db.words.get(w.id))!, 'known', now)).toBe(-1)
    expect((await meaning(w.id)).due).toBeGreaterThan(now.getTime() + 2 * DAY)
    expect(await flipDecision((await db.words.get(w.id))!, 'learn', now)).toBe(1)
    expect((await meaning(w.id)).due).toBeLessThanOrEqual(now.getTime() + 60_000)
  })
})

describe('백업과 되돌리기', () => {
  const T = at('2026-12-20T09:00:00')
  async function known(id: string, grade: 'Good' | 'Hard', hint = false) {
    const w = word({ id })
    await db.words.put(w)
    await introduceWord(w, { now: new Date(T.getTime() - 3 * DAY), asKnown: true })
    await applyReview(await meaning(id), Rating[grade], true, 1000, T, undefined, hint)
  }

  it('「겨우」나 힌트로 맞힌 확인은 되돌린 뒤에도 33일 뒤로 밀리지 않는다', async () => {
    await known('hard#n', 'Hard')
    await known('hint#n', 'Good', true)
    await known('good#n', 'Good')
    const dues = async () => ({ hard: (await meaning('hard#n')).due, hint: (await meaning('hint#n')).due, good: (await meaning('good#n')).due })
    const due = await dues()
    expect(due.good).toBeGreaterThan(T.getTime() + 29 * DAY)
    expect(due.hard).toBeLessThan(T.getTime() + 15 * DAY)
    // 앱 단어 파일에 없는 시험용 단어라 직접 넣은 단어로 담는다
    await db.words.toCollection().modify({ source: 'user' })
    await restore(validate(JSON.parse(JSON.stringify(await snapshot()))))
    await runDataMigrations({ afterRestore: true })
    expect(await dues()).toEqual(due)
    expect(await migrateGraduates()).toMatchObject({ graduated: 0 })
  })

  it('웹에서도 하루에 여러 번 되돌리면 그날 첫 「복원 직전」이 남는다', async () => {
    await known('web#n', 'Good')
    const b = new Dexie('duo-vocab-backups')
    b.version(1).stores({ snaps: 'id, at' })
    await b.table('snaps').clear() // 앞 시험이 남긴 직전 백업
    for (let i = 0; i < 6; i++) {
      setClock(new Date(at('2026-12-25T09:00:00').getTime() + i * 60_000))
      expect(await autoBackup('before-restore')).toBe(true)
    }
    const names = ((await b.table('snaps').toCollection().primaryKeys()) as string[]).sort()
    b.close()
    expect(names).toEqual(['090000', '090300', '090400', '090500'].map((t) => `duo-before-restore-2026-12-25-${t}.json`))
  })

  it('뜻 순서가 바뀐 새 판에 되돌려도 「다른 뜻」 카드가 제 뜻을 찾아간다', () => {
    const app = (...senses: string[]) =>
      new Map([['bank#n', { id: 'bank#n', lemma: 'bank', pos: ['n'], level: 'A1', senses: senses.map((ko) => ({ ko })), examples: [] }]]) as unknown as Parameters<typeof hydrateWords>[1]
    const was: Word = { ...word({ id: 'bank#n', lemma: 'bank', level: 'A1' }), ko: '은행', moreSenses: [{ ko: '강둑' }, { ko: '저장고' }] }
    const old = app('은행', '강둑', '저장고')
    const [kept] = hydrateWords(slimWords([was], old, new Set(['bank#n'])), app('은행', '저장고', '강둑'))
    expect(kept.moreSenses).toEqual(was.moreSenses)
    const next: Word = { ...kept, moreSenses: [{ ko: '저장고' }, { ko: '강둑' }] }
    expect(slotsAfterLoad(kept, next, next)).toEqual(slotsAfterLoad(was, next, next))
    // 「다른 뜻」 카드가 없는 단어는 예전처럼 줄여서 담는다
    expect(slimWords([was], old)[0]).not.toHaveProperty('moreSenses')
  })

  it('학습 기록 되돌리기가 도중에 실패하면 카드와 하루 기록이 모두 그대로다', async () => {
    setClock(at('2026-12-20T12:00:00'))
    await known('reset#n', 'Good')
    await setKV('days', { '2026-12-20': { cards: 5, correct: 4, newWords: 0, done: true } })
    const cards = await db.cards.toArray()
    const put = db.kv.put.bind(db.kv)
    const spy = vi.spyOn(db.kv, 'put').mockImplementation(((r: { key: string; value: unknown }) => (r.key === 'rankHistory' ? Dexie.Promise.reject(new Error('QuotaExceeded')) : put(r))) as never)
    await expect(applyReset('2026-12-20', '2026-12-20')).rejects.toThrow()
    spy.mockRestore()
    expect(await db.cards.toArray()).toEqual(cards)
    expect(await getKV('days', {})).toHaveProperty(['2026-12-20'])
    await applyReset('2026-12-20', '2026-12-20')
    expect(await getKV('days', {})).not.toHaveProperty(['2026-12-20'])
  })

  it('다른 창에서 먼저 복습한 카드는 그것에서 이어 간다', async () => {
    await known('two#n', 'Good')
    const stale = await meaning('two#n')
    const t1 = new Date(T.getTime() + 34 * DAY)
    const first = await applyReview(stale, Rating.Good, true, 1000, t1)
    const second = await applyReview({ ...stale, fsrs: reviveCard(stale.fsrs) }, Rating.Good, true, 1000, new Date(t1.getTime() + 60_000))
    expect(second.card.fsrs.reps).toBe(first.card.fsrs.reps + 1)
  })
})
