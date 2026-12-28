/*
 * 알림 문구 (12/7): 학습 진도·패턴에 따라 고른다.
 * 7일치를 한 번에 잡으니 날짜·시간대마다 다른 문구가 나오게 (날짜, 시간대)로 섞어 고른다.
 * 「키위」는 고른 캐릭터 이름으로 바뀐다 (palText).
 */
import { palText } from '@/components/clawd'

export interface NotifyCtx {
  /** 오늘 복습할 카드 (오늘 알림에만 정확) */
  due: number
  /** 복습일이 지난 카드 */
  overdue: number
  /** 연속 학습 일수 (어제까지 이어진 것 포함) */
  streak: number
  /** 오늘 몫을 끝냈나 */
  doneToday: boolean
  /** 오늘 연속 기록을 지켰나 (streak.ts keptDay). 없으면 doneToday 로 본다 */
  keptToday?: boolean
  /** 아직 안 거른 단어 */
  unscreened: number
  /** 거르기에서 「모름」 한, 아직 안 배운 단어 */
  toLearn: number
  /** 다음 등급까지 남은 단어·다음 등급 이름 */
  toNext: number | null
  nextTier: string | null
  /** 시험까지 남은 날 */
  examDays: number | null
}

type Slot = 'morning' | 'lunch' | 'evening' | 'weekend' | 'daily'
interface Copy {
  title: string
  body: string
}

const pick = <T,>(xs: T[], seed: number): T => xs[((seed % xs.length) + xs.length) % xs.length]

/** 시간대마다 어울리는 제목 */
const TITLES: Record<Slot, string[]> = {
  morning: ['출근길 한 판 어때요? 🚇', '아침 단어 한 입 🥐', '지하철에서 5분만 📱', '잠 깨는 데 단어가 최고 ☕'],
  lunch: ['점심 먹고 단어 디저트 🍰', '밥 먹고 소화시킬 겸 🍵', '점심시간 5분 챌린지 ⏱️', '오후 시작 전 한 판 🌤️'],
  evening: ['퇴근길 마무리 한 판 🌙', '오늘 하루 마무리 단어 🌆', '집 가는 길 5분만 🚌', '자기 전에 한 판 🛏️'],
  weekend: ['주말에도 키위는 기다려요', '주말 한 판, 다음 주가 편해요 🌿', '느긋하게 단어 산책 🐾', '주말엔 가볍게 10장 🍃'],
  daily: ['키위가 기다리고 있어요', '오늘 단어 아직이에요 👀', '한 판만 하고 가요'],
}

/** 상황에 맞는 본문 후보 (앞에 올수록 급한 일) */
function bodies(c: NotifyCtx, today: boolean): string[] {
  const out: string[] = []
  if (today && c.doneToday) return ['오늘 몫은 끝! 내일도 이어 가요 🔥', '벌써 다 했네요. 가볍게 듣기만 해도 좋아요 🎧']
  if (today && c.overdue > 0) out.push(`밀린 복습 ${c.overdue}장, 이자 붙기 전에 갚아요 🐢`, `복습일 지난 카드 ${c.overdue}장이 잊히는 중이에요`)
  if (today && c.due > 0) out.push(`복습 카드 ${c.due}장이 줄 서 있어요`, `${c.due}장만 넘기면 오늘 복습 끝이에요 ✨`)
  if (c.streak >= 2) out.push(`${c.streak}일 연속! 오늘 끊기면 아까워요 🔥`, `연속 ${c.streak}일째, 오늘도 동그라미 치러 가요`)
  if (c.toNext !== null && c.nextTier && c.toNext <= 150) out.push(`${c.nextTier}까지 ${c.toNext}단어! 거의 다 왔어요 🏅`)
  else if (c.toNext !== null && c.nextTier) out.push(`${c.nextTier}까지 ${c.toNext.toLocaleString()}단어, 오늘 조금 줄여 봐요`)
  if (c.toLearn > 0) out.push(`먼저 외울 단어 ${c.toLearn}개가 기다려요 🎯`)
  if (c.unscreened > 0) out.push(`아직 안 거른 단어 ${c.unscreened.toLocaleString()}개, 50개만 걸러 볼까요?`)
  if (c.examDays !== null && c.examDays > 0) out.push(`시험까지 D-${c.examDays}. 오늘 10장이 그날의 1점이에요`)
  out.push('새 단어 몇 개만 보고 가요. 5분이면 돼요.', '카드 10장, 커피 한 모금 시간이에요 ☕', '오늘 안 하면 키위가 삐져요 😤')
  return out
}

/**
 * 알림 하나의 문구.
 * dayOffset 0 = 오늘(복습 수가 정확), 그 뒤 날은 진도 문구 위주. seed 로 날짜·시간대마다 다르게
 */
export function notifyCopy(c: NotifyCtx, slot: Slot, dayOffset: number, seed: number): Copy {
  const today = dayOffset === 0
  // 여러 날 치를 한 번에 잡는다: 시험까지 남은 날은 울리는 날에 맞추고, 연속 기록은 이틀 뒤부터 말하지 않는다
  // 오늘 아직 안 지켰으면 내일은 이미 끊긴 기록이라 내일부터 말하지 않는다 (12/28)
  // (그때까지 앱을 안 열었으면 이미 끊겼다. 12/28 Duet K9: 엿새 뒤에도 「D-10」, 「5일 연속!」이 울렸다)
  const at = { ...c, examDays: c.examDays === null ? null : c.examDays - dayOffset, streak: dayOffset >= ((c.keptToday ?? c.doneToday) ? 2 : 1) ? 0 : c.streak }
  const bs = bodies(at, today)
  // 오늘은 앞쪽(급한 것) 둘 중 하나, 다른 날은 전체에서 고르게
  const body = today ? pick(bs.slice(0, Math.min(2, bs.length)), seed) : pick(bs, seed * 7 + dayOffset * 3)
  return { title: palText(pick(TITLES[slot], seed + dayOffset)), body: palText(body) }
}
