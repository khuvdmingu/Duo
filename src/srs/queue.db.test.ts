import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/* 학습 줄 세우기 buildQueue (DB 를 읽어서 fake-indexeddb 로). 위젯 답은 가짜로 바꿔 끼운다 */
const widget = vi.hoisted(() => ({ answers: [] as { id: string; known: boolean; at: number }[] }))
vi.mock('@/native/widget', () => ({
  readWidgetAnswers: async () => widget.answers,
  dropWidgetAnswers: async () => {
    widget.answers = []
  },
}))

import { db } from '@/db/db'
import { Rating } from './scheduler'
import { buildQueue, introduceWord } from './session'
import { word } from './testkit'

const DAY = 86_400_000

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
  widget.answers = []
})

describe('buildQueue — 위젯 「몰랐어」 (12/10 Q5)', () => {
  it('홈을 안 거치고 바로 학습에 들어와도 위젯에서 몰랐던 단어가 오늘 복습에 든다', async () => {
    const now = Date.now()
    const w = word({ id: 'sturdy#a', lemma: 'sturdy', pos: 'a', level: 'B2' })
    await db.words.put(w)
    await introduceWord(w, { now: new Date(now - 3 * DAY) })
    // 뜻 카드는 열흘 뒤 복습 예정
    const card = (await db.cards.get('sturdy#a|meaning'))!
    await db.cards.put({ ...card, due: now + 10 * DAY, fsrs: { ...card.fsrs, reps: 2, dueAt: new Date(now + 10 * DAY) } })
    expect((await buildQueue(now, { newCount: 0 })).some((q) => q.kind === 'review' && q.card.wordId === 'sturdy#a')).toBe(false)

    widget.answers = [{ id: 'sturdy#a', known: false, at: now }]
    const q = await buildQueue(now, { newCount: 0 })
    expect(q.some((x) => x.kind === 'review' && x.card.id === 'sturdy#a|meaning')).toBe(true)
  })
})

describe('applyReview — 첫 답 상한 (12/10 P1)', () => {
  it('새 단어 첫 뜻 답이 「바로 앎」이어도 「알았음」으로 넣는다: 다음 복습 5일 안쪽, 철자·듣기 안 열림, 기록에 표시', async () => {
    const { applyReview } = await import('./session')
    const { Rating, reviveCard } = await import('./scheduler')
    const now = new Date('2026-12-10T09:00:00')
    const w = word({ id: 'brisk#a', lemma: 'brisk', pos: 'a', level: 'B2' })
    await db.words.put(w)
    await introduceWord(w, { now })
    const m = (await db.cards.get('brisk#a|meaning'))!
    const out = await applyReview({ ...m, fsrs: reviveCard(m.fsrs) }, Rating.Easy, true, 900, new Date(now.getTime() + 600_000), undefined, undefined, undefined, { fmt: 'card' })
    expect((out.card.due - now.getTime()) / DAY).toBeLessThan(10) // 「바로 앎」이면 54일 (간격 흔들기가 있어 4.8일 언저리)
    expect(out.unlockedNow).toBe(false)
    expect((await db.cards.get('brisk#a|spelling'))!.unlocked).toBe(0)
    const [l] = await db.logs.where('wordId').equals('brisk#a').toArray()
    expect(l).toMatchObject({ rating: Rating.Good, capped: true })
  })
  it('빈칸 카드 첫 답도 「알았음」까지만 (「바로 앎」이면 140일 넘게 → 「알았음」 몇 주)', async () => {
    const { applyReview } = await import('./session')
    const { Rating, reviveCard } = await import('./scheduler')
    const now = new Date('2026-12-10T09:00:00')
    const w = word({ id: 'gleam#v', lemma: 'gleam', pos: 'v', level: 'B2' })
    await db.words.put(w)
    await introduceWord(w, { now })
    const s = (await db.cards.get('gleam#v|spelling'))!
    const out = await applyReview({ ...s, unlocked: 1, fsrs: reviveCard(s.fsrs) }, Rating.Easy, true, 2000, now)
    expect((out.card.due - now.getTime()) / DAY).toBeLessThan(60) // 알았음 37.6일 ± 흔들기, 바로 앎이면 331일
  })
})

