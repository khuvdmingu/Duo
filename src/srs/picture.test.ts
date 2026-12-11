import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { Rating } from 'ts-fsrs'
import { db } from '@/db/db'
import { applyReview, newCardRows } from './session'
import { schedulerPromise } from './scheduler'
import { nextPicPeek, pictureCue, PIC_PEEK_OFF } from './picture'
import { word } from './testkit'

/* 그림으로 묻기 (12/11) */

const img = (cue?: number) => ({ src: 'img/words/x.webp', kind: 'scene' as const, ...(cue === undefined ? {} : { cue }) })
const on = { pictureQuiz: true }

describe('pictureCue — 어떤 카드를 그림으로 내나', () => {
  it('설정을 켜고, 빈칸 문장 카드이고, 그림 단서 등급이 2 인 단어만', () => {
    expect(pictureCue({ image: img(2) }, { skill: 'spelling' }, on)).toBe(true)
    expect(pictureCue({ image: img(2) }, { skill: 'spelling' }, {})).toBe(false) // 기본은 끔
    expect(pictureCue({ image: img(1) }, { skill: 'spelling' }, on)).toBe(false) // 실마리뿐인 그림
    expect(pictureCue({ image: img() }, { skill: 'spelling' }, on)).toBe(false) // 등급 없는 그림
    expect(pictureCue({}, { skill: 'spelling' }, on)).toBe(false) // 그림 없음
    expect(pictureCue({ image: img(2) }, { skill: 'meaning' }, on)).toBe(false) // 뜻 카드는 한글 뜻이 문제의 일부
    expect(pictureCue({ image: img(2) }, { skill: 'listening' }, on)).toBe(false)
  })

  it('한글 뜻을 잇달아 두 번 열어 본 카드는 다시 한글 뜻으로', () => {
    expect(pictureCue({ image: img(2) }, { skill: 'spelling', picPeek: PIC_PEEK_OFF - 1 }, on)).toBe(true)
    expect(pictureCue({ image: img(2) }, { skill: 'spelling', picPeek: PIC_PEEK_OFF }, on)).toBe(false)
  })
})

describe('nextPicPeek — 잇달아 열어 본 횟수', () => {
  it('열어 보면 +1, 그림만 보고 맞히면 0, 그림만 보고 틀리면 그대로, 그림 문제가 아니면 그대로', () => {
    expect(nextPicPeek(undefined, 2, true)).toBe(1)
    expect(nextPicPeek(1, 2, false)).toBe(2)
    expect(nextPicPeek(1, 1, true)).toBe(0)
    expect(nextPicPeek(1, 1, false)).toBe(1)
    expect(nextPicPeek(1, undefined, true)).toBe(1)
    expect(nextPicPeek(undefined, undefined, true)).toBeUndefined()
  })
})

describe('applyReview — 그림 문제 기록', () => {
  beforeEach(async () => {
    await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear()])
  })

  it('답 기록에 pic 을 남기고, 두 번 열어 본 카드는 그림에서 빠진다', async () => {
    const w = word({ id: 'canvas#n', lemma: 'canvas', status: 'learning', image: img(2) })
    await db.words.put(w)
    const now = new Date('2026-12-11T09:00:00+09:00')
    await db.cards.bulkPut(newCardRows(w.id, await schedulerPromise, now).map((c) => ({ ...c, unlocked: 1 as const })))
    const get = async () => (await db.cards.get('canvas#n|spelling'))!
    await applyReview(await get(), Rating.Good, true, 3000, now, undefined, undefined, undefined, { fmt: 'type', pic: 2 })
    expect((await get()).picPeek).toBe(1)
    expect(pictureCue(w, await get(), on)).toBe(true)
    await applyReview(await get(), Rating.Good, true, 3000, new Date(now.getTime() + 86_400_000), undefined, undefined, undefined, { fmt: 'type', pic: 2 })
    expect((await get()).picPeek).toBe(2)
    expect(pictureCue(w, await get(), on)).toBe(false)
    expect((await db.logs.toArray()).map((l) => l.pic)).toEqual([2, 2])
    // 한글 뜻으로 낸 답은 횟수를 건드리지 않는다
    await applyReview(await get(), Rating.Good, true, 3000, new Date(now.getTime() + 2 * 86_400_000), undefined, undefined, undefined, { fmt: 'type' })
    expect((await get()).picPeek).toBe(2)
  })

  it('그림만 보고 맞히면 횟수가 0 으로 돌아간다', async () => {
    const w = word({ id: 'kneel#v', lemma: 'kneel', pos: 'v', status: 'learning', image: img(2) })
    await db.words.put(w)
    const now = new Date('2026-12-11T09:00:00+09:00')
    await db.cards.bulkPut(newCardRows(w.id, await schedulerPromise, now).map((c) => ({ ...c, unlocked: 1 as const, ...(c.skill === 'spelling' ? { picPeek: 1 } : {}) })))
    await applyReview((await db.cards.get('kneel#v|spelling'))!, Rating.Good, true, 3000, now, undefined, undefined, undefined, { fmt: 'type', pic: 1 })
    expect((await db.cards.get('kneel#v|spelling'))!.picPeek).toBe(0)
  })
})
