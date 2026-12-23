import type { LogRow } from '@/data/types'
import { dayOf } from '@/srs/mistakes'

/*
 * 「기억하는 시청자」 (12/23): 지금 푼 단어를 전에 언제, 몇 번 틀렸는지. 채팅 대사(tones/past.ts)가 쓴다.
 * 오늘 틀린 것은 여기서 세지 않는다. 같은 판에서 다시 맞힌 건 「복수 성공」(comeback)이 따로 말한다.
 */
export interface Memory {
  /** 틀린 횟수 (방금 틀렸으면 그것까지) */
  misses: number
  /** 마지막으로 틀린 날이 며칠 전인가 (틀린 적이 없으면 Infinity) */
  missDays: number
  /** 마지막으로 본 날이 며칠 전인가 */
  seenDays: number
  /** 지난번 답이 틀렸나 */
  lastWrong: boolean
}

/** 자정을 몇 번 넘겼나 (밤 11시에 틀리고 아침에 보면 「어제」) */
export function daysBetween(from: number, to: number): number {
  const a = new Date(from)
  const b = new Date(to)
  return Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime() - new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime()) / 86_400_000)
}

/** 이 답 전까지의 기록으로 만든다. 어제까지 기록이 없으면 null */
export function memoryOf(logs: readonly Pick<LogRow, 'at' | 'correct'>[], ok: boolean, now = Date.now()): Memory | null {
  const today = dayOf(now)
  const past = logs.filter((l) => l.at < now && dayOf(l.at) !== today).sort((a, b) => a.at - b.at)
  const last = past.at(-1)
  if (!last) return null
  const wrong = past.filter((l) => !l.correct)
  const lastMiss = wrong.at(-1)
  return {
    misses: wrong.length + (ok ? 0 : 1),
    missDays: lastMiss ? daysBetween(lastMiss.at, now) : Infinity,
    seenDays: daysBetween(last.at, now),
    lastWrong: !last.correct,
  }
}

export function agoWords(days: number): { ago: string; also: string } {
  if (days <= 1) return { ago: '어제', also: '어제도' }
  if (days === 2) return { ago: '그저께', also: '그저께도' }
  return { ago: `${days}일 전에`, also: `${days}일 전에도` }
}
