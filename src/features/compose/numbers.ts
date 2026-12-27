/*
 * 숫자를 글자로 쓴 것과 숫자로 쓴 것을 같게 (12/27). 듣고 쓰기에서 two hundred 를 듣고 200 이라고 쓰면 틀렸다고 했다.
 * 내 답을 정답이 쓴 꼴로 맞춰 준다: 200 → two hundred, $30 → thirty dollars, 50% → fifty percent, nineteen ninety-five → 1995.
 * 값이 같을 때만 바꾸니 틀린 숫자는 그대로 틀린다. 둘 다 normText 를 지난 글(소문자, 문장부호 없음)을 받는다
 */
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const ORDINAL: Record<string, string> = {
  one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth',
}

const below100 = (n: number) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : ''))

/** 이 수를 읽는 말. 백 · 천 자리의 a/one, 뒤에 붙는 and 까지 모두 */
export function numberWords(n: number): string[] {
  if (!Number.isInteger(n) || n < 0 || n >= 1e9) return []
  if (n < 100) return [below100(n)]
  const [unit, name] = n < 1000 ? [100, 'hundred'] : n < 1e6 ? [1000, 'thousand'] : [1e6, 'million']
  const k = Math.floor(n / unit)
  const rest = n % unit
  const heads = [...numberWords(k), ...(k === 1 ? ['a'] : [])].map((h) => `${h} ${name}`)
  if (!rest) return heads
  return heads.flatMap((h) => numberWords(rest).flatMap((r) => [`${h} ${r}`, `${h} and ${r}`]))
}

/** 해를 읽는 말: 1995 nineteen ninety-five, 1905 nineteen oh five, 2024 twenty twenty-four */
function yearWords(n: number): string[] {
  if (n < 1100 || n > 2099 || (n >= 2000 && n < 2010)) return []
  const [a, b] = [Math.floor(n / 100), n % 100]
  return b === 0 ? [`${below100(a)} hundred`] : [`${below100(a)} ${b < 10 ? `oh ${ONES[b]}` : below100(b)}`]
}

function ordinal(s: string): string {
  const [, head, last] = s.match(/^(.*?)([a-z]+)$/)!
  return head + (ORDINAL[last] ?? (last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`))
}

const TOKEN = /^(\$)?(\d{1,3}(?:,\d{3})+|\d+)(st|nd|rd|th|s|%)?$/

/** 숫자로 쓴 토큰 하나를 읽는 말들 ($30, 50%, 21st, 1950s) */
export function spoken(tok: string): string[] {
  const dec = tok.match(/^(\d+)\.(\d+)$/)
  if (dec) return numberWords(+dec[1]).map((x) => `${x} point ${[...dec[2]].map((d) => ONES[+d]).join(' ')}`)
  const m = tok.match(TOKEN)
  if (!m) return []
  const n = Number(m[2].replace(/,/g, ''))
  // 21th 는 없는 말이다
  if (/^(st|nd|rd|th)$/.test(m[3] ?? '') && m[3] !== (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')) return []
  const plain = [...numberWords(n), ...(m[2].includes(',') ? [] : yearWords(n))]
  const out = m[1]
    ? plain.map((x) => `${x} ${n === 1 ? 'dollar' : 'dollars'}`)
    : m[3] === '%'
      ? plain.flatMap((x) => [`${x} percent`, `${x} per cent`])
      : m[3] === 's'
        ? plain.map((x) => (x.endsWith('y') ? `${x.slice(0, -1)}ies` : `${x}s`))
        : m[3]
          ? plain.map(ordinal)
          : plain
  // twenty-five 와 twenty five
  return [...new Set(out.flatMap((x) => [x, x.replace(/-/g, ' ')]))].sort((a, b) => b.length - a.length)
}

const has = (s: string, x: string) => ` ${s} `.includes(` ${x} `)
const swap = (s: string, x: string, to: string) => ` ${s} `.replace(` ${x} `, () => ` ${to} `).trim()

/** 내 답의 숫자를 정답이 쓴 꼴로 바꾼다 */
export function matchNumbers(mine: string, want: string): string {
  let out = mine
  for (const t of mine.split(' ')) {
    if (!/\d/.test(t) || has(want, t)) continue
    const x = spoken(t).find((w) => has(want, w))
    if (x) out = swap(out, t, x)
  }
  for (const t of want.split(' ')) {
    if (!/\d/.test(t) || has(out, t)) continue
    // 정답은 1,000 인데 1000 이라고 쓴 것
    const bare = t.replace(/,/g, '')
    const x = bare !== t && has(out, bare) ? bare : spoken(t).find((w) => has(out, w))
    if (x) out = swap(out, x, t)
  }
  return out
}
