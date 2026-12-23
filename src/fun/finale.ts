import type { HypeShow } from './hype'
import { agoWords, type Memory } from './memory'

/*
 * 도파민 모드 「방송 마무리」 (12/23): 마지막 한 장과 끝 화면. 근거: 리서치/Duo-재미UX/근거검증-2026-12-23.md
 * - 끝이 가장 또렷하게 기억된다(피크 엔드)는 근거는 약하다. 그래서 연출은 짧게 한 번만, 진짜 값은 「다음 방송 예고」에 둔다:
 *   틀린 단어를 뜻 없이 먼저 보여 주고, 떠올려 본 다음 눌러서 맞춰 본다 (인출 연습)
 * - 큰 연출은 한 판에 한 번. 다섯 장도 안 풀었으면 마지막 한 장이라고 부르지 않는다
 */
export const FINALE_MIN = 5

/** 채점한 답 하나 (되돌리면 뺀다) */
export interface Played {
  id: string
  lemma: string
  ko: string
  ok: boolean
  /** 이 답까지 이어진 연속 정답 */
  combo: number
  /** 이번 판에 틀렸다가 다시 맞힘 */
  comeback: boolean
  mem: Memory | null
}
export interface Highlights {
  combo: { n: number; lemma: string } | null
  revenge: { lemma: string; why: string; more: number } | null
  comment: { nick: string; text: string } | null
  /** 틀린 채로 끝난 단어 (다음에 다시 나온다) */
  next: { id: string; lemma: string; ko: string }[]
}

export function highlightsOf(plays: readonly Played[], comment: Highlights['comment'] = null): Highlights {
  const top = plays.reduce<Played | null>((a, b) => (b.combo > (a?.combo ?? 0) ? b : a), null)
  const last = new Map(plays.map((p) => [p.id, p]))
  const won = [...last.values()].filter((p) => p.ok && (p.comeback || p.mem?.lastWrong || (p.mem?.misses ?? 0) >= 2)).sort((a, b) => (b.mem?.misses ?? 0) - (a.mem?.misses ?? 0))
  const best = won[0]
  const why = (p: Played) => {
    const n = p.mem?.misses ?? 0
    if (n >= 2) return `지금까지 ${n}번 틀렸는데 오늘은 맞혔어요`
    if (p.mem?.lastWrong) return `${agoWords(p.mem.missDays).ago} 틀렸는데 오늘은 맞혔어요`
    return '아까 틀렸다가 다시 맞혔어요'
  }
  return {
    combo: top && top.combo >= 3 ? { n: top.combo, lemma: top.lemma } : null,
    revenge: best ? { lemma: best.lemma, why: why(best), more: won.length - 1 } : null,
    comment,
    next: [...last.values()].filter((p) => !p.ok).slice(-3).map(({ id, lemma, ko }) => ({ id, lemma, ko })),
  }
}

/** 베스트 댓글: 가장 크게 터진 순간의 한마디. 도배와 답글, 알림은 빼고 읽을 만한 길이로 */
export function commentOf(s: Pick<HypeShow, 'lines' | 'big' | 'donate' | 'stamp'>): { score: number; nick: string; text: string } | null {
  if (!s.big || s.stamp?.tone === 'bad') return null
  const line = s.lines.filter((l) => !l.wave && !l.reply && !l.sys && !l.bot && [...l.text].length >= 8).sort((a, b) => b.text.length - a.text.length)[0]
  return line ? { score: 1 + (s.donate ? 1 : 0) + (s.stamp?.tone === 'gold' ? 1 : 0), nick: line.nick, text: line.text } : null
}
