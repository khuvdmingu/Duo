/*
 * 위젯 「뜻 고르기」 (12/9): 단어 하나에 뜻 두 개(맞는 뜻 · 다른 단어 뜻)를 내서 고르게 한다.
 * 다른 뜻은 같은 품사, 가능하면 같은 수준의 단어에서 고른다 (품사가 달라 바로 티 나지 않게).
 * 보기 길이로 답이 티 나지 않게 두 뜻 모두 첫 뜻만 짧게 쓴다.
 * 날마다 같은 단어엔 같은 오답 (위젯을 다시 그려도 보기가 바뀌지 않게)
 */

export interface QuizCandidate {
  id: string
  pos: string
  level?: string
  ko: string
}

/** 첫 뜻만, 너무 길면 자른다 ("꺼리는, 마지못한" → "꺼리는") */
export function shortKo(ko: string, max = 14): string {
  // 괄호 밖 구분자에서만 자른다 (12/20 K11: 「(돈·시간의) 여유가 있다」가 「(돈」이 되던 것)
  const s = (ko ?? '').trim()
  let depth = 0
  let end = s.length
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (ch === '(') depth++
    else if (ch === ')') depth = Math.max(0, depth - 1)
    else if (depth === 0 && /[;,·/\n]/.test(ch)) {
      end = i
      break
    }
  }
  const first = s.slice(0, end).trim()
  return first.length > max ? `${first.slice(0, max - 1)}…` : first
}

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** w 에 붙일 오답 뜻. 고를 게 없으면 ''. clash = 뜻이 사실상 같아 정답이 둘이 되는 단어인가 (12/27) */
export function quizAlt(w: QuizCandidate, cands: QuizCandidate[], day: string, clash: (id: string) => boolean = () => false): string {
  const mine = shortKo(w.ko)
  if (!mine) return ''
  const ok = (c: QuizCandidate) => {
    const k = shortKo(c.ko)
    // 같은 뜻 · 한쪽이 다른 쪽을 품는 뜻(「빠른」·「빠른 속도의」)은 빼서 둘 다 맞는 보기가 없게
    return c.id !== w.id && !!k && k !== mine && !k.includes(mine) && !mine.includes(k)
  }
  const samePos = cands.filter((c) => c.pos === w.pos && ok(c))
  const sameLevel = samePos.filter((c) => c.level && c.level === w.level)
  const pool = sameLevel.length >= 3 ? sameLevel : samePos.length ? samePos : cands.filter(ok)
  if (!pool.length) return ''
  // 뽑힌 것이 겹치면 그다음 것으로. 5천 개를 다 견주면 느려서 뽑힌 것만 본다
  const at = hash(`${w.id}|${day}`) % pool.length
  for (let i = 0; i < pool.length; i++) {
    const c = pool[(at + i) % pool.length]
    if (!clash(c.id)) return shortKo(c.ko)
  }
  return ''
}
