import { db } from '@/db/db'
import type { LogRow } from '@/data/types'

/*
 * 공부 속도와 하루 공부 시간 (12/9 C1): 「오늘 복습 약 N분」과 시간으로 재는 과부하 막기에 쓴다.
 * - 답 하나에 드는 초: 판(학습 화면 한 번) 안에서 이어진 두 답 사이 시간의 가운데값, 판마다 낸 값의 가운데값 (12/25 결정 「가」).
 *   새 단어 소개는 답 기록이 없어 그 시간이 앞뒤 답 사이에 끼지만, 가운데값이라 그런 긴 틈에 끌려가지 않는다.
 *   12/24 까지는 판 전체 시간 ÷ 답 수라 소개 시간이 얹혔고(답 8초인 가상 학습자를 9~17초로 쟀다), 새 단어 하나(그 2.5배)에 또 들어갔다.
 * - 새 단어 하나: 소개 + 바퀴 끝 떠올리기 + 가끔 다시 → 답 하나의 2.5배로 본다.
 * - 하루 공부 시간: 최근 14일 중 공부한 날의 공부 분(판 시간 합), 위쪽 4분의 1 값(p75).
 *   덜 한 날에 끌려 내려가 새 단어가 점점 줄지 않게 위쪽 값을 쓰고, 45분 밑으로는 안 잡는다. (새 단어 예산용)
 * - 최근 하루 평균(recentAvgMin, 12/10 M1 사용자 결정 ⑬): 최근 14일 달력 날 평균, 쉰 날은 0분. 목표 예상 「이대로면」에 쓴다.
 *   앱을 쓴 지 14일이 안 됐으면 처음 공부한 날부터 센다.
 * 기록이 모자라면 기본값(답 10초 · 새 단어 25초 · 하루 45분). 근거·숫자는 scripts/sim-load.mjs
 */

export interface Pace {
  reviewSec: number
  newWordSec: number
  availMin: number
  /** 오늘 이미 답한 수 (바퀴 끝 떠올리기 포함) */
  doneToday: number
  /** 기록으로 셈했나 (false = 기본값) */
  measured: boolean
  /** 최근 14일 달력 날 평균 공부 분 (쉰 날 0분, 기록이 3일 밑이면 기본값) — 목표 예상 「이대로면」 */
  recentAvgMin: number
  /** recentAvgMin 을 기록으로 셈했나 (공부한 날 3일 이상). false 면 기본값 45분 — 목표 예상이 「최근 2주 평균」이라 쓰지 않게 */
  avgMeasured: boolean
}

export const PACE_DEFAULT = { reviewSec: 10, newWordSec: 25, availMin: 45 } as const
const GAP = 20 * 60_000
/** 판 번호가 같아도 이만큼 끊기면 다른 판으로 본다 (켜 둔 채 내려놓은 시간) */
const IDLE = 60 * 60_000
/** 두 답 사이가 이보다 길면 쉰 것으로 보고 여기까지만 공부 시간에 넣는다 (2027-01-02, 3차 문서 4장 2번) */
const REST = 2 * 60_000
const DAY = 86_400_000

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length ? s[Math.floor(s.length / 2)] : NaN
}
const quantile = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : NaN
}
const dayOf = (ms: number) => {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** 답 기록 → 판 묶음 (판 번호 sess 가 있으면 그걸로, 없으면 20분 넘게 끊긴 곳에서 나눔) */
export function sessionsOf(logs: LogRow[]): LogRow[][] {
  const sorted = [...logs].sort((a, b) => a.at - b.at)
  const out: LogRow[][] = []
  for (const l of sorted) {
    const cur = out.at(-1)
    const last = cur?.at(-1)
    // 판 번호가 같아도 한 시간 넘게 끊겼으면 다른 판 (12/14 A5: 학습 화면을 켜 둔 채 몇 시간 뒤 이어 풀면 그 시간이 다 공부 시간으로 들어갔다)
    const same = cur && last && (l.sess !== undefined && last.sess !== undefined ? l.sess === last.sess && l.at - last.at < IDLE : l.at - last.at < GAP)
    if (same) cur.push(l)
    else out.push([l])
  }
  return out
}

/** 판에서 실제로 공부한 분: 이어진 두 답 사이를 2분까지만 더한다 (화면을 켜 둔 채 쉰 시간이 하루 공부 시간과 목표 예상을 부풀리던 것) */
const studiedMin = (s: LogRow[]): number => s.slice(1).reduce((a, l, i) => a + Math.min(REST, l.at - s[i].at), 0) / 60_000

export function paceFromLogs(logs: LogRow[], now = Date.now()): Pace {
  const today = dayOf(now)
  const recent = logs.filter((l) => l.at >= today - 30 * DAY && l.at <= now)
  const sessions = sessionsOf(recent)
  // 답 하나에 드는 초: 8장 넘는 판만, 판마다 이어진 두 답 사이 시간의 가운데값 (소개를 읽느라 길어진 틈은 가운데값에 잡히지 않는다)
  // 재지 않은 답은 뺀다 (12/28): 「10문제 확인」과 「철자만 틀림」은 한꺼번에 같은 시각으로 적혀, 기록이 적을 때 답 하나를 0초로 끌어내렸다
  const timed = sessionsOf(recent.filter((l) => l.fmt !== 'check' && l.ms !== 0))
  const per = timed.filter((s) => s.length >= 8).map((s) => median(s.slice(1).map((l, i) => (l.at - s[i].at) / 1000)))
  const measured = per.length >= 3
  const reviewSec = measured ? Math.min(40, Math.max(4, median(per))) : PACE_DEFAULT.reviewSec
  const newWordSec = measured ? Math.round(reviewSec * 2.5) : PACE_DEFAULT.newWordSec
  // 하루 공부 분: 오늘을 뺀 최근 14일 중 공부한 날
  const byDay = new Map<number, number>()
  for (const s of sessions) {
    const d = dayOf(s[0].at)
    if (d >= today || d < today - 14 * DAY) continue
    byDay.set(d, (byDay.get(d) ?? 0) + studiedMin(s) + reviewSec / 60)
  }
  const days = [...byDay.values()]
  const availMin = days.length >= 3 ? Math.max(PACE_DEFAULT.availMin, Math.min(180, Math.round(quantile(days, 0.75)))) : PACE_DEFAULT.availMin
  // 달력 날 평균: 처음 공부한 날(14일 안)부터 어제까지의 날 수로 나눈다 (쉰 날 0분)
  const first = Math.min(...byDay.keys())
  const span = Math.max(1, Math.round((today - Math.max(first, today - 14 * DAY)) / DAY))
  const recentAvgMin = days.length >= 3 ? Math.round(days.reduce((a, x) => a + x, 0) / span) : PACE_DEFAULT.availMin
  const doneToday = logs.filter((l) => l.at >= today && l.at <= now).length
  return { reviewSec: Math.round(reviewSec * 10) / 10, newWordSec, availMin, doneToday, measured, recentAvgMin, avgMeasured: days.length >= 3 }
}

/** 최근 30일 답 기록으로 셈 */
export async function studyPace(now = Date.now()): Promise<Pace> {
  return paceFromLogs(await db.logs.where('at').aboveOrEqual(dayOf(now) - 30 * DAY).toArray(), now)
}

/** 복습 n장에 드는 분 (반올림, 1장이라도 있으면 1분 이상) */
export function reviewMinutes(n: number, pace: Pick<Pace, 'reviewSec'>): number {
  return n > 0 ? Math.max(1, Math.round((n * pace.reviewSec) / 60)) : 0
}
