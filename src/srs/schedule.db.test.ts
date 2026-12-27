import 'fake-indexeddb/auto'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CardRow, Word } from '@/data/types'

/*
 * 복습일이 적어 둔 뜻과 다르게 잡히던 곳 (12/27 다시 읽기). 날짜로 확인한다.
 * TABLE=1 을 앞에 두면 장면마다 나온 날짜를 찍는다 (고치기 전 코드에 돌려 견줄 때 썼다)
 */
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false }, registerPlugin: () => ({}) }))
vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Encoding: {}, Filesystem: {} }))
vi.mock('@capacitor/share', () => ({ Share: {} }))
vi.mock('@/native/widget', () => ({ readWidgetAnswers: async () => [], dropWidgetAnswers: async () => {} }))

const { db, setKV } = await import('@/db/db')
const S = await import('./session')
const { Rating, reviveCard } = await import('./scheduler')
const { graduateCard } = await import('./graduate')
const { applyReset } = await import('./reset')
const { snoozeWord, unsnoozeWord } = await import('./snooze')
const { saveMet } = await import('@/features/today/meetWord')
const { word } = await import('./testkit')

const DAY = 86_400_000
const at = (s: string) => new Date(`2026-${s}`)
const y27 = (s: string) => new Date(`2027-${s}`)
const md = (t: number | Date | undefined) => (t === undefined ? '없음' : `${new Date(t).getMonth() + 1}/${new Date(t).getDate()}`)
const days = (a: number | Date, b: number | Date) => (new Date(a).getTime() - new Date(b).getTime()) / DAY

const rows: string[] = []
const row = (name: string, value: string) => void rows.push(`${name} | ${value}`)
afterAll(() => {
  if (process.env.TABLE) console.log(`\n${rows.join('\n')}\n`)
})

const go = (d: Date) => vi.setSystemTime(d)
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear(), db.batches.clear()])
  await setKV('settings', { goalDate: '2027-01-31' })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const card = async (w: Word, skill = 'meaning') => (await db.cards.get(`${w.id}|${skill}`))!
const answer = async (w: Word, skill: string, grade: 1 | 2 | 3 | 4, now: Date, hint?: boolean) => {
  go(now)
  return S.applyReview(await card(w, skill), grade, grade !== Rating.Again, 3000, now, undefined, hint)
}
/** 외우기 시작한 단어. 카드를 그 기억 상태로 맞춘다 */
async function learned(w: Word, start: Date, set: Partial<Record<'meaning' | 'spelling' | 'listening', { s: number; last: Date; due: Date; reps?: number }>>) {
  go(start)
  await db.words.put(w)
  await S.introduceWord(w, { via: 'intro', now: start })
  for (const [skill, v] of Object.entries(set)) {
    const c = await card(w, skill)
    const seen = v.s > 0 && { reps: v.reps ?? 5, stability: v.s, stabilityFast: v.s * 0.8, difficulty: 5, state: 2, lastReviewAt: v.last }
    await db.cards.put({ ...c, unlocked: 1, due: v.due.getTime(), fsrs: { ...reviveCard(c.fsrs), ...seen, dueAt: v.due } as CardRow['fsrs'] })
  }
}

describe('빈칸 카드: 철자 고르기는 한 번 맞힐 때까지만', () => {
  for (const [name, gap] of [['2분 뒤에 맞힘', 2], ['11분 뒤에 맞힘', 11]] as const)
    it(`처음 틀리고 ${name}: 다음에는 직접 쓰기가 나온다`, async () => {
      const w = word({ lemma: 'ledge' })
      await learned(w, at('12-20T10:00'), { meaning: { s: 5, last: at('12-27T10:00'), due: y27('01-02T10:00') } })
      const c0 = await card(w, 'spelling')
      await db.cards.put({ ...c0, unlocked: 1, due: at('12-28T00:00').getTime() })
      const byChoice = S.askByChoice ?? ((c: CardRow) => c.fsrs.reps === 0 || (c.fsrs.lapses === 0 && c.fsrs.stability < 1))
      let now = at('12-28T10:00')
      expect(byChoice(await card(w, 'spelling'))).toBe(true)
      await answer(w, 'spelling', 1, now)
      expect(byChoice(await card(w, 'spelling'))).toBe(true)
      now = new Date(now.getTime() + gap * 60_000)
      await answer(w, 'spelling', 2, now) // 고르기로 맞히면 「겨우」
      const forms: string[] = []
      for (let i = 0; i < 6; i++) {
        const c = await card(w, 'spelling')
        // 다음 복습일의 아침 10시 (같은 날이면 다음 날)
        const next = new Date(Math.max(c.due, now.getTime() + 12 * 3_600_000))
        next.setHours(10, 0, 0, 0)
        if (next <= now) next.setDate(next.getDate() + 1)
        now = next
        const choice = byChoice(c)
        forms.push(`${md(now)} ${choice ? '고르기' : '쓰기'}`)
        await answer(w, 'spelling', choice ? 2 : 3, now)
        if (!choice) break
      }
      row(`A1 첫 고르기를 틀리고 ${name}`, forms.join(', '))
      expect(forms).toHaveLength(1)
      expect(forms[0]).toContain('쓰기')
      expect(days(now, at('12-28T10:00'))).toBeLessThanOrEqual(2)
    })
})

