/*
 * 홈 「단기 목표」 카드의 글 (12/22). 목표 날짜가 지나도 「1월 31일까지」, 「D-0」로 남아 있었다
 * → 지나면 어떻게 끝났는지 말하고, 다음 날짜를 정하게 한다.
 */
export interface GoalHead {
  title: string
  /** 「D-40」, 그날은 「D-day」, 지났으면 없음 */
  dday: string | null
  /** 날짜가 지났나 */
  over: boolean
}

export function goalHead(o: { month: number; day: number; daysLeft: number; ratio: number; known: number; target: number }): GoalHead {
  const date = `${o.month}월 ${o.day}일`
  if (o.daysLeft < 0) return { title: o.target > 0 && o.known >= o.target ? `${date} 목표를 채웠어요!` : `${date} 목표가 끝났어요`, dday: null, over: true }
  return { title: `${date}까지 목표 단어 ${Math.round(o.ratio * 100)}%`, dday: o.daysLeft === 0 ? 'D-day' : `D-${o.daysLeft}`, over: false }
}
