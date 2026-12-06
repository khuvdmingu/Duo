import { getKV, setKV } from '@/db/db'

/*
 * 리텐션 기록: 하루 기록, 연속 학습일(스트릭), 최고 기록.
 * "그날 끝냄" = 그날 학습 대기열을 끝까지 비움.
 */
export interface DayRec {
  cards: number
  correct: number
  newWords: number
  done: boolean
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

export async function markTodayDone(): Promise<{ streak: number; best: number; first: boolean }> {
  const before = await getDays()
  const first = !before[dayKey()]?.done
  const days = await updateToday((r) => ({ ...r, done: true }))
  const s = streakOf(days)
  const best = Math.max(s, await getKV<number>('bestStreak', 0))
  await setKV('bestStreak', best)
  return { streak: s, best, first }
}

/** 오늘까지(오늘 안 했으면 어제까지) 이어진 연속 학습일 */
export function streakOf(days: DayMap, today = new Date()): number {
  let d = days[dayKey(today)]?.done ? today : addDays(today, -1)
  let n = 0
  while (days[dayKey(d)]?.done) {
    n++
    d = addDays(d, -1)
  }
  return n
}