describe('easyStrictNow — 한 번 켜지면 유지 (12/10)', () => {
  it('KV 에 남아 있으면 기록이 없어도 켜져 있다', async () => {
    const { easyStrictNow } = await import('./session')
    const { setKV } = await import('@/db/db')
    expect(await easyStrictNow()).toBe(false)
    await setKV('easyStrict', true)
    expect(await easyStrictNow()).toBe(true)
  })

  it('켠 지 60일이 지나면 그 뒤의 기록만으로 다시 재서, 정답률이 돌아왔으면 끄고 옛 기록으로 다시 켜지 않는다 (3차 B5)', async () => {
    const { easyStrictNow } = await import('./session')
    const { getKV, setKV } = await import('@/db/db')
    const on = Date.parse('2027-01-10T09:00:00')
    /** 「바로 앎」 뒤 사흘째 복습 40쌍 */
    const pairs = (from: number, ok: boolean) =>
      db.logs.bulkAdd(
        Array.from({ length: 40 }, (_, i) => {
          const c = { cardId: `e${from}-${i}|meaning`, wordId: `e${from}-${i}`, skill: 'meaning' as const, ms: 1000, fmt: 'card' as const }
          return [
            { ...c, at: from + i * 1000, rating: Rating.Easy, correct: true },
            { ...c, at: from + i * 1000 + 3 * DAY, rating: ok ? Rating.Good : Rating.Again, correct: ok },
          ]
        }).flat(),
      )
    await pairs(on - 10 * DAY, false)
    expect(await easyStrictNow(on)).toBe(true)
    expect(await easyStrictNow(on + 59 * DAY)).toBe(true)
    // 60일이 지나도 그 뒤 기록이 모자라면 그대로 둔다
    expect(await easyStrictNow(on + 61 * DAY)).toBe(true)
    await pairs(on + 20 * DAY, true)
    expect(await easyStrictNow(on + 62 * DAY)).toBe(false)
    expect(await getKV('easyStrict', null)).toBe(false)
    // 켜기 전의 나쁜 기록이 아직 90일 안에 있어도 다시 켜지지 않는다
    expect(await easyStrictNow(on + 63 * DAY)).toBe(false)
    await setKV('easyStrict', true)
    expect(await easyStrictNow(on)).toBe(true)
    expect(await getKV('easyStrict', null)).toBe(on)
  })
})

describe('빈칸·듣기 시험 전 3주 당기기 (12/11 3차 결정 ② — 12/10 의 21일 상한 대신)', () => {
  const goalDate = '2027-01-31'
  const goalDay = new Date(`${goalDate}T00:00:00`).getTime()
  const skill = (id: string, due: number, last: number | null, s: 'spelling' | 'listening' = 'spelling') =>
    ({ id: `${id}|${s}`, wordId: id, skill: s, unlocked: 1 as const, due, fsrs: { state: 2, reps: 3, lapses: 0, stability: 60, difficulty: 5, dueAt: new Date(due), lastReviewAt: last === null ? null : new Date(last), scheduledDays: 60, learningStep: 0, stabilityFast: 1, scheduleStatus: 'review' } }) as never
  it('pulledDue: 목표 날짜를 넘는 간격만 시험 전 3주 안의 날로, 3주 안에 이미 봤거나 목표 날짜 전에 오는 카드는 그대로', async () => {
    const { pulledDue, GOAL_PULL_DAYS, GOAL_PULL_SPARE } = await import('./graduate')
    const now = new Date('2026-12-20T09:00:00').getTime()
    const far = skill('far#n', goalDay + 40 * DAY, now - DAY)
    const p = pulledDue(far, goalDate, now)!
    expect(p).toBeGreaterThanOrEqual(goalDay - (GOAL_PULL_DAYS - 1) * DAY)
    expect(p).toBeLessThanOrEqual(goalDay - GOAL_PULL_SPARE * DAY)
    expect(pulledDue(skill('near#n', goalDay - 5 * DAY, now - DAY), goalDate, now)).toBeNull() // 시험 전에 온다
    expect(pulledDue(skill('seen#n', goalDay + 40 * DAY, goalDay - 3 * DAY), goalDate, goalDay - 2 * DAY)).toBeNull() // 3주 안에 봤다
    expect(pulledDue({ ...(far as object), skill: 'meaning' } as never, goalDate, now)).toBeNull() // 뜻 카드는 안 당김
    expect(pulledDue(far, goalDate, goalDay + 2 * DAY)).toBeNull() // 목표 날짜가 지났다
  })
  it('당기는 날은 앞 18일에만 흩는다: 마지막 3일은 밀린 카드가 나오는 날로 비운다 (12/25 결정)', async () => {
    const { pulledDue, GOAL_PULL_DAYS, GOAL_PULL_SPARE } = await import('./graduate')
    const now = new Date('2026-12-20T09:00:00').getTime()
    const windowStart = goalDay - (GOAL_PULL_DAYS - 1) * DAY
    const days = new Set<number>()
    for (let i = 0; i < 600; i++) days.add(Math.round((pulledDue(skill(`w${i}#n`, goalDay + 40 * DAY, now - DAY), goalDate, now)! - windowStart) / DAY))
    expect([...days].sort((a, b) => a - b)).toEqual(Array.from({ length: GOAL_PULL_DAYS - GOAL_PULL_SPARE }, (_, i) => i))
    // 마지막 3일에 들어서도 아직 못 본 카드는 계속 나온다 (당긴 날이 지났으니 오늘 복습에 든다)
    const late = pulledDue(skill('late#n', goalDay + 40 * DAY, now - DAY), goalDate, goalDay - DAY)!
    expect(late).toBeLessThanOrEqual(goalDay - DAY)
  })
  it('selectDue: 당긴 날이 되면 저장된 복습일이 시험 뒤여도 오늘 복습에 든다 · 빈칸 간격엔 더 이상 21일 상한이 없다', async () => {
    const { selectDue, applyReview } = await import('./session')
    const { pulledDue } = await import('./graduate')
    const { setKV } = await import('@/db/db')
    const { Rating, reviveCard, schedulerFor } = await import('./scheduler')
    await setKV('settings', { goalDate })
    const w = word({ id: 'thrive#v', lemma: 'thrive', pos: 'v', level: 'B2', status: 'learning' })
    await db.words.put(w)
    const card = skill('thrive#v', goalDay + 60 * DAY, new Date('2026-12-01T09:00:00').getTime())
    await db.cards.put(card)
    const day = pulledDue(card, goalDate, Date.now())!
    expect((await selectDue(day - DAY)).cards.map((c) => c.id)).not.toContain('thrive#v|spelling')
    expect((await selectDue(day + 3_600_000)).cards.map((c) => c.id)).toContain('thrive#v|spelling')
    // 그날 답하면 FSRS 간격 그대로 (상한 없음) — 시험을 넘어가도 3주 안에 봤으니 다시 안 당긴다
    const free = await schedulerFor('spelling')
    let c = free.newCard({ now: new Date(day - 200 * DAY), cardId: 'thrive#v|spelling' })
    for (let i = 0; i < 4; i++) c = free.review({ card: c, grade: Rating.Good, now: new Date(Math.min(c.dueAt.getTime(), day - DAY)) }).card
    const out = await applyReview({ ...(card as object), fsrs: reviveCard({ ...c, dueAt: new Date(day) }) } as never, Rating.Good, true, 3000, new Date(day + 3_600_000))
    expect((out.card.due - day) / DAY).toBeGreaterThan(21)
    expect((await selectDue(day + 2 * DAY)).cards.map((x) => x.id)).not.toContain('thrive#v|spelling')
  })
})