describe('당분간 안 보기: 그날까지 복습에 안 나온다', () => {
  const set = { meaning: { s: 30, last: at('12-20T10:00'), due: y27('01-19T10:00') }, spelling: { s: 6, last: at('12-20T10:00'), due: y27('01-09T10:00') }, listening: { s: 6, last: at('12-20T10:00'), due: y27('01-10T10:00') } }
  /** 고른 날부터 날마다 보며 이 단어의 카드가 처음 나온 날 */
  async function firstShown(w: Word, from: Date, limit = 120) {
    for (let i = 0; i < limit; i++) {
      const d = new Date(from)
      d.setDate(d.getDate() + i)
      d.setHours(20, 0, 0, 0)
      if ((await S.selectDue(d.getTime())).cards.some((c) => c.wordId === w.id)) return d
    }
    return undefined
  }
  it('3달을 미루면 시험 전 3주에도 당겨 오지 않는다', async () => {
    const w = word({ lemma: 'mortgage' })
    await learned(w, at('11-20T10:00'), set)
    go(at('12-27T10:00'))
    await snoozeWord(w.id, at('12-27T10:00').getTime() + 90 * DAY)
    const seen = await firstShown(w, at('12-27T10:00'))
    row('A3 12/27에 3달을 미룬 단어가 처음 나오는 날', md(seen))
    expect(md(seen)).toBe('3/27')
  })
  it('1분 퀴즈가 모자란 자리를 미룬 단어로 채우지 않는다', async () => {
    const w = word({ lemma: 'mortgage' })
    await learned(w, at('11-20T10:00'), set)
    go(at('12-27T10:00'))
    await snoozeWord(w.id, at('12-27T10:00').getTime() + 30 * DAY)
    const q = await S.buildQueue(Date.now(), { limit: 5 })
    row('A3 미룬 날 바로 1분 퀴즈를 하면', q.some((x) => 'word' in x && x.word.id === w.id) ? '그 단어가 나옴' : '안 나옴')
    expect(q.some((x) => 'word' in x && x.word.id === w.id)).toBe(false)
  })
  it('헷갈리는 철자에서 틀려도 미룬 날까지는 안 나오고, 기억은 고쳐진다', async () => {
    const w = word({ lemma: 'mortgage' })
    await learned(w, at('11-20T10:00'), set)
    go(at('12-27T10:00'))
    const until = at('12-27T10:00').getTime() + 30 * DAY
    await snoozeWord(w.id, until)
    const t = at('12-29T10:00')
    go(t)
    await S.missSpelling(w.id, 'morgage', t, { fmt: 'confuse' })
    const c = await card(w, 'spelling')
    row('A3 미룬 단어를 12/29 「헷갈리는 철자」에서 틀리면 빈칸 카드', md(c.due))
    expect(c.due).toBe(until)
    expect(c.fsrs.stability).toBeLessThan(6)
    // 풀면 바로 복습에 나온다
    await unsnoozeWord(w.id, t.getTime() + DAY)
    expect((await card(w, 'spelling')).due).toBeLessThan(t.getTime() + DAY)
  })
  it('3달을 미룬 뒤 1주로 다시 정하면 1주 뒤부터 나온다 (12/28)', async () => {
    const w = word({ lemma: 'mortgage' })
    await learned(w, at('11-20T10:00'), set)
    const t = at('12-27T10:00').getTime()
    go(new Date(t))
    await snoozeWord(w.id, t + 90 * DAY)
    await snoozeWord(w.id, t + 7 * DAY)
    // 원래 복습일(1/19, 1/9, 1/10)이 1주 뒤(1/3)보다 멀어서 원래 날짜로
    expect([md((await card(w)).due), md((await card(w, 'spelling')).due), md((await card(w, 'listening')).due)]).toEqual(['1/19', '1/9', '1/10'])
    await snoozeWord(w.id, t + 30 * DAY)
    expect(md((await card(w)).due)).toBe('1/26')
    await snoozeWord(w.id, t + 20 * DAY)
    expect([md((await card(w)).due), md((await card(w, 'spelling')).due)]).toEqual(['1/19', '1/16'])
  })
  it('풀면 카드가 모두 원래 복습일로 돌아간다', async () => {
    const w = word({ lemma: 'mortgage' })
    await learned(w, at('11-20T10:00'), set)
    go(at('12-27T10:00'))
    await snoozeWord(w.id, at('12-27T10:00').getTime() + 90 * DAY)
    expect(md((await card(w)).due)).toBe('3/27')
    await unsnoozeWord(w.id)
    expect([md((await card(w)).due), md((await card(w, 'spelling')).due), md((await card(w, 'listening')).due)]).toEqual(['1/19', '1/9', '1/10'])
    expect((await db.words.get(w.id))?.snoozeUntil).toBeUndefined()
  })
})

