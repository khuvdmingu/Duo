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
  { en: 'Many a little makes a mickle.', ko: '티끌 모아 태산.' },
  { en: 'Every cloud has a silver lining.', ko: '먹구름에도 은빛 테두리가 있다.' },
  { en: 'Many hands make light work.', ko: '백지장도 맞들면 낫다.' },
  { en: 'All things are difficult before they are easy.', ko: '쉬워지기 전에는 무엇이든 어렵다.' },
  { en: "If at first you don't succeed, try, try again.", ko: '처음에 안 되면 하고 또 해 보라.' },
  { en: 'Learn to walk before you run.', ko: '뛰기 전에 걷는 법부터 배워라.' },
  { en: 'The proof of the pudding is in the eating.', ko: '푸딩 맛은 먹어 봐야 안다.' },
  { en: 'Tomorrow never comes.', ko: '내일은 끝내 오지 않는다.' },
  { en: "It's never too late to learn.", ko: '배우기에 너무 늦은 때는 없다.' },
  { en: 'Lost time is never found again.', ko: '잃어버린 시간은 다시 찾을 수 없다.' },
  { en: 'A stitch in time saves nine.', ko: '제때 한 바늘이 나중 아홉 바늘을 던다.' },
  { en: 'The darkest hour is just before the dawn.', ko: '해 뜨기 직전이 가장 어둡다.' },
  { en: 'Nothing is impossible to a willing heart.', ko: '하려는 마음 앞에 불가능은 없다.' },
  { en: 'Better to light a candle than to curse the darkness.', ko: '어둠을 탓하느니 촛불 하나를 켜라.' },
  { en: 'Every dog has its day.', ko: '쥐구멍에도 볕 들 날 있다.' },
  { en: 'After a storm comes a calm.', ko: '폭풍이 지나면 고요가 온다.' },
  { en: "It's a long lane that has no turning.", ko: '아무리 긴 길도 언젠가는 굽어진다.' },
  { en: "Don't cry over spilt milk.", ko: '엎지른 우유를 두고 울지 마라.' },
  { en: 'To err is human.', ko: '실수하니까 사람이다.' },
  { en: 'Make haste slowly.', ko: '천천히 서둘러라.' },
  { en: 'Every little helps.', ko: '작은 것도 다 보탬이 된다.' },
  { en: 'Patience is a virtue.', ko: '참을성은 미덕이다.' },
  { en: 'Good things come to those who wait.', ko: '좋은 일은 기다리는 사람에게 온다.' },
  { en: 'It is never too late to mend.', ko: '고치기에 늦은 때는 없다.' },
  { en: 'Never say die.', ko: '절대 포기한다고 말하지 마라.' },
  { en: 'Keep calm and carry on.', ko: '침착하게, 하던 대로 계속.' },
  { en: 'Better to wear out than to rust out.', ko: '녹슬어 없어지느니 닳아 없어지는 게 낫다.' },
  { en: 'Feather by feather the goose is plucked.', ko: '깃털 하나씩 뽑다 보면 거위 털도 다 뽑힌다.' },
  { en: 'By learning you will teach; by teaching you will learn.', ko: '배우면 가르치게 되고, 가르치면 배우게 된다.' },
  { en: "There's no time like the present.", ko: '지금만 한 때는 없다.' },
  { en: 'Forewarned is forearmed.', ko: '미리 알면 미리 대비할 수 있다.' },
  { en: 'First things first.', ko: '중요한 것부터 먼저.' },
  { en: "Don't bite off more than you can chew.", ko: '씹을 수 있는 만큼만 베어 물어라.' },
  { en: 'Seize the day.', ko: '오늘을 붙잡아라.' },
  { en: 'Hard work conquers all.', ko: '노력은 모든 것을 이긴다.' },
  { en: 'Even Homer sometimes nods.', ko: '원숭이도 나무에서 떨어진다.' },
  { en: 'Tomorrow is another day.', ko: '내일은 내일의 해가 뜬다.' },
  { en: 'Old habits die hard.', ko: '몸에 밴 습관은 쉽게 안 없어진다.' },
  { en: 'Practice is better than precept.', ko: '백 마디 가르침보다 한 번 해 보는 게 낫다.' },
  { en: 'Variety is the spice of life.', ko: '다양함은 삶의 양념이다.' },
  { en: 'All work and no play makes Jack a dull boy.', ko: '공부만 하고 놀지 않으면 바보가 된다.' },
  { en: 'A change is as good as a rest.', ko: '기분 전환은 쉬는 것만큼 좋다.' },
  { en: 'Early to bed and early to rise makes a man healthy, wealthy, and wise.', ko: '일찍 자고 일찍 일어나면 건강하고 부유하고 지혜로워진다.' },
  { en: 'Sleep on it.', ko: '하룻밤 자고 다시 생각해 보라.' },
  { en: 'A word to the wise is enough.', ko: '현명한 사람에겐 한마디면 충분하다.' },
  { en: 'Well done is better than well said.', ko: '말 잘하는 것보다 잘 해내는 게 낫다.' },
  { en: 'Easier said than done.', ko: '말이야 쉽지, 하기는 어렵다.' },
  { en: 'Little and often fills the purse.', ko: '조금씩 자주 넣으면 지갑이 찬다.' },
  { en: 'Third time lucky.', ko: '세 번째엔 된다.' },
  { en: 'As you sow, so shall you reap.', ko: '뿌린 대로 거둔다.' },
  { en: 'Procrastination is the thief of time.', ko: '미루기는 시간 도둑이다.' },
  { en: 'Better an egg today than a hen tomorrow.', ko: '내일의 암탉보다 오늘의 달걀이 낫다.' },
  { en: 'When in Rome, do as the Romans do.', ko: '로마에 가면 로마법을 따르라.' },
  { en: 'One swallow does not make a summer.', ko: '제비 한 마리가 왔다고 여름이 되진 않는다.' },
  { en: 'Little by little, the bird builds its nest.', ko: '새도 조금씩 둥지를 짓는다.' },
  { en: 'No rose without a thorn.', ko: '가시 없는 장미는 없다.' },
  { en: 'Every path has its puddle.', ko: '어느 길에나 웅덩이는 있다.' },
  { en: 'The cat in gloves catches no mice.', ko: '장갑 낀 고양이는 쥐를 못 잡는다.' },
  { en: 'Out of sight, out of mind.', ko: '눈에서 멀어지면 마음에서도 멀어진다.' },
  { en: 'Opportunity seldom knocks twice.', ko: '기회는 좀처럼 두 번 찾아오지 않는다.' },
  { en: 'Every day is not Sunday.', ko: '날마다 일요일은 아니다.' },
  { en: 'A watched pot never boils.', ko: '지켜보는 냄비는 끓지 않는다.' },
  { en: 'What is learned in the cradle is carried to the grave.', ko: '세 살 버릇 여든까지 간다.' },
  { en: 'When one door shuts, another opens.', ko: '한쪽 문이 닫히면 다른 쪽 문이 열린다.' },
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
  // 한 장도 안 푼 날은 남은 것이 0이어도 끝낸 날이 아니다 (12/28: 「복습만」에 복습이 없는 날 아침부터 「오늘도 해냈어요」)
  if (o.allDone && o.cardsToday > 0)
    return {
      text: one(['오늘 몫 끝! 키위가 춤춰요', '다 했어요! 퇴근 도장 쾅', '오늘 숙제 끝, 내일 또 봐요', '오늘의 단어 다 잡았어요', '이 정도면 오늘 영어는 내 편', '끝! 이제 맘 편히 쉬어요', '오늘 할당량 완료, 박수 짝짝', '단어들이 오늘은 항복했어요', '내일의 나한테 선물 하나 줬어요', '끝! 오늘은 자랑해도 돼요', '오늘도 해냈어요, 키위가 뿌듯해요', '완주! 남은 시간은 다 내 거예요']),
      kiwi: 'gladhop',
    }
  if (o.slot === 'morning')
    return {
      text: o.cardsToday
        ? one(['한 판 더? 아직 정거장 남았잖아요', '내리기 전에 한 판만 더', '출근 전에 하나 더 챙겨 가요', '몸 풀렸으니 한 판 더 가요', '환승하기 전에 하나만 더', '아침 기세 그대로 한 판 더'])
        : one(['출근길 한 판, 커피보다 빨라요', '지하철 두 정거장이면 끝나요', '출근 도장 찍고 가요', '아침 단어가 하루를 깨워요', '눈 뜬 김에 단어도 깨워요', '회사 가기 전에 영어 먼저', '출근길 폰 구경, 단어로 바꿔요', '아침 공기처럼 상쾌한 한 판', '엘리베이터 기다리며 한 단어', '오늘 첫 단어, 키위가 골라 놨어요', '버스 오기 전에 한 판 끝', '아침 단어는 하루 종일 따라와요']),
      kiwi: 'eager',
    }
  if (o.slot === 'lunch')
    return { text: one(['밥 먹고 단어 디저트 어때요', '점심시간 5분이면 충분해요', '소화도 시킬 겸 한 판', '커피 한 모금, 단어 한 개', '오후 회의 전에 머리 데우기', '점심 산책 대신 단어 산책', '밥처럼 단어도 꼭꼭 씹어요', '식후 졸음은 퀴즈로 깨워요', '메뉴 고르듯 단어도 골라 봐요', '양치하고 한 판, 개운하게', '점심 수다 대신 영어 수다', '오후 시작 전에 단어 충전']), kiwi: 'breath' }
  if (o.slot === 'evening')
    return { text: one(['퇴근길 마무리 한 판', '오늘의 종점은 단어역', '퇴근길 지하철은 단어 열차', '집에 가는 길, 단어도 데려가요', '오늘 하루 마무리는 복습으로', '피곤해도 1분 퀴즈는 할 수 있어요', '수고했어요, 딱 한 판만 더', '집 도착 전에 오늘 몫 끝내요', '퇴근 도장 옆에 단어 도장', '저녁 먹기 전에 단어 한 입', '오늘 본 단어 한 번 더 훑어요', '노을 보며 단어 몇 개 어때요']), kiwi: 'cheernod' }
  if (h >= 22 || h < 6)
    return {
      text: one(['자기 전 10분, 꿈에서 복습돼요', '키위도 졸린데 딱 10분만', '눈 감기 전에 다섯 단어만', '잠들기 전 단어는 오래 남아요', '이불 속에서 한 판 어때요', '오늘 밤 꿈은 영어로 꿔요', '졸리면 1분 퀴즈만 해도 충분해요', '자는 동안 뇌가 정리해 줘요', '양 대신 단어를 세어 봐요', '불 끄기 전에 딱 한 판', '키위는 하품 중, 같이 한 판만', '오늘 마지막 단어로 하루 닫기', '폰 내려놓기 전에 복습 한 번', '내일 아침의 나를 위해 5분']),
      kiwi: 'doze',
    }
  if (o.cardsToday > 0) return { text: one(['조금만 더 하면 오늘 끝!', '여기서 멈추면 아쉽잖아요', '절반 왔어요, 조금만 더', '흐름 탔을 때 한 판 더', '시동 걸렸으니 쭉 가요', '방금 그 기세 그대로 한 판', '오늘 몫이 손짓하고 있어요', '거의 다 왔어요, 키위가 기다려요']), kiwi: 'cheernod' }
  if (o.streak >= 2)
    return { text: one([`${o.streak}일째 연속! 끊기엔 아까워요`, `연속 ${o.streak}일, 키위가 세고 있어요`, `${o.streak}일 연속, 오늘도 이어 가요`, `${o.streak}일째 출석! 습관이 되는 중`, `${o.streak}일 쌓은 탑, 오늘도 한 층`, `연속 ${o.streak}일, 오늘 빼먹으면 섭해요`, `${o.streak}일 연속! 영어랑 친해지는 중`, `${o.streak}일째, 키위가 달력에 동그라미 쳐요`]), kiwi: 'eager' }
  if (h < 11) return { text: one(['좋은 아침! 단어 한 숟갈?', '상쾌한 아침, 단어도 상쾌하게', '아침 10분이 저녁 1시간이에요', '모닝커피에 단어 한 스푼', '아침 머리가 제일 말랑해요', '오늘 첫 퀴즈, 가볍게 가요']), kiwi: 'eager' }
  return { text: one(['오늘도 키위 걸음으로 한 걸음', '영어한테 발목 잡히지 말자', '한 단어씩, 천천히 꾸준히', '오늘 외운 단어가 시험 날 나와요', 'DET 135점을 향해 한 걸음', '틈날 때 한 판, 그게 실력이에요', '쉬는 시간 3분, 단어 하나', '단어 하나가 점수 1점이 돼요', '할 일 목록에 영어 한 줄 추가', '어제 본 단어, 아직 기억나요?', '짧게 자주, 그게 비결이에요', '키위는 준비 끝, 한 판 할까요']), kiwi: 'breath' }
}

