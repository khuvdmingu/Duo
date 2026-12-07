/*
 * 그럴듯한 틀린 철자 만들기 (12/7, 철자 카드 첫 단계 「맞는 철자 고르기」).
 * 사람들이 실제로 많이 틀리는 방식만 쓴다. 흔한 것부터 세 묶음:
 *   1) 헷갈리는 덩어리 (-ance/-ence, -able/-ible, -tion/-sion, ie/ei …)·겹자음 빼기 (necessary → necesary)
 *   2) 겹자음 넣기 (adapt → addapt)
 *   3) 모음 하나 바꾸기·이웃한 두 글자 바꾸기·가운데 글자 하나 빼기
 * 첫 글자와 끝 글자는 건드리지 않는다 (거기가 다르면 너무 쉽게 티가 난다).
 */

const SWAPS: [string, string][] = [
  ['ie', 'ei'], ['ei', 'ie'],
  ['ance', 'ence'], ['ence', 'ance'], ['ant', 'ent'], ['ent', 'ant'],
  ['able', 'ible'], ['ible', 'able'], ['tion', 'sion'], ['sion', 'tion'],
  ['er', 'or'], ['or', 'er'], ['ary', 'ery'], ['ery', 'ary'],
  ['ous', 'us'], ['ph', 'f'], ['ck', 'k'], ['ce', 'se'], ['se', 'ce'],
  ['ise', 'ice'], ['ice', 'ise'], ['ful', 'full'],
  ['ate', 'ite'], ['ite', 'ate'], ['al', 'el'], ['el', 'al'], ['our', 'or'],
]
const VOWELS = 'aeiou'
const VOWEL_TO: Record<string, string> = { a: 'e', e: 'a', i: 'e', o: 'a', u: 'o' }
const isVowel = (c: string) => VOWELS.includes(c)

/** 틀린 철자 후보를 흔한 순서의 세 묶음으로. 진짜 단어인지 거르는 건 부르는 쪽에서 */
export function misspellings(word: string): string[][] {
  const w = word.toLowerCase()
  if (w.length < 3 || !/^[a-z'-]+$/.test(w)) return [[], [], []]
  const t1 = new Set<string>()
  const t2 = new Set<string>()
  const t3 = new Set<string>()
  const last = w.length - 1
  for (let i = 1; i < last; i++) {
    const c = w[i]
    if (isVowel(c) || !/[a-z]/.test(c)) continue
    if (w[i + 1] === c) t1.add(w.slice(0, i) + w.slice(i + 1))
    else if (w[i - 1] !== c) t2.add(w.slice(0, i) + c + w.slice(i))
  }
  for (const [a, b] of SWAPS) {
    let at = w.indexOf(a, 1)
    while (at > 0) {
      t1.add(w.slice(0, at) + b + w.slice(at + a.length))
      at = w.indexOf(a, at + 1)
    }
  }
  for (let i = 1; i < last; i++) if (isVowel(w[i])) t3.add(w.slice(0, i) + VOWEL_TO[w[i]] + w.slice(i + 1))
  for (let i = 1; i < last - 1; i++) if (w[i] !== w[i + 1]) t3.add(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2))
  if (w.length >= 6) for (let i = 2; i < last - 1; i++) t3.add(w.slice(0, i) + w.slice(i + 1))
  const seen = new Set<string>([w])
  return [t1, t2, t3].map((t) =>
    [...t].filter((x) => {
      if (x.length < 3 || seen.has(x)) return false
      seen.add(x)
      return true
    }),
  )
}

const shuffled = (xs: string[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])

/** n개 고르기: 흔한 묶음에서 둘까지, 그다음 묶음에서 하나씩, 모자라면 나머지에서 */
export function pickMisspellings(word: string, n: number, isReal: (x: string) => boolean = () => false): string[] {
  const tiers = misspellings(word).map((t) => shuffled(t.filter((x) => !isReal(x))))
  const out: string[] = []
  const take = (xs: string[], k: number) => {
    for (const x of xs) if (out.length < n && k > 0 && !out.includes(x)) (out.push(x), k--)
  }
  take(tiers[0], 2)
  take(tiers[1], 1)
  take(tiers[2], 1)
  for (const t of tiers) take(t, n)
  // 원래 단어가 대문자로 시작하면 보기도 맞춰 준다
  return word[0] === word[0].toUpperCase() ? out.map((x) => x[0].toUpperCase() + x.slice(1)) : out
}
