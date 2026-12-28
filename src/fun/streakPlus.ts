import { getKV, setKV } from '@/db/db'
import { KEEP_CARDS, addDays, dayKey, getDays, keptDay, streakOf, updateDays, type DayMap, type DayRec } from '@/srs/streak'

/*
 * 실험실 「연속 기록 다시 짜기」(12/8). 근거: 리서치-2026-12-08.md 1차 1번.
 * - 문턱 낮추기: 카드 10장이면 그날 연속이 이어진다 (srs/streak.ts keptDay). 다 끝낸 날은 달력에 따로 표시
 * - 되살리기: 딱 하루 빠졌으면, 다음 날 카드 30장을 풀어 그 하루를 되살린다 (깨진 연속 복구, JCR 2024)
 * - 이번 주 걸기: 「이번 주(월~일) 7일 지키기」를 걸고 지키면 쉬는 날 카드 1장 (듀오링고 걸기 +14% D7)
 * - 쉬는 날 카드: 하루 빠지면 앱을 열 때 저절로 그 하루를 막는다 (최대 2장)
 * 보상은 연속 기록 안에서만 쓰는 것 하나뿐이다 (재화·가게를 만들지 않는다)
 */
export const REPAIR_CARDS = 30
export const FREEZE_MAX = 2

export interface Wager {
  /** 그 주 월요일 (YYYY-MM-DD) */
  week: string
  at: number
  result?: 'won' | 'lost'
  /** 결과를 홈에서 한 번 알렸다 */
  told?: boolean
}

/** 그 주 월요일 */
export function weekStart(d = new Date()): Date {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return addDays(x, -((x.getDay() + 6) % 7))
}

/** 걸기에 드는 날: 쉬는 날 카드로 막은 날은 빼고 (그 주를 정말 지켰는지) */
const keptForWager = (r: DayRec | undefined) => keptDay(r) && !r?.frozen

/** 되살릴 수 있는 어제: 어제 빠졌고, 그제까지는 이어져 있었을 때만 */
export function repairOffer(days: DayMap, today = new Date()): { day: string; need: number; have: number; run: number } | null {
  const y = addDays(today, -1)
  if (keptDay(days[dayKey(y)])) return null
  const run = streakOf(days, addDays(today, -1))
  if (run === 0) return null
  return { day: dayKey(y), need: REPAIR_CARDS, have: days[dayKey(today)]?.cards ?? 0, run }
}

export interface WagerView {
  wager: Wager | null
  /** 월~일, 오늘 뒤는 null */
  week: (boolean | null)[]
  /** 지금 걸 수 있다 (이번 주에 건 게 없고, 이번 주 지난 날을 다 지켰을 때) */
  canPlace: boolean
}

export function wagerView(days: DayMap, wager: Wager | null, today = new Date()): WagerView {
  const mon = weekStart(today)
  const thisWeek = wager && wager.week === dayKey(mon) ? wager : null
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(mon, i)
    if (d.getTime() > today.getTime() && dayKey(d) !== dayKey(today)) return null
    return keptForWager(days[dayKey(d)])
  })
  // 오늘 전 날 중 빠진 날이 없어야 걸 수 있다
  const missedBefore = week.some((k, i) => k === false && dayKey(addDays(mon, i)) !== dayKey(today))
  return { wager: thisWeek, week, canPlace: !thisWeek && !missedBefore }
}

export async function placeWager(): Promise<Wager> {
  const w: Wager = { week: dayKey(weekStart()), at: Date.now() }
  await setKV('streakWager', w)
  return w
}

/** 하루 기록에 표시를 더한 값. 저장은 그 자리에서 다시 읽은 것에 한다 (12/27: 답 한 장을 적는 사이에 옛 묶음을 통째로 써서 그 답이 빠질 수 있었다) */
const markDay = (days: DayMap, k: string, p: Partial<DayRec>): DayRec => ({ ...(days[k] ?? { cards: 0, correct: 0, newWords: 0, done: false }), ...p })

export interface StreakPlusState {
  days: DayMap
  freezes: number
  wagerWins: number
  view: WagerView
  repair: ReturnType<typeof repairOffer>
  /** 앱을 연 김에 일어난 일 (한 번만 알림) */
  events: string[]
}

/**
 * 홈을 열 때: 지난 걸기를 정리하고, 빠진 날을 쉬는 날 카드로 막는다
 * (실험실을 켰을 때만 부른다)
 */