/** 연속 정답 알림 (3, 5, 10, 15, 20, … 에서) */
export function comboLine(n: number): string {
  if (n === 3) return '🔥 3연속! 손 풀렸네요'
  if (n === 5) return '🔥 5연속! 오늘 좀 되는 날'
  if (n === 10) return '🔥 10연속! 단어들이 줄 서요'
  if (n === 15) return '🔥 15연속! 이 정도면 실력이죠'
  if (n === 20) return palText('🔥 20연속! 키위가 놀랐어요')
  if (n === 25) return '🔥 25연속! 단어장이 긴장해요'
  if (n === 30) return '🔥 30연속! 오늘 손이 뜨거워요'
  if (n === 40) return '🔥 40연속! 시험장에서도 이대로'
  if (n === 50) return palText('🔥 50연속! 키위가 기립 박수')
  const more = ['멈출 수가 없네요', '전설을 쓰는 중', '이쯤 되면 단어 장인']
  return `🔥 ${n}연속! ${more[Math.floor(n / 5) % more.length]}`
}

/** 새 단어 10개마다 */
export function newWordsLine(n: number): string {
  if (n === 10) return '🌱 새 단어 10개 돌파!'
  if (n === 20) return '🌱 20개! 오늘 단어 부자'
  if (n === 30) return '🌱 30개! 머릿속 단어장이 두꺼워져요'
  if (n === 40) return '🌱 40개! 오늘 몫 클리어 각'
  if (n === 50) return '🌱 50개! 반백 단어 달성'
  if (n === 60) return '🌱 60개! 오늘 단어 풍년이에요'
  if (n === 70) return '🌱 70개! 머릿속에 단어 숲이 생겼어요'
  if (n === 80) return palText('🌱 80개! 키위가 입을 못 다물어요')
  if (n === 100) return '🌱 100개! 오늘은 기록의 날'
  return n % 20 ? `🌱 새 단어 ${n}개!` : `🌱 ${n}개! 단어 수확 중`
}
