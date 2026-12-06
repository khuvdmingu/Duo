import { palText } from '@/components/clawd'

/*
 * 홈 맨 위 「오늘의 한 줄」: 1시간마다 하나씩 돌아가며 보여 준다 (새벽 1시~8시는 그대로).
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
  { en: 'Practice is the best of all instructors.', ko: '연습은 모든 스승 가운데 가장 좋은 스승이다.' },
  { en: 'Patience is bitter, but its fruit is sweet.', ko: '참을성은 쓰지만 그 열매는 달다.' },
  { en: 'Haste makes waste.', ko: '서두르면 일을 그르친다.' },
  { en: 'Better late than never.', ko: '늦더라도 안 하는 것보다 낫다.' },
  { en: 'No pain, no gain.', ko: '수고 없이는 얻는 것도 없다.' },
  { en: 'Actions speak louder than words.', ko: '말보다 행동이 더 크게 말한다.' },
  { en: 'Every day is a school day.', ko: '날마다 배우는 날이다.' },
  { en: 'Live and learn.', ko: '살면서 배운다.' },
  { en: 'The early bird catches the worm.', ko: '일찍 일어나는 새가 벌레를 잡는다.' },
  { en: 'Use it or lose it.', ko: '쓰지 않으면 잃는다.' },
  { en: 'Step by step, the ladder is climbed.', ko: '사다리는 한 칸씩 오른다.' },
  { en: 'Drop by drop, the bucket fills.', ko: '한 방울씩 떨어져 양동이가 찬다.' },
  { en: 'Knowledge is a treasure, but practice is the key to it.', ko: '지식은 보물이고, 연습은 그 보물 상자의 열쇠다.' },
  { en: 'There is no royal road to learning.', ko: '배움에는 지름길이 없다.' },
  { en: 'You never know until you try.', ko: '해 보기 전에는 모른다.' },
  { en: 'Nothing ventured, nothing gained.', ko: '해 보지 않으면 얻는 것도 없다.' },
  { en: 'Strike while the iron is hot.', ko: '쇠는 달았을 때 두드려라.' },
  { en: "Don't put off until tomorrow what you can do today.", ko: '오늘 할 수 있는 일을 내일로 미루지 마라.' },
  { en: 'Tomorrow is often the busiest day of the week.', ko: '내일은 대개 한 주에서 가장 바쁜 날이다.' },
  { en: 'Experience is the teacher of all things.', ko: '경험은 모든 것의 스승이다.' },
  { en: 'Fortune favors the bold.', ko: '행운은 용감한 사람 편이다.' },
  { en: 'A good beginning makes a good ending.', ko: '시작이 좋으면 끝도 좋다.' },
  { en: 'Little strokes fell great oaks.', ko: '작은 도끼질이 큰 참나무를 쓰러뜨린다.' },
  { en: 'Diligence is the mother of good luck.', ko: '부지런함은 행운의 어머니다.' },
  { en: 'Every day is a new beginning.', ko: '날마다 새로 시작이다.' },
  { en: 'One today is worth two tomorrows.', ko: '오늘 하루는 내일 이틀만큼 값지다.' },
  { en: 'Habit is second nature.', ko: '습관은 제2의 천성이다.' },
  { en: 'Make hay while the sun shines.', ko: '해 뜰 때 건초를 말려라.' },
  { en: 'Even a small star shines in the darkness.', ko: '작은 별도 어둠 속에서는 빛난다.' },
  { en: 'Without haste, but without rest.', ko: '서두르지 말되, 쉬지도 말라.' },
  { en: 'Something is better than nothing.', ko: '조금이라도 하는 게 안 하는 것보다 낫다.' },
  { en: 'Time and tide wait for no man.', ko: '세월은 사람을 기다려 주지 않는다.' },
  { en: 'Great oaks from little acorns grow.', ko: '큰 참나무도 작은 도토리에서 자란다.' },
  { en: 'The more you practice, the luckier you get.', ko: '연습할수록 운도 따른다.' },
  { en: 'Mistakes are the stepping stones to learning.', ko: '실수는 배움으로 가는 징검다리다.' },
  { en: 'A word a day keeps forgetting away.', ko: '하루 한 단어면 잊어버리지 않는다.' },
]

/** 깨어 있는 시간: 오전 8시~밤 12시대(0시 포함) 17칸. 새벽 1시~8시는 잠자는 시간이라 바뀌지 않는다 */
const AWAKE_FROM = 8
const AWAKE_SLOTS = 17

/**
 * 1시간마다 바뀌는 한 줄. 잠자는 시간(새벽 1시~8시)엔 밤 12시대 문장을 그대로 둔다.
 * 순서는 섞되(목록 길이와 서로소인 보폭) 한 바퀴 돌 때까지 같은 문장이 다시 나오지 않는다.
 */
export function quoteNow(d = new Date()): { en: string; ko: string } {
  let day = Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000)
  const h = d.getHours()
  let slot = h - AWAKE_FROM
  if (h < AWAKE_FROM) {
    // 0시~7시: 전날의 마지막 칸(밤 12시대)
    day -= 1
    slot = AWAKE_SLOTS - 1
  }
  const n = QUOTES.length
  const step = [37, 41, 43, 47, 53].find((p) => n % p !== 0) ?? 1
  return QUOTES[((day * AWAKE_SLOTS + slot) * step) % n]
}

