import { db, dropLogs } from '@/db/db'
import type { CardRow } from '@/data/types'
import type { SlotMap } from '@/data/senses'
import { reviveCard } from './scheduler'

/*
 * 「다른 뜻」 카드 옮기기 (12/24, Duet V1): 뜻 목록이 바뀌면 카드도 같은 뜻을 따라간다. 뜻 자리는 data/senses.ts 와 같다(0 = 대표 뜻).
 * 뜻 카드(대표 뜻)는 옮기지 않는다: 아는 단어 판단·졸업·빈칸 카드 열기가 모두 이 카드에 걸려 있어 「단어의 카드」로 둔다.
 */

export interface SenseMove {
  /** 다른 번호로 옮긴 카드 */
  put: CardRow[]
  /** 없앨 카드 (지운 뜻, 다른 뜻에 합쳐진 뜻, 대표가 된 뜻) */
  drop: CardRow[]
  /** 대표 뜻이 된 카드: 이제 뜻 카드가 묻는다 */
  toMain: CardRow[]
  /** 뜻을 지워서 복습 기록이 같이 없어지는 카드 (저장하기 전에 물어볼 것) */
  lost: CardRow[]
}

const senseId = (wordId: string, slot: number) => `${wordId}|sense${slot - 1}`

/** 어떤 카드가 어디로 가나 (DB 는 안 건드림) */
export function planSenseMove(cards: CardRow[], to: SlotMap): SenseMove {
  const out: SenseMove = { put: [], drop: [], toMain: [], lost: [] }
  const taken = new Set<number>()
  // 두 뜻이 하나로 합쳐지면 더 많이 복습한 카드를 남긴다
  for (const c of cards.filter((x) => x.skill === 'sense').sort((a, b) => b.fsrs.reps - a.fsrs.reps)) {
    const slot = to[(c.sense ?? -1) + 1]
    if (slot !== undefined && slot > 0 && !taken.has(slot)) {
      taken.add(slot)
      out.put.push({ ...c, id: senseId(c.wordId, slot), sense: slot - 1 })
      continue
    }
    out.drop.push(c)
    if (slot === 0) out.toMain.push(c)
    else if (slot === undefined && c.fsrs.reps > 0) out.lost.push(c)
  }
  return out
}

/**
 * 뜻 자리가 바뀐 단어의 「다른 뜻」 카드와 답 기록을 옮긴다. words 를 고치는 트랜잭션(cards·logs 포함) 안에서 부른다.
 * 답 기록은 지우지 않는다. 없어진 뜻의 기록은 `단어|sense-old` 로 옮겨, 그 번호를 새로 쓰는 카드의 기록과 섞이지 않게 한다
 */
export async function moveSenseCards(wordId: string, to: SlotMap): Promise<void> {
  const cards = await db.cards.where('wordId').equals(wordId).toArray()
  const m = planSenseMove(cards, to)
  if (!m.drop.length && m.put.every((c) => cards.some((x) => x.id === c.id && x.sense === c.sense)) && to.every((s, i) => s === i)) return
  await db.cards.bulkDelete(cards.filter((c) => c.skill === 'sense').map((c) => c.id))
  await db.cards.bulkPut(m.put)
  // 따로 외우던 뜻이 대표가 되면 뜻 카드가 그 뜻을 묻는다 → 그 뜻의 복습일이 더 이르면 뜻 카드를 당긴다
  const main = cards.find((c) => c.skill === 'meaning')
  const due = Math.min(...m.toMain.map((c) => c.due))
  if (main && due < main.due) await db.cards.put({ ...main, due, fsrs: { ...reviveCard(main.fsrs), dueAt: new Date(due) } })
  const logs = await db.logs.where('wordId').equals(wordId).and((l) => l.skill === 'sense').toArray()
  dropLogs()
  await db.logs.bulkPut(
    logs.flatMap((l) => {
      const n = /\|sense(\d+)$/.exec(l.cardId)?.[1]
      if (n === undefined) return []
      const slot = to[Number(n) + 1]
      const cardId = slot ? senseId(wordId, slot) : `${wordId}|sense-old`
      return cardId === l.cardId ? [] : [{ ...l, cardId }]
    }),
  )
}
