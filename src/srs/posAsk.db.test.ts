import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { Rating } from 'ts-fsrs'
import { db, getKV } from '@/db/db'
import type { CardRow, Word } from '@/data/types'
import { answerPosAsk, findPosAsk, posAskLeft, uncountPosAsk } from './posAsk'
import { DEEP_ASK_PER_DAY } from './pos'
import { applyReview, restoreSnapshot } from './session'
import { word } from './testkit'

/*
 * 다른 품사 한 번 묻기 (12/23): 찾기, 답 적기, 되돌리기
 */
const NOW = new Date('2026-12-24T10:00:00')
const DAY = 86_400_000

/** 복습 중인 카드의 기억 상태 (FSRS-7 은 안정도가 둘이라 둘 다 채운다) */
const reviewed = (stability: number, reps: number, last: number, due: number) =>
  ({ state: 2, reps, lapses: 0, stability, difficulty: 5, dueAt: new Date(due), lastReviewAt: new Date(last), scheduledDays: Math.round((due - last) / DAY), learningStep: 0, stabilityFast: 1, scheduleStatus: 'review' }) as never

/** 뜻 카드 (stability 일, reps 번 답함) */
const meaning = async (wordId: string, stability: number, reps = 3): Promise<CardRow> => ({ id: `${wordId}|meaning`, wordId, skill: 'meaning', unlocked: 1, due: NOW.getTime(), fsrs: reviewed(stability, reps, NOW.getTime() - DAY, NOW.getTime()) })

const charge = (): Word => word({ lemma: 'charge', pos: 'n', ko: '요금', status: 'learning', moreSenses: [{ ko: '청구하다', pos: 'v' }], examples: [{ en: 'There is no [charge].', ko: '요금이 없다.' }] })

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
})

describe('findPosAsk', () => {
  it('대표 뜻이 단단해지면 뜻이 다른 다른 품사 뜻을 찾는다', async () => {
    const w = charge()
    await db.words.put(w)
    expect(await findPosAsk(w.id, await meaning(w.id, 3), NOW, true)).toBeNull()
    const found = await findPosAsk(w.id, await meaning(w.id, 9), NOW, true)
    expect(found?.ask).toEqual({ kind: 'sense', key: 's:청구하다', sense: 0, pos: 'v', ko: '청구하다' })
  })
  it('이미 그 뜻 카드가 있으면 묻지 않는다', async () => {
    const w = charge()
    await db.words.put(w)
    const c = await meaning(w.id, 9)
    await db.cards.put({ ...c, id: `${w.id}|sense0`, skill: 'sense', sense: 0 })
    expect(await findPosAsk(w.id, c, NOW, true)).toBeNull()
  })
  it('하루 몫을 다 쓰면 묻지 않는다', async () => {
    const w = charge()
    await db.words.put(w)
    const c = await meaning(w.id, 9)
    const found = (await findPosAsk(w.id, c, NOW, true))!
    for (let i = 0; i < DEEP_ASK_PER_DAY; i++) await answerPosAsk(w, found.ask, { ok: true, grade: Rating.Good, ms: 1000 }, NOW)
    expect(await posAskLeft(NOW, true)).toBe(0)
    await db.words.update(w.id, { posAsk: undefined })
    expect(await findPosAsk(w.id, c, NOW, true)).toBeNull()
    // 되돌린 물음은 오늘 몫에서 빠진다
    await uncountPosAsk(NOW)
    expect(await posAskLeft(NOW, true)).toBe(1)
    expect(await findPosAsk(w.id, c, NOW, true)).not.toBeNull()
    // 다음 날은 다시 묻는다
    expect(await findPosAsk(w.id, c, new Date(NOW.getTime() + DAY), true)).not.toBeNull()
  })
})