/** 다음에 한 줄이 바뀌는 시각까지 남은 ms (잠자는 시간엔 오전 8시까지) */
export function msToNextQuote(d = new Date()): number {
  const next = new Date(d)
  next.setMinutes(0, 0, 0)
  next.setHours(d.getHours() + 1)
  if (next.getHours() >= 1 && next.getHours() < AWAKE_FROM) next.setHours(AWAKE_FROM)
  return Math.max(1000, next.getTime() - d.getTime() + 500)
}

/** 상황에 맞는 응원 한 줄과 키위 동작 (시간대는 src/lib/slots.ts) */
/** 앱을 열 때마다 바뀌는 값 (한 번 연 동안은 같은 말을 유지) */
const OPEN_SEED = Math.floor(Math.random() * 1_000_000)

export function cheer(o: { allDone: boolean; cardsToday: number; streak: number; slot: 'morning' | 'lunch' | 'evening' | null; hour?: number; seed?: number }): {
  text: string
  kiwi: 'gladhop' | 'cheernod' | 'eager' | 'breath' | 'doze'
} {
  const h = o.hour ?? new Date().getHours()
  // 앱을 열 때마다(홈에 올 때마다) 다른 말: seed 가 바뀌면 고르는 줄도 바뀐다
  const seed = o.seed ?? OPEN_SEED
  const one = (xs: string[]) => palText(xs[seed % xs.length])
  if (o.allDone)
    return {
      text: one(['오늘 몫 끝! 키위가 춤춰요', '다 했어요! 퇴근 도장 쾅', '오늘 숙제 끝, 내일 또 봐요', '오늘의 단어 다 잡았어요', '이 정도면 오늘 영어는 내 편', '끝! 이제 맘 편히 쉬어요']),
      kiwi: 'gladhop',
    }
  if (o.slot === 'morning')
    return {
      text: o.cardsToday
        ? one(['한 판 더? 아직 정거장 남았잖아요', '내리기 전에 한 판만 더', '출근 전에 하나 더 챙겨 가요'])
        : one(['출근길 한 판, 커피보다 빨라요', '지하철 두 정거장이면 끝나요', '출근 도장 찍고 가요', '아침 단어가 하루를 깨워요', '눈 뜬 김에 단어도 깨워요', '회사 가기 전에 영어 먼저']),
      kiwi: 'eager',
    }
  if (o.slot === 'lunch')
    return { text: one(['밥 먹고 단어 디저트 어때요', '점심시간 5분이면 충분해요', '소화도 시킬 겸 한 판', '커피 한 모금, 단어 한 개', '오후 회의 전에 머리 데우기', '점심 산책 대신 단어 산책']), kiwi: 'breath' }
  if (o.slot === 'evening')
    return { text: one(['퇴근길 마무리 한 판', '오늘의 종점은 단어역', '퇴근길 지하철은 단어 열차', '집에 가는 길, 단어도 데려가요', '오늘 하루 마무리는 복습으로', '피곤해도 1분 퀴즈는 할 수 있어요']), kiwi: 'cheernod' }
  if (h >= 22 || h < 6)
    return {
      text: one(['자기 전 10분, 꿈에서 복습돼요', '키위도 졸린데 딱 10분만', '눈 감기 전에 다섯 단어만', '잠들기 전 단어는 오래 남아요', '이불 속에서 한 판 어때요', '오늘 밤 꿈은 영어로 꿔요', '졸리면 1분 퀴즈만 해도 충분해요']),
      kiwi: 'doze',
    }
  if (o.cardsToday > 0) return { text: one(['조금만 더 하면 오늘 끝!', '여기서 멈추면 아쉽잖아요', '절반 왔어요, 조금만 더', '흐름 탔을 때 한 판 더']), kiwi: 'cheernod' }
  if (o.streak >= 2)
    return { text: one([`${o.streak}일째 연속! 끊기엔 아까워요`, `연속 ${o.streak}일, 키위가 세고 있어요`, `${o.streak}일 연속, 오늘도 이어 가요`, `${o.streak}일째 출석! 습관이 되는 중`]), kiwi: 'eager' }
  if (h < 11) return { text: one(['좋은 아침! 단어 한 숟갈?', '상쾌한 아침, 단어도 상쾌하게', '아침 10분이 저녁 1시간이에요']), kiwi: 'eager' }
  return { text: one(['오늘도 키위 걸음으로 한 걸음', '영어한테 발목 잡히지 말자', '한 단어씩, 천천히 꾸준히', '오늘 외운 단어가 시험 날 나와요', 'DET 135점을 향해 한 걸음', '틈날 때 한 판, 그게 실력이에요']), kiwi: 'breath' }
}

/** 연속 정답 알림 (3, 5, 10, 15, 20, … 에서) */
export function comboLine(n: number): string {
  if (n === 3) return '🔥 3연속! 손 풀렸네요'
  if (n === 5) return '🔥 5연속! 오늘 좀 되는 날'
  if (n === 10) return '🔥 10연속! 단어들이 줄 서요'
  if (n === 20) return palText('🔥 20연속! 키위가 놀랐어요')
  return `🔥 ${n}연속! 멈출 수가 없네요`
}

/** 새 단어 10개마다 */
export function newWordsLine(n: number): string {
  if (n === 10) return '🌱 새 단어 10개 돌파!'
  if (n === 20) return '🌱 20개! 오늘 단어 부자'
  if (n === 30) return '🌱 30개! 머릿속 단어장이 두꺼워져요'
  if (n === 40) return '🌱 40개! 오늘 몫 클리어 각'
  return `🌱 새 단어 ${n}개!`
}