describe('복습 고르기 — 미뤄 둔 카드·뺀 단어 (12/10 P4)', () => {
  const now = new Date('2026-12-10T09:00:00').getTime()
  const card = (wordId: string, skill: 'meaning' | 'spelling' | 'listening', due: number, state = 2) =>
    ({ id: `${wordId}|${skill}`, wordId, skill, unlocked: 1 as const, due, fsrs: { state, reps: 3, lapses: 0, stability: 10, difficulty: 5, dueAt: new Date(due), lastReviewAt: new Date(due - 10 * DAY), scheduledDays: 10, learningStep: 0, stabilityFast: 1, scheduleStatus: 'review' } }) as never
  it('소리를 끈 날에도 듣기가 그 단어 자리를 차지하지 않아 빈칸 카드가 나온다', async () => {
    const { buildQueue, dueCounts } = await import('./session')
    await db.words.put(word({ id: 'vivid#a', lemma: 'vivid', pos: 'a', level: 'B2', status: 'learning' }))
    // 같은 날 듣기·빈칸이 둘 다 밀림. 듣기가 먼저 (예전엔 듣기가 자리를 차지한 채 미뤄져 빈칸이 안 나왔다)
    await db.cards.bulkPut([card('vivid#a', 'listening', now - 2 * DAY), card('vivid#a', 'spelling', now - DAY)])
    const q = await buildQueue(now, { newCount: 0, silent: true })
    const live = q.filter((x) => x.kind === 'review' && x.card.skill !== 'listening')
    expect(live.map((x) => (x.kind === 'review' ? x.card.id : ''))).toEqual(['vivid#a|spelling'])
    await (await import('@/db/db')).setKV('settings', { muted: true })
    expect(await dueCounts(now)).toMatchObject({ due: 1, held: 0 }) // 듣기는 형제 미루기로 내일 (빈칸을 냈으니)
  })
  it('「카드만」이면 빈칸·듣기는 복습 수·새 단어 계산에서 빠지고 따로 센다, 뺀 단어 카드는 아예 안 센다', async () => {
    const { buildQueue, dueCounts } = await import('./session')
    const { setKV } = await import('@/db/db')
    await db.words.bulkPut([
      word({ id: 'calm#a', lemma: 'calm', pos: 'a', status: 'learning' }),
      word({ id: 'dull#a', lemma: 'dull', pos: 'a', status: 'learning' }),
      word({ id: 'gone#a', lemma: 'gone', pos: 'a', status: 'suspended' }),
    ])
    await db.cards.bulkPut([card('calm#a', 'meaning', now - DAY), card('dull#a', 'spelling', now - DAY), card('gone#a', 'meaning', now - DAY)])
    await setKV('settings', { quizMode: 'card' })
    expect(await dueCounts(now)).toMatchObject({ due: 1, held: 1 })
    const q = await buildQueue(now, { newCount: 0 })
    // 미룬 빈칸 카드는 목록 맨 뒤에 남는다 (학습 중 「자동」으로 바꾸면 나오게), 뺀 단어는 없다
    expect(q.map((x) => (x.kind === 'review' ? x.card.id : x.kind))).toEqual(['calm#a|meaning', 'dull#a|spelling'])
    await setKV('settings', {})
    expect(await dueCounts(now)).toMatchObject({ due: 2, held: 0 })
    // 시작 창에서 바꿔 볼 때: 저장하지 않고도 그 모양의 장수를 안다 (12/22)
    expect(await dueCounts(now, null, 'card')).toMatchObject({ due: 1, held: 1 })
    expect(await dueCounts(now)).toMatchObject({ due: 2, held: 0 })
  })
})