describe('학습 기록 되돌리기: 「알아요」 단어의 확인과 졸업', () => {
  async function known(lemma: string) {
    const w = word({ lemma })
    go(at('12-20T10:00'))
    await db.words.put(w)
    await S.introduceWord(w, { asKnown: true, checkInDays: 7, via: 'check', now: at('12-20T10:00') })
    return w
  }
  it('확인을 맞힌 날을 되돌리면 확인 전으로 돌아가고, 다시 맞히면 다시 졸업한다', async () => {
    const w = await known('acclaim')
    await answer(w, 'meaning', 3, at('12-27T10:00'))
    expect(days((await card(w)).due, at('12-27T10:00'))).toBeGreaterThan(29)
    go(at('12-27T20:00'))
    await applyReset('2026-12-27', '2026-12-27')
    const back = (await db.words.get(w.id))!
    const c = await card(w)
    await answer(w, 'meaning', 3, at('12-28T10:00'))
    const next = await card(w)
    row('A4 확인을 맞힌 12/27을 되돌리고 12/28에 다시 맞히면 다음 확인', md(next.due))
    expect(back.status).toBe('known')
    expect(back.decision?.check).toBeUndefined()
    expect(c.grad).toBeUndefined()
    expect(days(next.due, at('12-28T10:00'))).toBeGreaterThan(29)
    expect((await db.words.get(w.id))?.decision).toMatchObject({ check: { ok: true } })
    expect((await db.words.get(w.id))?.decision?.recheck).toBeUndefined()
  })
  it('재확인한 날을 되돌리면 졸업한 날의 33일 뒤로 돌아간다', async () => {
    const w = await known('acclaim')
    await answer(w, 'meaning', 3, at('12-27T10:00'))
    const grad = await card(w)
    await answer(w, 'meaning', 3, y27('01-29T10:00'))
    go(y27('01-29T20:00'))
    await applyReset('2027-01-29', '2027-01-29')
    const c = await card(w)
    row('A4 1/29 재확인을 되돌리면 뜻 카드', md(c.due))
    expect(md(c.due)).toBe(md(grad.due))
    expect(c.grad).toBe(grad.grad)
    expect(c.fsrs.stability).toBeCloseTo(33)
    const d = (await db.words.get(w.id))?.decision
    expect(d?.check?.ok).toBe(true)
    expect(d?.recheck).toBeUndefined()
  })
  it('확인에서 틀린 날을 되돌리면 새 단어가 아니라 확인을 기다리는 아는 단어다', async () => {
    const w = await known('acclaim')
    await answer(w, 'meaning', 1, at('12-27T10:00'))
    expect((await db.words.get(w.id))?.status).toBe('learning')
    go(at('12-27T20:00'))
    await applyReset('2026-12-27', '2026-12-27')
    const back = (await db.words.get(w.id))!
    row('A4 확인에서 틀린 12/27을 되돌리면 단어 상태', back.status === 'known' ? '아는 단어(확인 전)' : back.status === 'new' ? '새 단어' : back.status)
    expect(back).toMatchObject({ status: 'known', decision: { kind: 'known', at: at('12-20T10:00').getTime() } })
    expect(back.introducedAt).toBeUndefined()
    expect(back.decision?.check).toBeUndefined()
  })
  it('재확인에서 틀린 날을 되돌리면 졸업한 상태로 돌아가고, 그날 연 빈칸과 듣기는 다시 잠근다', async () => {
    const w = await known('acclaim')
    await answer(w, 'meaning', 3, at('12-27T10:00'))
    const grad = await card(w)
    await answer(w, 'meaning', 1, y27('01-29T10:00'))
    await answer(w, 'meaning', 3, y27('01-29T10:12'))
    for (const s of ['spelling', 'listening']) await db.cards.update(`${w.id}|${s}`, { unlocked: 1 })
    go(y27('01-29T20:00'))
    await applyReset('2027-01-29', '2027-01-29')
    expect(await db.words.get(w.id)).toMatchObject({ status: 'known', decision: { check: { ok: true } } })
    expect(md((await card(w)).due)).toBe(md(grad.due))
    expect([(await card(w, 'spelling')).unlocked, (await card(w, 'listening')).unlocked]).toEqual([0, 0])
  })
  it('「겨우」나 힌트로 맞힌 확인은 다시 세도 졸업하지 않는다', async () => {
    const w = await known('acclaim')
    await answer(w, 'meaning', 3, at('12-27T10:00'), true)
    const s = (await card(w)).fsrs.stability
    await answer(w, 'meaning', 3, y27('01-02T10:00'))
    go(y27('01-02T20:00'))
    await applyReset('2027-01-02', '2027-01-02')
    expect((await card(w)).fsrs.stability).toBeCloseTo(s) // 복습일은 간격 흔들기로 며칠 다를 수 있어 안정도로 본다
    expect((await card(w)).grad).toBeUndefined()
  })
  it('빈칸 카드를 맞힌 날을 되돌리면 다시 고르기부터다', async () => {
    const w = word({ lemma: 'ledge' })
    await learned(w, at('12-10T10:00'), { spelling: { s: 0, last: at('12-10T10:00'), due: at('12-20T10:00'), reps: 0 } })
    await db.logs.add({ cardId: `${w.id}|meaning`, wordId: w.id, skill: 'meaning', at: at('12-12T10:00').getTime(), rating: 3, correct: true, ms: 1000 })
    await answer(w, 'spelling', 1, at('12-20T10:00'))
    await answer(w, 'spelling', 2, at('12-21T10:00'))
    expect((await card(w, 'spelling')).spelled).toBe(1)
    go(at('12-21T20:00'))
    await applyReset('2026-12-21', '2026-12-21')
    expect((await card(w, 'spelling')).spelled).toBeUndefined()
    expect(S.askByChoice(await card(w, 'spelling'))).toBe(true)
  })
})

