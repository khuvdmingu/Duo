import { addDays, dayKey } from '@/srs/streak'

/* 날짜, 달, 시각 고르기(components/ui/picker.tsx)가 쓰는 계산과 글. 날짜는 'YYYY-MM-DD', 달은 'YYYY-MM', 시각은 'HH:MM' (12/23) */

export const WEEK = ['일', '월', '화', '수', '목', '금', '토'] as const
const pad = (n: number) => String(n).padStart(2, '0')

/** 'YYYY-MM-DD' 를 그날 0시로. 모양이 다르거나 없는 날(2월 30일)이면 null */
export function parseDay(key: string | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key ?? '')
  if (!m) return null
  const d = new Date(+m[1], +m[2] - 1, +m[3])
  return dayKey(d) === key ? d : null
}

export const monthKey = (y: number, m0: number) => {
  const d = new Date(y, m0, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

/** 그 달의 달력 칸 42개 (일요일부터 여섯 줄). 다른 달 자리는 null: 달마다 줄 수가 달라져 창이 들썩이지 않게 늘 여섯 줄 */
export function monthCells(y: number, m0: number): (string | null)[] {
  const first = new Date(y, m0, 1)
  return Array.from({ length: 42 }, (_, i) => {
    const d = addDays(first, i - first.getDay())
    return d.getMonth() === first.getMonth() ? dayKey(d) : null
  })
}

/** 달을 n 만큼 옮긴 같은 날. 그 달에 없는 날이면 마지막 날 (1월 31일 → 2월 28일) */
export function shiftMonth(key: string, n: number): string {
  const d = parseDay(key) ?? new Date()
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0)
  return dayKey(new Date(last.getFullYear(), last.getMonth(), Math.min(d.getDate(), last.getDate())))
}

/** min, max 밖이면 끝으로. 없으면 그대로 ('YYYY-MM' 끼리도 된다: 글자 차례가 날짜 차례) */
export const clampKey = (key: string, min?: string, max?: string) => (min && key < min ? min : max && key > max ? max : key)

/** 2027년 1월 31일 (일). short 면 올해일 때 해를 뺀다 */
export function dayText(key: string, short = false, today = new Date()): string {
  const d = parseDay(key)
  if (!d) return ''
  const y = short && d.getFullYear() === today.getFullYear() ? '' : `${d.getFullYear()}년 `
  return `${y}${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})`
}

export function monthText(key: string | undefined): string {
  const m = /^(\d{4})-(\d{2})$/.exec(key ?? '')
  return m ? `${m[1]}년 ${+m[2]}월` : ''
}

/** 오늘부터 며칠인지: 39일 뒤예요, 오늘이에요, 3일 전이에요 */
export function awayText(key: string, today = new Date()): string {
  const d = parseDay(key)
  if (!d) return ''
  const n = Math.round((d.getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86_400_000)
  if (n === 0) return '오늘이에요'
  if (n === 1) return '내일이에요'
  if (n === -1) return '어제예요'
  return n > 0 ? `${n.toLocaleString()}일 뒤예요` : `${(-n).toLocaleString()}일 전이에요`
}

/** 시각을 바퀴 세 개 값으로: pm 0 오전 / 1 오후, h 는 0(=12시)~11 */
export function splitTime(t: string): { pm: 0 | 1; h: number; min: number } {
  const m = /^(\d{1,2}):(\d{2})/.exec(t)
  const H = m ? Math.min(23, +m[1]) : 21
  return { pm: H >= 12 ? 1 : 0, h: H % 12, min: m ? Math.min(59, +m[2]) : 0 }
}

export const joinTime = (pm: number, h: number, min: number) => `${pad(pm * 12 + h)}:${pad(min)}`

/** 오후 9:00 */
export function timeText(t: string): string {
  const { pm, h, min } = splitTime(t)
  return `${pm ? '오후' : '오전'} ${h || 12}:${pad(min)}`
}

/** 분 바퀴에 놓을 값: step 분 간격. 지금 값이 간격에 안 맞으면(21:03) 그 값도 끼워 넣어 열기만 해도 바뀌는 일이 없게 */
export function minuteItems(cur: number, step = 5): number[] {
  const a = Array.from({ length: Math.ceil(60 / step) }, (_, i) => i * step)
  return a.includes(cur) ? a : [...a, cur].sort((x, y) => x - y)
}
