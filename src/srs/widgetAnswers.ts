import { db } from '@/db/db'
import { startOfToday } from '@/lib/utils'
import { reviveCard } from './scheduler'

/*
 * 위젯 「단어 카드」의 알았어 · 몰랐어 (12/9).
 * 위젯에서 단어를 보고 뜻을 떠올린 뒤 고른 결과를 앱을 열 때 받아 온다 (native/widget.ts takeWidgetAnswers).
 * - 몰랐어: 그 단어 뜻 카드를 오늘 복습 맨 앞으로 당긴다 (due = 오늘 0시).
 *   FSRS 기억 상태는 그대로 두고 순서만 바꾼다. 위젯은 대충 누를 수도 있어서 기록(logs)·정답률에는 넣지 않는다
 *   이미 밀린 카드(오늘 전)는 그대로 둔다 (이미 앞에 있다). 오늘 0시로 두면 「밀린 복습」 수도 늘지 않는다
 * - 알았어: 복습 날짜를 당기지 않는다 (진짜 기준은 앱 안 시험). 그래서 위젯을 많이 눌러도 기록이 부풀지 않는다
 */
export interface WidgetAnswer {
  id: string
  known: boolean
  at: number
}

/** 몰랐던 단어를 오늘 복습 앞으로. 앞당긴 카드 수를 돌려준다 */
export async function applyWidgetAnswers(answers: WidgetAnswer[], now = new Date()): Promise<number> {
  const today0 = startOfToday(now)
  const unknown = [...new Set(answers.filter((a) => !a.known && a.id).map((a) => a.id))]
  if (!unknown.length) return 0
  // 읽고 고쳐 쓰기를 한 트랜잭션에서 (Duet B10): 사이에 학습 화면의 답(applyReview)이 같은 카드를 쓰면 낡은 카드로 덮어 그 답의 FSRS 갱신을 잃을 수 있었다
  return db.transaction('rw', db.cards, async () => {
    let pulled = 0
    for (const id of unknown) {
      const card = await db.cards.get(`${id}|meaning`)
      if (!card || card.unlocked !== 1 || card.due <= today0) continue
      const fsrs = reviveCard(card.fsrs)
      await db.cards.put({ ...card, due: today0, fsrs: { ...fsrs, dueAt: new Date(today0) } })
      pulled++
    }
    return pulled
  })
}
