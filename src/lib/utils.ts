import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** 단어 자료의 가운뎃점을 화면에선 쉼표로 (12/22). 자료 글은 그대로 둔다 — 한국어 뜻 음성 파일이 글자로 이어져 있다 */
export const plainDots = (s: string) => s.replace(/\s*·\s*/g, ', ')

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function startOfToday(now = new Date()): number {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** 오늘 0시에서 days 날 뒤(앞)의 0시. 24시간을 더하면 서머타임 날에 0시가 어긋난다 (Duet L11) */
export function startOfDayOffset(days: number, now = new Date()): number {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + days)
  return d.getTime()
}

export function daysUntil(dateStr: string, now = new Date()): number {
  const target = new Date(dateStr + 'T00:00:00')
  // 둘 다 자정이라 차이는 날 수 × 24시간 (서머타임이면 ±1시간) → round (Duet L11: ceil 은 25시간 날에 하루 더 셌다)
  return Math.round((target.getTime() - startOfToday(now)) / 86_400_000)
}
