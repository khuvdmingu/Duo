import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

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

export function daysUntil(dateStr: string, now = new Date()): number {
  const target = new Date(dateStr + 'T00:00:00')
  // 둘 다 자정이라 차이는 날 수 × 24시간 (서머타임이면 ±1시간) → round (Duet L11: ceil 은 25시간 날에 하루 더 셌다)
  return Math.round((target.getTime() - startOfToday(now)) / 86_400_000)
}