describe('복습하던 단어의 카드를 새로 만들지 않는다', () => {
  const long = { meaning: { s: 40, last: at('12-01T10:00'), due: y27('01-10T10:00') } }
  const oldLog = (w: Word) => db.logs.add({ cardId: `${w.id}|meaning`, wordId: w.id, skill: 'meaning', at: at('12-01T10:00').getTime(), rating: 3, correct: true, ms: 1000 })
  const x = { w: 'acclaim', ko: '찬사' }
  it('「몇 년 전 오늘」에서 아는 단어를 「모르는 단어로」 바꾸면 기억은 그대로 두고 오늘 복습에 낸다', async () => {
    const w = word({ lemma: 'acclaim' })
    await learned(w, at('11-01T10:00'), long)
    await oldLog(w)
    const t = at('12-27T10:00')
    go(t)
    await db.words.update(w.id, { status: 'known', decision: { kind: 'known', at: at('12-10T10:00').getTime(), via: 'words' } })
    const u = await saveMet(x, { en: 'It won wide acclaim.', enKo: '' }, t)
    const c = await card(w)
    const s = c.fsrs.stability
    expect(c.due).toBeLessThanOrEqual(t.getTime())
    await answer(w, 'meaning', 3, new Date(t.getTime() + 60_000))
    row('A6 「몇 년 전 오늘」에서 다시 외우기로 한 뒤 바로 맞히면 다음 복습', md((await card(w)).due))
    expect(u.how).toBe('pull')
    expect(s).toBe(40)
    expect(days((await card(w)).due, t)).toBeGreaterThan(30)
  })
  it('확인을 아직 안 한 아는 단어는 처음부터 외운다', async () => {
    const w = word({ lemma: 'acclaim' })
    go(at('12-20T10:00'))
    await db.words.put(w)
    await S.introduceWord(w, { asKnown: true, checkInDays: 7, via: 'check' })
    go(at('12-21T10:00'))
    expect((await saveMet(x, { en: 'It won wide acclaim.', enKo: '' }, at('12-21T10:00'))).how).toBe('intro')
    expect(await db.words.get(w.id)).toMatchObject({ status: 'learning', decision: { kind: 'learn', via: 'today' } })
  })
  it('「외울게요로」 바꿨다가 같은 날 「알아요로」 되돌려도 카드가 그대로다', async () => {
    const w = word({ lemma: 'acclaim' })
    await learned(w, at('11-01T10:00'), long)
    await oldLog(w)
    const t = at('12-27T10:00')
    go(t)
    await db.words.update(w.id, { status: 'known', introducedAt: undefined, decision: { kind: 'known', at: at('11-01T10:00').getTime(), via: 'intro', check: { at: at('12-01T10:00').getTime(), ok: true } } })
    expect(await S.flipDecision((await db.words.get(w.id))!, 'learn', t)).toBe(0)
    expect(await S.flipDecision((await db.words.get(w.id))!, 'known', new Date(t.getTime() + 3_600_000))).toBe(0)
    const c = await card(w)
    row('A6 「외울게요로」 눌렀다가 「알아요로」 되돌린 단어의 안정도', `${Math.round(c.fsrs.stability)}일`)
    expect(c.fsrs).toMatchObject({ reps: 5, stability: 40 })
  })
  it('미룬 단어를 「외울게요로」 바꾸면 미루기도 풀린다', async () => {
    const w = word({ lemma: 'acclaim' })
    await learned(w, at('11-01T10:00'), long)
    go(at('12-27T10:00'))
    await db.words.update(w.id, { status: 'known', decision: { kind: 'known', at: 0, via: 'words' } })
    await snoozeWord(w.id, y27('03-27T10:00').getTime())
    await S.flipDecision((await db.words.get(w.id))!, 'learn', at('12-27T10:00'))
    expect((await db.words.get(w.id))?.snoozeUntil).toBeUndefined()
    expect((await card(w)).due).toBeLessThanOrEqual(at('12-27T10:00').getTime())
  })
})

