import { db } from '@/db/db'
import { startOfToday } from '@/lib/utils'
import { dropWidgetAnswers, readWidgetAnswers } from '@/native/widget'
import { reviveCard } from './scheduler'
import { isSnoozed } from './snooze'

/*
 * 위젯 「단어 카드」의 알았어 · 몰랐어 (12/9).
 * 위젯에서 단어를 보고 뜻을 떠올린 뒤 고른 결과를 앱을 열 때 받아 온다 (native/widget.ts readWidgetAnswers).
 * - 몰랐어: 그 단어 뜻 카드를 오늘 복습 맨 앞으로 당긴다 (due = 오늘 0시).
 *   FSRS 기억 상태는 그대로 두고 순서만 바꾼다. 위젯은 대충 누를 수도 있어서 기록(logs)·정답률에는 넣지 않는다
 *   이미 밀린 카드(오늘 전)는 그대로 둔다 (이미 앞에 있다). 오늘 0시로 두면 「밀린 복습」 수도 늘지 않는다
 *   아직 안 배운 단어면 새 단어 차례의 맨 앞으로 (AddWord 의 「맨 앞으로」와 같은 값)
 * - 알았어: 복습 날짜를 당기지 않는다 (진짜 기준은 앱 안 시험). 그래서 위젯을 많이 눌러도 기록이 부풀지 않는다
 */
export interface WidgetAnswer {
  id: string
  known: boolean
  at: number
}

/**
 * 위젯에서 고른 답을 읽어 넣고, 넣은 뒤에 위젯 목록에서 뺀다. 앞당긴 카드 수를 돌려준다.
 * 12/27: 예전엔 읽자마자 비워서, 넣기 전에 앱이 꺼지거나 저장에 실패하면 「몰랐어」가 사라졌다.
 * 넣고 나서 빼기 전에 꺼지면 다음에 한 번 더 넣는다: 그래도 같은 결과다 (이미 앞에 있거나, 그 뒤에 복습한 단어는 건너뜀)
 */
export async function pullWidgetAnswers(now = new Date()): Promise<number> {
  const xs = await readWidgetAnswers()
  if (!xs.length) return 0
  try {
    const n = await applyWidgetAnswers(xs, now)
    await dropWidgetAnswers(xs)
    return n
  } catch (e) {
    console.warn('위젯 답을 넣지 못했다. 다음에 다시 넣는다', e)
    return 0
  }
}

/** 몰랐던 단어를 오늘 복습 앞으로. 앞당긴 카드 수를 돌려준다 */
export async function applyWidgetAnswers(answers: WidgetAnswer[], now = new Date()): Promise<number> {
  const today0 = startOfToday(now)
  /** 단어마다 마지막으로 「몰랐어」를 누른 때 */
  const unknown = new Map<string, number>()
  for (const a of answers) if (!a.known && a.id) unknown.set(a.id, Math.max(a.at, unknown.get(a.id) ?? 0))
  if (!unknown.size) return 0
  // 읽고 고쳐 쓰기를 한 트랜잭션에서 (Duet B10): 사이에 학습 화면의 답(applyReview)이 같은 카드를 쓰면 낡은 카드로 덮어 그 답의 FSRS 갱신을 잃을 수 있었다
  return db.transaction('rw', db.cards, db.words, async () => {
    let pulled = 0
    for (const [id, at] of unknown) {
      const card = await db.cards.get(`${id}|meaning`)
      // 배우는 단어가 없을 때 위젯은 새 단어를 보여 준다: 카드가 없으니 새 단어 차례의 맨 앞으로 (12/28: 「다음 학습 때 먼저 나와요」라고 하고 버렸다)
      const w = card ? undefined : await db.words.get(id)
      if (w?.status === 'new') {
        await db.words.update(id, { priority: -(at || now.getTime()) })
        pulled++
        continue
      }
      if (!card || card.unlocked !== 1 || card.due <= today0) continue
      // 「당분간 안 보기」로 미룬 단어는 정한 날까지 그대로 (12/28)
      if (isSnoozed(await db.words.get(id), now.getTime())) continue
      const fsrs = reviveCard(card.fsrs)
      // 위젯에서 누른 뒤에 앱에서 이미 복습한 단어는 당기지 않는다 (폰 시계가 앞섰을 때 한 복습은 빼고)
      const seen = fsrs.lastReviewAt?.getTime() ?? 0
      if (at && seen > at && seen <= now.getTime()) continue
      await db.cards.put({ ...card, due: today0, fsrs: { ...fsrs, dueAt: new Date(today0) } })
      pulled++
    }
    return pulled
  })
}
