import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, setKV } from '@/db/db'
import type { CardRow } from '@/data/types'
import { appWordMap, ensureOxford, originalOf } from '@/data/load'
import { editSenses, type SlotMap } from '@/data/senses'
import { moveSenseCards, planSenseMove } from './senseCards'
import { schedulerPromise } from './scheduler'
import { log, word } from './testkit'

/*
 * 뜻을 지우거나 순서를 바꾸면 「다른 뜻」 카드와 답 기록도 같은 뜻을 따라간다 (12/24, Duet V1)
 */
const DAY = 86_400_000
const NOW = new Date('2026-12-24T10:00:00').getTime()
const W = 'bug#n'

async function card(slot: number, reps: number, due: number, wordId = W): Promise<CardRow> {
  const sched = await schedulerPromise
  const fsrs = { ...sched.newCard({ now: new Date(NOW) }), reps, dueAt: new Date(due) }
  return slot === 0
    ? { id: `${wordId}|meaning`, wordId, skill: 'meaning', unlocked: 1, due, fsrs }
    : { id: `${wordId}|sense${slot - 1}`, wordId, skill: 'sense', sense: slot - 1, unlocked: 1, due, fsrs }
}
const move = (to: SlotMap) => db.transaction('rw', db.cards, db.logs, () => moveSenseCards(W, to))
const cards = async () => Object.fromEntries((await db.cards.toArray()).map((c) => [c.id.split('|')[1], [c.sense, c.fsrs.reps, c.due]]))
const logIds = async () => (await db.logs.orderBy('at').toArray()).map((l) => l.cardId.split('|')[1])

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
  await db.cards.bulkPut([await card(0, 9, NOW + 60 * DAY), await card(1, 3, NOW + 5 * DAY), await card(2, 7, NOW + 9 * DAY)])
  await db.logs.bulkAdd([log({ wordId: W, at: 1 }), log({ wordId: W, at: 2, skill: 'sense', cardId: `${W}|sense0` }), log({ wordId: W, at: 3, skill: 'sense', cardId: `${W}|sense1` })])
})

describe('moveSenseCards', () => {
  it('두 뜻의 순서를 바꾸면 카드와 기록이 서로 자리를 바꾼다', async () => {
    await move([0, 2, 1])
    expect(await cards()).toEqual({ meaning: [undefined, 9, NOW + 60 * DAY], sense0: [0, 7, NOW + 9 * DAY], sense1: [1, 3, NOW + 5 * DAY] })
    expect(await logIds()).toEqual(['meaning', 'sense1', 'sense0'])
  })

  it('앞의 뜻을 지우면 뒤 카드가 그 번호로 오고, 지운 뜻의 기록과 섞이지 않는다', async () => {
    const m = planSenseMove(await db.cards.toArray(), [0, undefined, 1])
    expect(m.lost.map((c) => c.id)).toEqual([`${W}|sense0`])
    await move([0, undefined, 1])
    expect(await cards()).toEqual({ meaning: [undefined, 9, NOW + 60 * DAY], sense0: [0, 7, NOW + 9 * DAY] })
    expect(await logIds()).toEqual(['meaning', 'sense-old', 'sense0'])
  })

  it('따로 외우던 뜻이 대표가 되면 뜻 카드가 그 뜻의 복습일로 당겨진다', async () => {
    const m = planSenseMove(await db.cards.toArray(), [1, 0, 2])
    expect(m.toMain).toHaveLength(1)
    expect(m.lost).toHaveLength(0)
    await move([1, 0, 2])
    expect(await cards()).toEqual({ meaning: [undefined, 9, NOW + 5 * DAY], sense1: [1, 7, NOW + 9 * DAY] })
  })

  it('두 뜻이 합쳐지면 더 많이 복습한 카드가 남는다', async () => {
    await move([0, 1, 1])
    expect(await cards()).toEqual({ meaning: [undefined, 9, NOW + 60 * DAY], sense0: [0, 7, NOW + 9 * DAY] })
  })

  it('자리가 그대로면 아무것도 바꾸지 않는다', async () => {
    const before = [await db.cards.toArray(), await db.logs.toArray()]
    await move([0, 1, 2])
    expect([await db.cards.toArray(), await db.logs.toArray()]).toEqual(before)
  })
})

describe('ensureOxford — 뜻을 고친 단어', () => {
  it('예전 판에서 어긋난 그림과 카드를 바로잡고, 없는 뜻을 가리키는 카드는 뺀다', async () => {
    // 뜻이 셋 이상이고 셋째 뜻에 그림이 있는 앱 단어를 골라, 예전 판처럼 둘째 뜻만 지운다 (그림 번호는 그대로 남음)
    const id = [...(await appWordMap()).values()].find((o) => o.senses?.length === 3 && o.senseImg?.['2'])!.id
    const app = (await originalOf(id))!
    const broken = word({ ...app, id, userEdited: true, moreSenses: app.moreSenses!.slice(1) } as never)
    await db.words.put(broken)
    // 셋째 뜻의 카드(이제 목록 밖 번호)와, 앱 자료에도 없는 번호의 카드
    await db.cards.bulkPut([await card(2, 5, NOW, id), await card(9, 2, NOW, id)])
    await setKV('oxfordVersion', '')
    await ensureOxford()
    const w = (await db.words.get(id))!
    expect(w.senseImg?.['1']).toBe(app.senseImg!['2'])
    expect(w.moreSenses).toEqual(broken.moreSenses)
    expect(w).toMatchObject({ senseFrom: [app.ko, ...broken.moreSenses!.map((s) => s.ko)] })
    expect((await db.cards.where('wordId').equals(id).toArray()).map((c) => [c.id, c.sense, c.fsrs.reps])).toEqual([[`${id}|sense0`, 0, 5]])
    // 지금 판에서 고친 결과와 같다
    expect(editSenses({ ...broken, ...app }, { ko: app.ko, moreSenses: broken.moreSenses }, app).word.senseImg).toEqual(w.senseImg)
  })
})