describe('졸업 표시는 안정도를 올려 준 카드에만', () => {
  it('오래 배운 단어를 아는 단어로 옮긴 뒤 틀려도 실제 기억을 버리지 않는다', async () => {
    const w = word({ lemma: 'acclaim' })
    await learned(w, at('08-01T10:00'), { meaning: { s: 60, last: at('10-28T10:00'), due: at('12-27T10:00'), reps: 8 } })
    await db.words.update(w.id, { status: 'known', decision: { kind: 'known', at: at('12-01T10:00').getTime(), via: 'words' } })
    await answer(w, 'meaning', 3, at('12-27T10:00'))
    const c = await card(w)
    expect(c.fsrs.stability).toBeGreaterThan(60)
    const back = new Date(c.due)
    await answer(w, 'meaning', 1, back)
    await answer(w, 'meaning', 3, new Date(back.getTime() + 11 * 60_000))
    const after = await card(w)
    row('A7 오래 배운 단어를 한 번 틀리고 다시 맞힌 뒤 안정도와 간격', `${after.fsrs.stability.toFixed(1)}일, ${days(after.due, back).toFixed(1)}일`)
    expect(c.grad).toBeUndefined()
    // 간격은 흔들기로 며칠씩 달라져 안정도로 본다. 처음 틀린 카드처럼 다시 시작하면 0.4일 안팎이다
    expect(after.fsrs.stability).toBeGreaterThan(2)
  })
  it('올려 준 카드와 예전에 딱 33일로 올려 둔 카드에는 표시한다', async () => {
    const w = word({ lemma: 'acclaim' })
    go(at('12-27T10:00'))
    await db.words.put(w)
    const c = await S.introduceWord(w, { asKnown: true, now: at('12-27T10:00') })
    const g = graduateCard({ ...c, fsrs: { ...c.fsrs, reps: 1, stability: 4 } }, at('12-27T10:00'))
    expect(g.grad).toBe(at('12-27T10:00').getTime())
    const { grad: _g, ...old } = g
    expect(graduateCard(old, at('12-27T10:00')).grad).toBe(at('12-27T10:00').getTime())
    expect(graduateCard(g, at('12-28T10:00')).grad).toBe(at('12-28T10:00').getTime())
  })
})
