/*
 * 「당분간 안 보기」 (12/27 에 한곳으로 모음): 미루기, 풀기, 지금 미룬 단어인지 보기.
 * 미루면 열린 카드의 복습일(due)만 뒤로 가고, 원래 날짜는 fsrs.dueAt 에 남는다. 풀 때 그 날짜로 돌아간다.
 */
import { db } from '@/db/db'
import type { CardRow, Word } from '@/data/types'

/** 지금 미뤄 둔 단어인가 */
export const isSnoozed = (w: Pick<Word, 'snoozeUntil'> | undefined, now: number): boolean => (w?.snoozeUntil ?? 0) > now

/** 원래 복습일 (미루기 전) */
const ownDue = (c: CardRow, now: number): number => Math.min(c.due, new Date(c.fsrs.dueAt).getTime() || now)

/**
 * 이 단어를 until 까지 복습에서 뺀다. 원래 복습일이 더 뒤인 카드는 그대로. 바뀐 카드를 돌려준다.
 * 이미 미룬 단어면 원래 복습일에서 다시 센다 (12/28: 3달을 미룬 뒤 1주로 바꾸면 안내는 1주인데 카드는 3달 뒤에 남았다)
 */
export async function snoozeWord(wordId: string, until: number, now = Date.now()): Promise<CardRow[]> {
  return db.transaction('rw', db.words, db.cards, async () => {
    const again = isSnoozed(await db.words.get(wordId), now)
    const next = (await db.cards.where('wordId').equals(wordId).toArray()).map((c) => (c.unlocked === 1 ? { ...c, due: Math.max(until, again ? ownDue(c, now) : c.due) } : c))
    await db.cards.bulkPut(next)
    await db.words.update(wordId, { snoozeUntil: until })
    return next
  })
}

/** 미룬 것을 푼다: 열린 카드가 원래 복습일로 돌아간다 (이미 지난 날짜면 바로 복습에 나온다) */
export async function unsnoozeWord(wordId: string, now = Date.now()): Promise<CardRow[]> {
  return db.transaction('rw', db.words, db.cards, async () => {
    const next = (await db.cards.where('wordId').equals(wordId).toArray()).map((c) =>
      c.unlocked === 1 && c.due > now ? { ...c, due: ownDue(c, now) } : c,
    )
    await db.cards.bulkPut(next)
    await db.words.update(wordId, { snoozeUntil: undefined })
    return next
  })
}
