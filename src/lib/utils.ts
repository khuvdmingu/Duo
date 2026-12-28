import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/**
 * 글자 크기 단계(index.css 의 --text-cap …)를 크기로 알려 준다. 안 알려 주면 색으로 여겨서,
 * 크기와 색을 같이 주면 앞에 쓴 쪽을 지운다: cn('text-cap text-primary') → 'text-primary' (12/19 부터 12/22 까지 그랬다).
 * 단계를 더하면 여기에도 더한다 (utils.test.ts 가 견준다)
 */
export const TEXT_SIZES = ['cap', 'meta', 'note', 'body', 'md', 'lead', 'big', 'title', 'title2']

/** 우리가 더한 모서리 단계 (index.css). 안 알려 주면 부르는 쪽이 준 모서리와 부품의 모서리가 둘 다 남는다 */
export const RADII = ['inner', 'item', 'thumb', 'thumb-sm', 'sheet']

const twMerge = extendTailwindMerge({ extend: { theme: { text: TEXT_SIZES, radius: RADII } } })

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