describe('1분 퀴즈 앞당기기 — 「원래 앎」 확인 카드는 안 당김 (12/10 S3)', () => {
  it('방금 「알아요」 한 단어의 확인 카드는 당겨 오지 않는다', async () => {
    const { buildQueue } = await import('./session')
    const now = new Date('2026-12-10T09:00:00')
    const known = word({ id: 'apple2#n', lemma: 'appletwo', level: 'A1' })
    const learn = word({ id: 'pear2#n', lemma: 'peartwo', level: 'B2' })
    await db.words.bulkPut([known, learn])
    await introduceWord(known, { now, asKnown: true, checkInDays: 3 })
    await introduceWord(learn, { now: new Date(now.getTime() - 3 * DAY) })
    const m = (await db.cards.get('pear2#n|meaning'))!
    await db.cards.put({ ...m, due: now.getTime() + 2 * DAY, fsrs: { ...m.fsrs, reps: 1, dueAt: new Date(now.getTime() + 2 * DAY) } })
    const q = await buildQueue(now.getTime() + 60_000, { limit: 10 })
    const ids = q.map((x) => (x.kind === 'review' ? x.card.wordId : ''))
    expect(ids).toContain('pear2#n')
    expect(ids).not.toContain('apple2#n')
  })
})

describe('missSpelling — 직접 연 빈칸 카드 (12/10 S2)', () => {
  it('「원래 앎」 단어라도 철자만 틀리면 열고, 옮기기가 다시 잠그지 않는다', async () => {
    const { missSpelling } = await import('./session')
    const { migrateGraduates } = await import('./graduate')
    const now = new Date('2026-12-10T09:00:00')
    const w = word({ id: 'novel#a', lemma: 'novel', pos: 'a', level: 'A2' })
    await db.words.put(w)
    await introduceWord(w, { now, asKnown: true, checkInDays: 3 })
    await missSpelling('novel#a', 'nouvel', now)
    const sp = (await db.cards.get('novel#a|spelling'))!
    expect(sp).toMatchObject({ unlocked: 1, openedBy: 'miss' })
    await migrateGraduates(now)
    expect((await db.cards.get('novel#a|spelling'))!.unlocked).toBe(1)
  })
})