export async function settleStreakPlus(today = new Date()): Promise<StreakPlusState> {
  const days = await getDays()
  let freezes = await getKV<number>('streakFreezes', 0)
  let wins = await getKV<number>('wagerWins', 0)
  let wager = await getKV<Wager | null>('streakWager', null)
  const events: string[] = []

  // 0) 아직 오지 않은 날을 막아 둔 것은 되돌리고 카드를 돌려준다 (12/27: 폰 시계가 앞섰을 때 홈을 열면 카드를 써 버렸다)
  const early = Object.keys(days).filter((k) => k >= dayKey(today) && days[k].frozen)
  if (early.length) {
    const thaw = (m: DayMap) => early.forEach((k) => m[k] && (m[k] = { ...m[k], frozen: undefined }))
    thaw(days)
    await updateDays(thaw)
    freezes = Math.min(FREEZE_MAX, freezes + early.length)
    await setKV('streakFreezes', freezes)
  }

  // 1) 걸기 결과: 그 주가 끝났거나, 이미 하루 빠졌으면
  /** 카드가 이미 가득이라 더 받지 못했다 */
  let wonFull = false
  if (wager && !wager.result) {
    const mon = new Date(wager.week + 'T00:00:00')
    let lost = false
    let finished = true
    for (let i = 0; i < 7; i++) {
      const d = addDays(mon, i)
      const isPast = dayKey(d) < dayKey(today)
      if (!isPast) {
        finished = false
        continue
      }
      if (!keptForWager(days[dayKey(d)])) lost = true
    }
    if (lost) wager = { ...wager, result: 'lost' }
    else if (finished) {
      wager = { ...wager, result: 'won' }
      wonFull = freezes >= FREEZE_MAX
      freezes = Math.min(FREEZE_MAX, freezes + 1)
      wins++
      await setKV('wagerWins', wins)
      await setKV('streakFreezes', freezes)
    }
    if (wager.result) await setKV('streakWager', wager)
  }
  if (wager?.result && !wager.told) {
    events.push(wager.result === 'won' ? (wonFull ? `🏆 이번 주 7일 지키기 성공! 쉬는 날 카드는 이미 ${freezes}장 가득이에요` : `🏆 이번 주 7일 지키기 성공! 쉬는 날 카드를 1장 받았어요 (지금 ${freezes}장)`) : '😌 이번 주 걸기는 놓쳤어요. 다음 주 월요일에 다시 걸어요')
    wager = { ...wager, told: true }
    await setKV('streakWager', wager)
  }

  // 2) 쉬는 날 카드: 마지막으로 지킨 날 뒤로 빠진 날(어제까지)을 카드 수만큼 막는다
  if (freezes > 0) {
    const gap: string[] = []
    let d = addDays(today, -1)
    while (!keptDay(days[dayKey(d)]) && gap.length <= freezes) {
      gap.push(dayKey(d))
      d = addDays(d, -1)
    }
    // 빠진 날이 카드 수 이하이고, 그 앞이 이어져 있었을 때만 (처음부터 쉰 사람에겐 쓰지 않음)
    if (gap.length > 0 && gap.length <= freezes && keptDay(days[dayKey(d)])) {
      for (const k of gap) days[k] = markDay(days, k, { frozen: true })
      freezes -= gap.length
      await setKV('streakFreezes', freezes)
      await updateDays((cur) => gap.forEach((k) => (cur[k] = markDay(cur, k, { frozen: true }))))
      events.push(`❄️ 쉬는 날 카드 ${gap.length}장으로 빠진 날을 막았어요. 연속 ${streakOf(days, addDays(today, -1))}일 그대로예요`)
    }
  }

  // 3) 어제까지 이어진 것이 최고 기록을 넘었으면 적는다 (10장만 풀고 중간에 나간 날들)
  const past = streakOf(days, addDays(today, -1))
  if (past > (await getKV<number>('bestStreak', 0))) await setKV('bestStreak', past)

  return { days, freezes, wagerWins: wins, view: wagerView(days, wager, today), repair: repairOffer(days, today), events }
}

/** 마지막으로 되살린 날과, 그때 바꾼 최고 기록 (답을 되돌리면 같이 되돌리려고) */
interface Repair {
  day: string
  was: number
  now: number
}

/**
 * 답을 되돌리거나 판을 저장하지 않고 나간 뒤 (12/28 Duet L6): 오늘 푼 장수가 30장 밑으로 내려갔으면 어제 되살린 것도 되돌린다.
 * 예전엔 30장을 풀어 어제를 되살리고 그 판을 버려도 되살린 날이 남았다
 */
export async function undoRepair(today = new Date()): Promise<boolean> {
  const day = dayKey(addDays(today, -1))
  const days = await getDays()
  if (!days[day]?.repaired || (days[dayKey(today)]?.cards ?? 0) >= REPAIR_CARDS) return false
  await updateDays((cur) => {
    if (cur[day]) cur[day] = { ...cur[day], repaired: undefined }
  })
  const r = await getKV<Repair | null>('streakRepair', null)
  if (r?.day === day) {
    if ((await getKV<number>('bestStreak', 0)) === r.now) await setKV('bestStreak', r.was)
    await setKV('streakRepair', null)
  }
  return true
}

/**
 * 한 장 답한 뒤 (학습 화면): 오늘 10장을 막 채웠으면 「연속 지킴」, 30장이면 어제 되살리기.
 * 알릴 말이 있으면 돌려준다
 */
export async function afterAnswerStreak(days: DayMap, today = new Date()): Promise<string | null> {
  const k = dayKey(today)
  const r = days[k]
  if (!r) return null
  const offer = repairOffer(days, today)
  if (offer && r.cards >= REPAIR_CARDS) {
    days[offer.day] = markDay(days, offer.day, { repaired: true })
    await updateDays((cur) => (cur[offer.day] = markDay(cur, offer.day, { repaired: true })))
    const s = streakOf(days, today)
    const was = await getKV<number>('bestStreak', 0)
    await setKV('bestStreak', Math.max(s, was))
    await setKV('streakRepair', { day: offer.day, was, now: Math.max(s, was) } satisfies Repair)
    return `🔧 어제 기록 되살렸어요! 연속 ${s}일`
  }
  if (!r.done && r.cards === KEEP_CARDS) {
    // 최고 기록은 여기서 적지 않는다 (12/28): 먼저 올려 두면 판을 끝낼 때 「최고 기록 경신」이 안 뜨고, 판을 버려도 남았다.
    // 판을 끝내면 markTodayDone 이, 중간에 나간 날은 다음 날 홈(settleStreakPlus)이 적는다
    const s = streakOf(days, today)
    return offer ? `🔥 오늘 지켰어요! ${REPAIR_CARDS - r.cards}장 더 풀면 어제도 되살아나요` : `🔥 오늘 연속 기록 지켰어요! ${s}일째`
  }
  return null
}
