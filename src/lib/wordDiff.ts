/*
 * 말한 문장과 목표 문장을 낱말로 맞대 보기 (12/24 말하기). spellDiff 의 낱말판.
 * 최장 공통 부분열로 맞는 낱말을 찾고, 목표 낱말마다 말했는지 표시한다.
 * 관사(a, an, the)는 한국어에 없어 가장 오래 빠뜨리는 곳이라 따로 센다.
 */
export interface DiffWord {
  /** 화면에 보일 글 (문장부호 포함) */
  text: string
  ok: boolean
  article: boolean
}
export interface WordDiff {
  words: DiffWord[]
  /** 목표에 없는데 들린 낱말 */
  extra: string[]
  articles: { ok: number; n: number }
  /** 맞은 낱말 비율 0~1 */
  score: number
}

const ARTICLE = new Set(['a', 'an', 'the'])
const NUM: Record<string, string> = { '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine', '10': 'ten' }
/** 받아쓰기가 줄여 적거나 숫자로 적는 것을 같은 말로 본다 */
const SHORT: [RegExp, string][] = [
  [/\b(they|we|you)'re\b/g, '$1 are'],
  [/\bi'm\b/g, 'i am'],
  [/\b(it|he|she|that|there)'s\b/g, '$1 is'],
  [/\bi'd\b/g, 'i would'],
]

export function normWords(s: string): string[] {
  let t = s.toLowerCase().replace(/[’‘]/g, "'")
  for (const [re, to] of SHORT) t = t.replace(re, to)
  return (t.match(/[a-z0-9']+/g) ?? []).map((w) => NUM[w] ?? w)
}

export function wordDiff(target: string, heard: string): WordDiff {
  const texts = target.trim().split(/\s+/).filter(Boolean)
  // 화면 낱말 하나가 견줄 낱말 둘일 수 있다 (it's → it is). 다 맞아야 맞은 것
  const x = texts.flatMap((w, i) => normWords(w).map((k) => ({ k, i })))
  const y = normWords(heard)
  const L = Array.from({ length: x.length + 1 }, () => Array<number>(y.length + 1).fill(0))
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i][j] = x[i].k === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const miss = new Set<number>()
  const extra: string[] = []
  let i = 0
  let j = 0
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i].k === y[j]) {
      i++
      j++
    } else if (j >= y.length || (i < x.length && L[i + 1][j] >= L[i][j + 1])) miss.add(x[i++].i)
    else extra.push(y[j++])
  }
  const words = texts.map((text, n) => ({ text, ok: !miss.has(n), article: ARTICLE.has(normWords(text)[0] ?? '') }))
  const arts = words.filter((w) => w.article)
  return {
    words,
    extra,
    articles: { ok: arts.filter((w) => w.ok).length, n: arts.length },
    score: words.length ? words.filter((w) => w.ok).length / words.length : 0,
  }
}