describe('졸업 규칙 (12/10 결정 ⑩)', () => {
  const setup = async (id: string) => {
    const now = new Date('2026-12-10T09:00:00')
    const w = word({ id, lemma: id.split('#')[0], level: 'A2' })
    await db.words.put(w)
    await introduceWord(w, { now, asKnown: true, checkInDays: 3 })
    return { at: new Date(now.getTime() + 3 * DAY), m: (await db.cards.get(`${id}|meaning`))! }
  }
  it('「겨우」·힌트로 맞힌 확인은 졸업시키지 않는다', async () => {
    const { applyReview } = await import('./session')
    const { Rating, reviveCard } = await import('./scheduler')
    const a = await setup('ox#n')
    const hard = await applyReview({ ...a.m, fsrs: reviveCard(a.m.fsrs) }, Rating.Hard, true, 3000, a.at)
    expect(hard.card.grad).toBeUndefined()
    expect((hard.card.due - a.at.getTime()) / DAY).toBeLessThan(10)
    const b = await setup('yak#n')
    const hinted = await applyReview({ ...b.m, fsrs: reviveCard(b.m.fsrs) }, Rating.Good, true, 3000, b.at, undefined, true)
    expect(hinted.card.grad).toBeUndefined()
    const c = await setup('zebu#n')
    const good = await applyReview({ ...c.m, fsrs: reviveCard(c.m.fsrs) }, Rating.Good, true, 3000, c.at)
    expect(good.card.grad).toBe(c.at.getTime())
    expect((good.card.due - c.at.getTime()) / DAY).toBeGreaterThanOrEqual(30)
    expect((good.card.due - c.at.getTime()) / DAY).toBeLessThanOrEqual(36)
  })
  it('졸업한 카드를 재확인에서 틀리면 부풀린 안정도를 버리고, 재확인 실패를 따로 남긴다', async () => {
    const { applyReview } = await import('./session')
    const { Rating, reviveCard } = await import('./scheduler')
    const c = await setup('gnu#n')
    const good = await applyReview({ ...c.m, fsrs: reviveCard(c.m.fsrs) }, Rating.Good, true, 3000, c.at)
    const at2 = new Date(good.card.due)
    const miss = await applyReview(good.card, Rating.Again, false, 4000, at2)
    expect(miss.card.grad).toBeUndefined()
    expect(miss.card.fsrs.stability).toBeLessThan(3)
    expect(miss.card.fsrs.lapses).toBe(1)
    const w = (await db.words.get('gnu#n'))!
    expect(w.status).toBe('learning')
    expect(w.decision?.check?.ok).toBe(true)
    expect(w.decision?.recheck).toEqual({ at: at2.getTime(), ok: false })
    // 다음 날 한 번 맞혀도 아직 「아는 단어」(복습 2번 넘음 + 안정도 7일)가 아니다
    const again = await applyReview(miss.card, Rating.Good, true, 3000, new Date(at2.getTime() + DAY))
    expect(again.card.fsrs.stability).toBeLessThan(7)
  })
})

describe('3차 1단계 — 졸업 길 (A4) · 재확인 통과 뒤 (B1)', () => {
  const setup = async (id: string) => {
    const now = new Date('2026-12-10T09:00:00')
    const w = word({ id, lemma: id.split('#')[0], level: 'A2' })
    await db.words.put(w)
    await introduceWord(w, { now, asKnown: true, checkInDays: 3 })
    return { at: new Date(now.getTime() + 3 * DAY), m: (await db.cards.get(`${id}|meaning`))! }
  }
  it('확인을 「겨우」로 통과한 단어는 다음 복습을 「알았음」으로 맞히면 그때 졸업한다 (33±3일)', async () => {
    const { applyReview } = await import('./session')
    const { Rating, reviveCard } = await import('./scheduler')
    const { graduateDaysOf } = await import('./graduate')
    const a = await setup('emu#n')
    const hard = await applyReview({ ...a.m, fsrs: reviveCard(a.m.fsrs) }, Rating.Hard, true, 3000, a.at)
    expect(hard.card.grad).toBeUndefined()
    expect((await db.words.get('emu#n'))!.decision?.check?.ok).toBe(true)
    const at2 = new Date(Math.max(hard.card.due, a.at.getTime() + DAY))
    const good = await applyReview(hard.card, Rating.Good, true, 3000, at2)
    expect(good.card.grad).toBe(at2.getTime())
    expect(good.card.due).toBe(at2.getTime() + graduateDaysOf('emu#n') * DAY)
  })
  it('재확인을 통과하면 졸업 표시를 지우고, 그 뒤 틀리면 새 카드가 아니라 FSRS 의 보통 잊음', async () => {
    const { applyReview } = await import('./session')
    const { Rating, reviveCard } = await import('./scheduler')
    const c = await setup('tern#n')
    const grad = await applyReview({ ...c.m, fsrs: reviveCard(c.m.fsrs) }, Rating.Good, true, 3000, c.at)
    expect(grad.card.grad).toBeDefined()
    const at2 = new Date(grad.card.due)
    const pass = await applyReview(grad.card, Rating.Good, true, 3000, at2)
    expect(pass.card.grad).toBeUndefined()
    expect((await db.words.get('tern#n'))!.decision?.recheck).toEqual({ at: at2.getTime(), ok: true })
    // 다시 졸업하지 않는다 (재확인 기록이 있으니)
    const at3 = new Date(pass.card.due)
    const later = await applyReview(pass.card, Rating.Again, false, 3000, at3)
    expect(later.card.fsrs.lapses).toBe(1)
    expect(later.card.fsrs.reps).toBeGreaterThan(2) // 새 카드로 돌리지 않았다
    expect(later.card.fsrs.stability).toBeGreaterThan(3) // 쌓인 안정도에서 FSRS 가 줄인 값
  })
})

