/*
 * 하루 학습 시간대 (사용자 생활 패턴, 2026-12-06)
 * 평일: 출근길 8:50–9:40 · 점심 11:30–13:00 · 퇴근길 18:00–20:00 — 이때 자주 짧게 쓴다.
 * 시작 창의 기본 분량, 홈 응원·키위 동작, 알림 시각이 이 시간대를 따른다.
 */
export interface StudySlot {
  key: 'morning' | 'lunch' | 'evening'
  label: string
  start: string // HH:MM
  end: string
}

export const STUDY_SLOTS: StudySlot[] = [
  { key: 'morning', label: '출근길', start: '08:50', end: '09:40' },
  { key: 'lunch', label: '점심', start: '11:30', end: '13:00' },
  { key: 'evening', label: '퇴근길', start: '18:00', end: '20:00' },
]

/** 시간대 시작 20분 전부터 그 시간대로 본다 */
const EARLY_MIN = 20

const mins = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}
const nowMins = (d: Date) => d.getHours() * 60 + d.getMinutes()
export const isWeekday = (d = new Date()) => d.getDay() >= 1 && d.getDay() <= 5

/** 지금 어느 시간대인가 (평일만, 아니면 null) */
export function slotAt(d = new Date()): StudySlot | null {
  if (!isWeekday(d)) return null
  const t = nowMins(d)
  return STUDY_SLOTS.find((s) => t >= mins(s.start) - EARLY_MIN && t < mins(s.end)) ?? null
}

/** 오늘 남은 학습 시간대 수 (지금 시간대 포함). 주말·시간대가 다 지나면 1 */
export function slotsLeftToday(d = new Date()): number {
  if (!isWeekday(d)) return 1
  const t = nowMins(d)
  return Math.max(1, STUDY_SLOTS.filter((s) => mins(s.end) > t).length)
}

/** 어떤 시각(ms)이 오늘 어느 시간대에 들어가나 */
export function slotOfTime(at: number): StudySlot['key'] | null {
  return slotAt(new Date(at))?.key ?? null
}

export function slotMinutes(s: StudySlot): { hour: number; minute: number } {
  const [hour, minute] = s.start.split(':').map(Number)
  return { hour, minute }
}
