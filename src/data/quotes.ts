/*
 * 홈 맨 위 「오늘의 한 줄」: 날짜마다 하나씩 돌아가며 보여 준다.
 * 오래된 속담·격언만 쓴다 (출처가 불분명한 현대 인물 인용은 넣지 않음). 한글은 직접 옮김.
 */
export const QUOTES: { en: string; ko: string }[] = [
  { en: 'Little by little, one travels far.', ko: '조금씩 가도 멀리 간다.' },
  { en: 'Practice makes perfect.', ko: '연습이 완벽을 만든다.' },
  { en: "Rome wasn't built in a day.", ko: '로마는 하루아침에 세워지지 않았다.' },
  { en: 'It does not matter how slowly you go, as long as you do not stop.', ko: '멈추지만 않으면 얼마나 천천히 가든 상관없다.' },
  { en: 'A journey of a thousand miles begins with a single step.', ko: '천 리 길도 한 걸음부터.' },
  { en: 'Slow and steady wins the race.', ko: '느려도 꾸준하면 이긴다.' },
  { en: 'Well begun is half done.', ko: '시작이 반이다.' },
  { en: 'Repetition is the mother of learning.', ko: '반복은 배움의 어머니다.' },
  { en: "Where there's a will, there's a way.", ko: '뜻이 있는 곳에 길이 있다.' },
  { en: 'Fall seven times, stand up eight.', ko: '일곱 번 넘어지면 여덟 번 일어나라.' },
  { en: 'The best time to plant a tree was twenty years ago. The second best time is now.', ko: '나무를 심기 가장 좋은 때는 20년 전이었고, 그다음으로 좋은 때는 지금이다.' },
  { en: 'Knowledge is power.', ko: '아는 것이 힘이다.' },
  { en: 'Every expert was once a beginner.', ko: '전문가도 한때는 다 초보였다.' },
  { en: 'Great things are done by a series of small things brought together.', ko: '큰일은 작은 일이 모여 이루어진다.' },
  { en: 'Little drops of water make the mighty ocean.', ko: '작은 물방울이 모여 큰 바다가 된다.' },
  { en: 'What we learn with pleasure we never forget.', ko: '즐겁게 배운 것은 잊히지 않는다.' },
  { en: 'Progress, not perfection.', ko: '완벽보다 나아가는 것.' },
  { en: 'Small steps every day add up.', ko: '날마다 내딛는 작은 걸음이 쌓인다.' },
  { en: 'One word at a time.', ko: '한 번에 한 단어씩.' },
  { en: "Today's effort is tomorrow's skill.", ko: '오늘의 노력이 내일의 실력이 된다.' },
  { en: 'He who asks is a fool for five minutes; he who does not ask remains a fool forever.', ko: '묻는 사람은 5분 바보, 묻지 않는 사람은 평생 바보.' },
  { en: 'An investment in knowledge pays the best interest.', ko: '지식에 투자하면 가장 큰 이자가 붙는다.' },
  { en: 'Learning is a treasure that will follow its owner everywhere.', ko: '배움은 어디든 주인을 따라다니는 보물이다.' },
  { en: 'The roots of education are bitter, but the fruit is sweet.', ko: '배움의 뿌리는 쓰지만 열매는 달다.' },
  { en: 'Constant dripping wears away the stone.', ko: '낙숫물이 댓돌을 뚫는다.' },
  { en: 'Do a little every day.', ko: '매일 조금씩.' },
  { en: 'Even the longest day has its end.', ko: '아무리 긴 하루도 끝이 있다.' },
  { en: 'You learn something every day if you pay attention.', ko: '주의를 기울이면 날마다 뭔가를 배운다.' },
]

/** 날짜로 고르는 오늘의 한 줄 (하루 동안 같은 문장) */
export function quoteOfDay(d = new Date()): { en: string; ko: string } {
  const day = Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000)
  return QUOTES[day % QUOTES.length]
}

/** 상황에 맞는 응원 한 줄과 키위 동작 (시간대는 src/lib/slots.ts) */
export function cheer(o: { allDone: boolean; cardsToday: number; streak: number; slot: 'morning' | 'lunch' | 'evening' | null; hour?: number }): {
  text: string
  kiwi: 'gladhop' | 'cheernod' | 'eager' | 'breath' | 'doze'
} {
  const h = o.hour ?? new Date().getHours()
  if (o.allDone) return { text: '오늘 몫 끝! 잘했어요', kiwi: 'gladhop' }
  if (o.slot === 'morning') return { text: o.cardsToday ? '출근길 한 판 더?' : '출근길 한 판, 가볍게', kiwi: 'eager' }
  if (o.slot === 'lunch') return { text: '점심 먹고 한 판', kiwi: 'breath' }
  if (o.slot === 'evening') return { text: '퇴근길 마무리 한 판', kiwi: 'cheernod' }
  if (h >= 22 || h < 6) return { text: '자기 전 10분만', kiwi: 'doze' }
  if (o.cardsToday > 0) return { text: '조금만 더 하면 끝', kiwi: 'cheernod' }
  if (o.streak >= 2) return { text: `${o.streak}일째, 오늘도 이어 가요`, kiwi: 'eager' }
  if (h < 11) return { text: '좋은 아침이에요', kiwi: 'eager' }
  return { text: '오늘도 한 걸음씩', kiwi: 'breath' }
}