describe('3차 B3 — 홈 복습 수가 이어폰 상태를 본다', () => {
  it('「이어폰 없으면 소리 끄기」가 켜져 있고 이어폰이 없으면 듣기 카드는 미룬 쪽으로 센다', async () => {
    const { dueCounts } = await import('./session')
    const { setKV } = await import('@/db/db')
    const now = new Date('2026-12-10T09:00:00').getTime()
    const card = (wordId: string, skill: 'meaning' | 'listening', due: number) =>
      ({ id: `${wordId}|${skill}`, wordId, skill, unlocked: 1 as const, due, fsrs: { state: 2, reps: 3, lapses: 0, stability: 10, difficulty: 5, dueAt: new Date(due), lastReviewAt: new Date(due - 10 * DAY), scheduledDays: 10, learningStep: 0, stabilityFast: 1, scheduleStatus: 'review' } }) as never
    await db.words.bulkPut([word({ id: 'hush#v', lemma: 'hush', pos: 'v', status: 'learning' }), word({ id: 'calmz#a', lemma: 'calmz', pos: 'a', status: 'learning' })])
    await db.cards.bulkPut([card('hush#v', 'listening', now - DAY), card('calmz#a', 'meaning', now - DAY)])
    await setKV('settings', {})
    expect(await dueCounts(now, null)).toMatchObject({ due: 2, held: 0 }) // 모름
    expect(await dueCounts(now, false)).toMatchObject({ due: 1, held: 1 }) // 이어폰 없음
    expect(await dueCounts(now, true)).toMatchObject({ due: 2, held: 0 })
    await setKV('settings', { soundByHeadset: false })
    expect(await dueCounts(now, false)).toMatchObject({ due: 2, held: 0 }) // 설정을 끈 사람은 그대로
    // 12/22 「저녁에는 소리 켜 두기」: 고른 시각부터는 이어폰이 없어도 듣기 카드를 센다. 직접 끈 소리는 저녁에도 꺼짐
    const night = new Date('2026-12-10T21:30:00').getTime()
    await setKV('settings', { eveningSound: true, eveningSoundFrom: 21 })
    expect(await dueCounts(now, false)).toMatchObject({ due: 1, held: 1 })
    expect(await dueCounts(night, false)).toMatchObject({ due: 2, held: 0 })
    await setKV('settings', { eveningSound: true, eveningSoundFrom: 21, muted: true })
    expect(await dueCounts(night, false)).toMatchObject({ due: 1, held: 1 })
  })
})