describe('answerPosAsk: 다른 품사 뜻', () => {
  it('알면 기록만 남기고 카드는 만들지 않는다', async () => {
    const w = charge()
    await db.words.put(w)
    const { ask } = (await findPosAsk(w.id, await meaning(w.id, 9), NOW, true))!
    await answerPosAsk(w, ask, { ok: true, grade: Rating.Good, ms: 1200 }, NOW)
    expect((await db.words.get(w.id))?.posAsk).toEqual([{ k: 's:청구하다', at: NOW.getTime(), ok: true }])
    expect(await db.cards.count()).toBe(0)
    expect(await getKV('posAskDay', null)).toEqual({ day: '2026-12-24', n: 1 })
  })
  it('모르면 그 뜻만 묻는 카드를 내일부터 낸다', async () => {
    const w = charge()
    await db.words.put(w)
    const c = await meaning(w.id, 9)
    const { ask } = (await findPosAsk(w.id, c, NOW, true))!
    await answerPosAsk(w, ask, { ok: false, grade: Rating.Again, ms: 4000 }, NOW)
    const made = await db.cards.get(`${w.id}|sense0`)
    expect(made).toMatchObject({ skill: 'sense', sense: 0, unlocked: 1 })
    expect(made!.due).toBe(new Date('2026-12-25T00:00:00').getTime())
    expect(new Date(made!.fsrs.dueAt).getTime()).toBe(made!.due)
    expect((await db.words.get(w.id))?.posAsk).toEqual([{ k: 's:청구하다', at: NOW.getTime(), ok: false }])
    // 다시 묻지 않는다
    expect(await findPosAsk(w.id, c, NOW, true)).toBeNull()
  })
  it('그 뜻 카드가 자리 잡으면 아는 뜻으로 바뀐다', async () => {
    const w = charge()
    await db.words.put(w)
    const { ask } = (await findPosAsk(w.id, await meaning(w.id, 9), NOW, true))!
    await answerPosAsk(w, ask, { ok: false, grade: Rating.Again, ms: 4000 }, NOW)
    const made = (await db.cards.get(`${w.id}|sense0`))!
    // 안정도가 4일을 넘게 된 복습
    const ripe: CardRow = { ...made, due: NOW.getTime() + 8 * DAY, fsrs: { ...made.fsrs, ...(reviewed(6, 3, NOW.getTime() + 2 * DAY, NOW.getTime() + 8 * DAY) as object) } }
    await db.cards.put(ripe)
    await applyReview(ripe, Rating.Good, true, 1500, new Date(NOW.getTime() + 8 * DAY))
    // 물은 시각은 그대로, 자리 잡은 시각은 따로 (기록 되돌리기가 물은 날을 알 수 있게, 12/25)
    expect((await db.words.get(w.id))?.posAsk).toEqual([{ k: 's:청구하다', at: NOW.getTime(), ok: true, okAt: NOW.getTime() + 8 * DAY }])
  })
})

describe('answerPosAsk: 뜻 줄기가 같은 다른 품사 줄', () => {
  const pair = () => [word({ lemma: 'check', pos: 'v', ko: '확인하다', status: 'learning' }), word({ lemma: 'check', pos: 'n', ko: '확인, 수표' })]

  it('알면 그 단어를 「알아요」로 빼고 확인까지 맞힌 것으로 친다', async () => {
    const [verb, noun] = pair()
    await db.words.bulkPut([verb, noun])
    const { ask } = (await findPosAsk(verb.id, await meaning(verb.id, 9), NOW))!
    expect(ask).toMatchObject({ kind: 'twin', key: 'w:check#n' })
    const { snap } = await answerPosAsk(verb, ask, { ok: true, grade: Rating.Good, ms: 1500, sess: 7, log: { win: 'w', turned: true } }, NOW)
    const got = (await db.words.get(noun.id))!
    expect(got.status).toBe('known')
    expect(got.decision).toMatchObject({ kind: 'known', via: 'pos', check: { ok: true } })
    const card = (await db.cards.get(`${noun.id}|meaning`))!
    // 졸업: 다음 확인은 한 달쯤 뒤, 빈칸과 듣기 카드는 잠긴 채
    expect(card.grad).toBe(NOW.getTime())
    expect(card.due - NOW.getTime()).toBeGreaterThanOrEqual(30 * DAY)
    expect((await db.cards.where('wordId').equals(noun.id).toArray()).filter((c) => c.unlocked === 1).map((c) => c.skill)).toEqual(['meaning'])
    // 그 단어 뜻 카드의 첫 답으로 남고, 학습 화면이 넘긴 것(판 번호, 화면 꼴, 접거나 폈나)도 같이 적힌다
    expect(await db.logs.where('wordId').equals(noun.id).toArray()).toMatchObject([{ cardId: `${noun.id}|meaning`, correct: true, fmt: 'card', sess: 7, win: 'w', turned: true }])
    expect((await db.words.get(verb.id))?.posAsk).toEqual([{ k: 'w:check#n', at: NOW.getTime(), ok: true }])
    // 되돌리면 새 단어로 돌아간다
    await restoreSnapshot(snap!)
    expect((await db.words.get(noun.id))?.status).toBe('new')
    expect(await db.cards.where('wordId').equals(noun.id).count()).toBe(0)
    expect(await db.logs.where('wordId').equals(noun.id).count()).toBe(0)
  })
  it('모르면 그대로 두고 다시 묻지 않는다', async () => {
    const [verb, noun] = pair()
    await db.words.bulkPut([verb, noun])
    const c = await meaning(verb.id, 9)
    const { ask } = (await findPosAsk(verb.id, c, NOW))!
    const { snap } = await answerPosAsk(verb, ask, { ok: false, grade: Rating.Again, ms: 3000 }, NOW)
    expect(snap).toBeUndefined()
    expect((await db.words.get(noun.id))?.status).toBe('new')
    expect(await db.cards.count()).toBe(0)
    expect(await findPosAsk(verb.id, c, NOW)).toBeNull()
  })
})
