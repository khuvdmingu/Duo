import { getKV, setKV } from '@/db/db'
import { labOn } from '@/fun/lab'

/*
 * 리텐션 기록: 하루 기록, 연속 학습일(스트릭), 최고 기록.
 * "그날 끝냄" = 그날 학습 대기열을 끝까지 비움.
 */
export interface DayRec {
  cards: number
  correct: number
  newWords: number
  done: boolean
  /** 실험실 「연속 기록 다시 짜기」(12/8): 다음 날 30장으로 되살린 날 · 쉬는 날 카드로 막은 날 */
  repaired?: boolean
  frozen?: boolean
}

/** 실험실 「연속 기록 다시 짜기」: 이만큼 풀면 그날 연속이 이어진다 */
export const KEEP_CARDS = 10

/**
 * 연속 학습에 드는 날. 기본은 그날 학습을 끝까지 한 날(done).
 * 실험실을 켜면 카드 10장만 풀어도 들고, 되살린 날·쉬는 날 카드로 막은 날도 든다
 */
export function keptDay(r: DayRec | undefined): boolean {
  if (!r) return false
  if (r.done) return true
  return labOn('streak') && (r.cards >= KEEP_CARDS || !!r.repaired || !!r.frozen)
}

export type DayMap = Record<string, DayRec>

export function dayKey(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export async function getDays(): Promise<DayMap> {
  return getKV<DayMap>('days', {})
}

async function updateToday(fn: (r: DayRec) => DayRec): Promise<DayMap> {
  const days = await getDays()
  const k = dayKey()
  days[k] = fn(days[k] ?? { cards: 0, correct: 0, newWords: 0, done: false })
  await setKV('days', days)
  return days
}

export function recordAnswer(correct: boolean) {
  return updateToday((r) => ({ ...r, cards: r.cards + 1, correct: r.correct + (correct ? 1 : 0) }))
}

export function unrecordAnswer(correct: boolean) {
  return updateToday((r) => ({ ...r, cards: Math.max(0, r.cards - 1), correct: Math.max(0, r.correct - (correct ? 1 : 0)) }))
}

export function unrecordNewWord() {
  return updateToday((r) => ({ ...r, newWords: Math.max(0, r.newWords - 1) }))
}

/** 저장하지 않고 나가기: 이번 판에 센 카드·새 단어를 오늘 기록에서 뺀다 */
export function unrecordSession(s: { cards: number; correct: number; newWords: number }) {
  return updateToday((r) => ({
    ...r,
    cards: Math.max(0, r.cards - s.cards),
    correct: Math.max(0, r.correct - s.correct),
    newWords: Math.max(0, r.newWords - s.newWords),
  }))
}

export function recordNewWord() {
  return updateToday((r) => ({ ...r, newWords: r.newWords + 1 }))
}

/** record = 이번에 최고 연속 기록을 넘었나 (12/22: 같은 날 두 번째 판, 예전 기록과 같을 때, 첫날에도 「최고 기록 경신!」이 떴다) */
export async function markTodayDone(): Promise<{ streak: number; best: number; first: boolean; record: boolean }> {
  const before = await getDays()
  const first = !before[dayKey()]?.done
  const days = await updateToday((r) => ({ ...r, done: true }))
  const s = streakOf(days)
  const old = await getKV<number>('bestStreak', 0)
  const best = Math.max(s, old)
  await setKV('bestStreak', best)
  return { streak: s, best, first, record: first && s > old && s >= 2 }
}

/** 이만큼 쉬다 돌아오면 홈 친구들이 반긴다 (마지막 공부가 나흘 전 = 사흘을 통째로 쉼) */
export const AWAY_DAYS = 4
/** 그날 무엇이든 했나: 카드를 풀었거나 새 단어를 봤다 */
const studied = (r: DayRec | undefined): boolean => !!r && (r.cards > 0 || r.newWords > 0)
/**
 * 마지막으로 공부한 날이 며칠 전인가 (어제 = 1). 오늘 했거나 공부한 날이 아예 없으면 0, 두 달 넘게 쉬었으면 99.
 * 새 단어만 보고 나온 날도 공부한 날로 센다 (12/26 코덱스 검토: 첫날 새 단어만 보고 홈으로 오면 기록은 있는데 푼 카드가 0이라
 * 「오랜만」 인사가 나왔다. 저장하지 않고 나가 0만 남은 날도 같았다)
 */
export function awayDays(days: DayMap, today = new Date()): number {
  if (studied(days[dayKey(today)])) return 0
  if (!Object.values(days).some(studied)) return 0
  for (let i = 1; i <= 60; i++) if (studied(days[dayKey(addDays(today, -i))])) return i
  return 99
}

/** 오늘까지(오늘 안 했으면 어제까지) 이어진 연속 학습일 */
export function streakOf(days: DayMap, today = new Date()): number {
  let d = keptDay(days[dayKey(today)]) ? today : addDays(today, -1)
  let n = 0
  while (keptDay(days[dayKey(d)])) {
    n++
    d = addDays(d, -1)
  }
  return n
}