describe('3차 A2 — 확인 카드 흩기 · 예산 · 밀린 날', () => {
  it('한날 400개를 걸러도 확인 카드가 하루 50장 안팎으로 흩어진다', async () => {
    const { checkDaysOf, screenCheckDaysOf } = await import('./graduate')
    const perDay = new Map<number, number>()
    for (let i = 0; i < 400; i++) {
      const d = screenCheckDaysOf(`w${i}x#n`, i)
      perDay.set(d, (perDay.get(d) ?? 0) + 1)
    }
    expect(Math.max(...perDay.values())).toBeLessThanOrEqual(70)
    expect(Math.min(...perDay.keys())).toBeGreaterThanOrEqual(7)
    expect(Math.max(...perDay.keys())).toBeLessThanOrEqual(28)
    // 학습 중 「알아요」는 대기가 적으면 예전처럼 3일
    expect(checkDaysOf('apple#n', 10, 3)).toBe(3)
    expect(checkDaysOf('apple#n', 2000, 7)).toBe(28)
  })
  it('새 단어 예산은 확인 카드를 거르기 속도로 센다 — 확인 250장이어도 새 단어가 0 이 아니다', async () => {
    const { newWordBudget } = await import('./session')
    const pace = { reviewSec: 10, newWordSec: 25, availMin: 45, doneToday: 0 }
    expect(newWordBudget(50, 250, 0, pace)).toBe(8)
    expect(newWordBudget(50, 250, 0, pace, { n: 250, sec: 8 })).toBe(Math.floor((2700 - 2000) / 25))
  })
  it('밀린 날(300장 넘음)에도 확인 카드가 기억률 0 으로 맨 뒤에 잘리지 않는다', async () => {
    const { selectDue } = await import('./session')
    const now = new Date('2026-12-10T09:00:00').getTime()
    const review = (id: string, r: number) => {
      // 안정도 r 일 · 마지막 복습 r 일 전 → 지금 기억률 0.9 쯤
      const due = now - DAY
      return { id: `${id}|meaning`, wordId: id, skill: 'meaning' as const, unlocked: 1 as const, due, fsrs: { state: 2, reps: 2, lapses: 0, stability: r, difficulty: 5, dueAt: new Date(due), lastReviewAt: new Date(now - 3 * r * DAY), scheduledDays: r, learningStep: 0, stabilityFast: 1, scheduleStatus: 'review' } } as never
    }
    const learn = Array.from({ length: 320 }, (_, i) => word({ id: `bk${i}#n`, lemma: `backlog${i}`, status: 'learning' }))
    const known = Array.from({ length: 20 }, (_, i) => word({ id: `ck${i}#n`, lemma: `checkword${i}`, status: 'known', decision: { kind: 'known', at: 0, via: 'check' } }))
    await db.words.bulkPut([...learn, ...known])
    const sched = await (await import('./scheduler')).schedulerPromise
    await db.cards.bulkPut([
      ...learn.map((w) => review(w.id, 10)),
      ...known.map((w) => ({ id: `${w.id}|meaning`, wordId: w.id, skill: 'meaning' as const, unlocked: 1 as const, due: now - DAY, fsrs: { ...sched.newCard({ now: new Date(now - 8 * DAY) }), dueAt: new Date(now - DAY) } })),
    ])
    const sel = await selectDue(now)
    const top = new Set(sel.cards.slice(0, 300).map((c) => c.wordId))
    expect(known.every((w) => top.has(w.id))).toBe(true)
  })
})

describe('너무 쉬운 「아는 단어」 확인은 미룬다 (12/22)', () => {
  const DAY = 86_400_000
  /** 실력 모델이 준비되게: A1~B1 은 거의 다 알고 B2 는 반쯤 아는 재기 */
  const placed = async () => {
    const { setKV } = await import('@/db/db')
    const { invalidateModel } = await import('./model')
    await setKV('placements', [{ at: 1, levels: { A1: 0.99, A2: 0.97, B1: 0.9, B2: 0.6, C1: 0.4 }, falseAlarm: 0, startLevel: 'B2', estimatedWords: null }])
    invalidateModel()
  }
  const known = async (id: string, level: 'A1' | 'B1' | 'B2', at: number) => {
    const w = word({ id, lemma: id.split('#')[0], level })
    await db.words.put(w)
    await introduceWord(w, { now: new Date(at), asKnown: true, checkInDays: 7, via: 'check' })
  }

  it('목표 밖이고 알 확률이 90% 를 넘는 단어만 미루고, 단어와 기억 상태는 그대로', async () => {
    const { dueCounts, pendingChecks, restEasyChecks } = await import('./session')
    const now = Date.now()
    await known('boy#n', 'A1', now - 8 * DAY)
    await known('environment#n', 'B1', now - 8 * DAY)
    await known('therapy#n', 'B2', now - 8 * DAY)
    await placed()
    const before = (await db.cards.get('boy#n|meaning'))!
    expect((await dueCounts(now)).due).toBe(3)
    expect(await restEasyChecks(now)).toBe(1)
    expect((await dueCounts(now)).due).toBe(2)
    const boy = (await db.cards.get('boy#n|meaning'))!
    expect(boy.due).toBeGreaterThan(now + 179 * DAY)
    expect(boy.fsrs).toEqual(before.fsrs)
    expect((await db.words.get('boy#n'))!.decision?.check).toBeUndefined()
    expect(await pendingChecks(now)).toBe(0) // 멀리 미룬 카드는 확인 날짜를 흩는 폭에 안 들어간다
    expect(await restEasyChecks(now)).toBe(0)
  })

  it('배우는 중인 단어, 「내 실력에 맞춰」를 끈 사람, 기록이 모자란 때는 그대로', async () => {
    const { restEasyChecks } = await import('./session')
    const { setKV } = await import('@/db/db')
    const { invalidateModel } = await import('./model')
    const now = Date.now()
    await known('boy#n', 'A1', now - 8 * DAY)
    invalidateModel()
    expect(await restEasyChecks(now)).toBe(0) // 모델 준비 전
    await placed()
    await setKV('settings', { adaptive: false })
    expect(await restEasyChecks(now)).toBe(0)
    await setKV('settings', {})
    await db.words.update('boy#n', { status: 'learning' })
    expect(await restEasyChecks(now)).toBe(0)
  })
})

describe('onlyEarly — 조금 뒤 다시 볼 카드만 남았나 (12/22 Duet L5)', () => {
  it('모두 조금 뒤 카드일 때만 돌려주고, 지금 낼 카드나 새 단어가 있으면 빈 목록', async () => {
    const { onlyEarly } = await import('./session')
    const now = Date.now()
    const item = (id: string, notBefore: number, practice?: boolean) => ({ kind: 'review' as const, card: { id } as never, word: word({ lemma: id }), notBefore, ...(practice ? { practice } : {}) })
    const later = [item('a', now + 60_000), item('b', now + 600_000)]
    expect(onlyEarly(later, now)).toHaveLength(2)
    expect(onlyEarly([...later, item('c', 0)], now)).toEqual([])
    expect(onlyEarly([...later, { kind: 'intro', word: word() }], now)).toEqual([])
    expect(onlyEarly([...later, item('d', 0, true)], now)).toHaveLength(2) // 채점 없는 카드는 안 센다
    expect(onlyEarly([], now)).toEqual([])
  })
})

describe('rewindRecall — 바퀴의 마지막 소개를 되돌릴 때 (12/22)', () => {
  const rec = (id: string, notBefore = 0, extra = {}) => ({ kind: 'review', card: { id }, word: {}, notBefore, recall: true, ...extra }) as unknown as import('./session').QueueItem
  const mark = { kind: 'recall' } as const
  it('이미 섞어 낸 이번 바퀴 단어를 다시 모으고 표시를 앞에 세운다. 틀려서 나중에 다시 나올 카드는 그대로', async () => {
    const { rewindRecall } = await import('./session')
    const later = rec('old', 5_000)
    const again = rec('p', 0, { practice: true })
    const r = rewindRecall([rec('a'), rec('b'), later, again])
    expect(r.back.map((x) => x.card.id)).toEqual(['a', 'b'])
    expect(r.queue).toEqual([mark, later, again])
  })
  it('표시가 아직 안 지나갔으면 그대로, 섞인 카드도 표시도 없으면 표시만 세운다', async () => {
    const { rewindRecall } = await import('./session')
    const q = [{ kind: 'intro', word: {} } as unknown as import('./session').QueueItem, mark]
    expect(rewindRecall(q)).toEqual({ queue: q, back: [] })
    expect(rewindRecall([])).toEqual({ queue: [mark], back: [] })
  })
})

describe('applyReview — 폰 시계가 뒤로 간 카드 (12/25 QA 2차)', () => {
  it('마지막 복습이 지금보다 늦어도 답이 저장된다 (예전엔 오류가 나서 그 카드의 답이 계속 저장되지 않았다)', async () => {
    const { applyReview } = await import('./session')
    const { Rating, reviveCard } = await import('./scheduler')
    const ahead = new Date('2026-12-27T21:00:00') // 시계를 이틀 앞으로 돌린 채 공부함
    const w = word({ id: 'drift#v', lemma: 'drift', pos: 'v', level: 'B2' })
    await db.words.put(w)
    await introduceWord(w, { now: ahead })
    const m = (await db.cards.get('drift#v|meaning'))!
    const first = await applyReview({ ...m, fsrs: reviveCard(m.fsrs) }, Rating.Good, true, 3000, new Date(ahead.getTime() + 600_000), undefined, undefined, undefined, { fmt: 'card' })
    expect(new Date(first.card.fsrs.lastReviewAt!).getTime()).toBe(ahead.getTime() + 600_000)

    // 시계를 되돌린 뒤 같은 카드를 다시 답한다
    const now = new Date('2026-12-25T13:00:00')
    const stored = (await db.cards.get('drift#v|meaning'))!
    const out = await applyReview({ ...stored, fsrs: reviveCard(stored.fsrs) }, Rating.Good, true, 2500, now, undefined, undefined, undefined, { fmt: 'card' })
    expect(new Date(out.card.fsrs.lastReviewAt!).getTime()).toBe(now.getTime())
    expect(out.card.due).toBeGreaterThan(now.getTime())
    const logs = await db.logs.where('wordId').equals('drift#v').toArray()
    expect(logs).toHaveLength(2)
    expect(logs.map((l) => l.at).sort((a, b) => a - b)).toEqual([now.getTime(), ahead.getTime() + 600_000])
    // 저장된 카드도 지금 기준으로 바뀌었다
    const after = (await db.cards.get('drift#v|meaning'))!
    expect(new Date(after.fsrs.lastReviewAt!).getTime()).toBe(now.getTime())
  })
})
