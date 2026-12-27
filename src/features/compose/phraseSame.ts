/*
 * 덩어리째 바꿔 써도 되는 말 (12/27): many ↔ a lot of, despite ↔ in spite of, care for ↔ take care of.
 * 낱말 하나씩 견주면 둘셋이 한꺼번에 틀린 것이 되어 miss 였다. 채점하기 전에 내가 쓴 덩어리를 정답의 덩어리로 바꿔 두고,
 * 바꾼 것은 「뜻은 통해요」(word.syn)로 알려 준다. 글은 normText 를 거친 것(소문자, 문장부호 없음)이어야 한다.
 */
interface Group {
  /** 바꿔 쓰는 덩어리들 */
  xs: string[]
  /** 정답에 이 가운데 하나가 있을 때만 (거꾸로는 안 될 때) */
  want?: string[]
  /** 정답이나 내 문장이 이 꼴이면 바꾸지 않는다 */
  not?: RegExp
  /** 정답의 덩어리 뒤(앞)가 이럴 때만 */
  next?: RegExp
  prev?: RegExp
}

const NUM = /^(\d|a (hundred|thousand|million|dozen|year|month|week|day|hour)|half|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)/
export const GROUPS: Group[] = [
  // many of us · how many 의 many 는 a lot of 로 못 바꾼다
  { xs: ['a lot of', 'lots of', 'a large number of', 'many'], want: ['many'], not: /\b(how|so|too|as|very|the|these|those|not|that) many\b|\bmany (of|a|more|times)\b/ },
  { xs: ['a lot of', 'lots of', 'plenty of'] },
  { xs: ['a lot of', 'lots of', 'many'], want: ['a lot of', 'lots of'], next: /^(\w+[^s]s|people|children|men|women)\b/ },
  { xs: ['in spite of', 'despite'] },
  { xs: ['because of', 'due to', 'owing to'] },
  { xs: ['even though', 'although', 'though'], not: /\bas though\b|\bthough$/ },
  { xs: ['because', 'since', 'as'], want: ['because'], not: /\bbecause of\b|\b(as|such) \w+ as\b/ },
  { xs: ['must', 'has to', 'have to'], not: /\bmust (not|have|be)\b|\b(not|do|does|did|will|may|might|would|don't|doesn't|didn't) (\w+ )?have to\b/ },
  { xs: ['have to', 'need to'] },
  { xs: ['has to', 'needs to'] },
  { xs: ['is able to', 'can'] },
  { xs: ['are able to', 'can'] },
  { xs: ['is going to', 'will'], not: /\bis going to the\b/ },
  { xs: ['are going to', 'will'], not: /\bare going to the\b/ },
  { xs: ['am going to', 'will'], not: /\bam going to the\b/ },
  { xs: ['want to', 'would like to'], not: /\b(not|do|does|did|don't|doesn't|didn't) (\w+ )?want to\b/ },
  { xs: ['wants to', 'would like to'] },
  { xs: ['plan to', 'are planning to', 'am planning to'] },
  { xs: ['plans to', 'is planning to'] },
  { xs: ['planned to', 'was planning to', 'were planning to'] },
  { xs: ['such as', 'like'], want: ['such as'] },
  { xs: ['each other', 'one another'] },
  { xs: ['instead of', 'rather than'] },
  { xs: ['for example', 'for instance'] },
  { xs: ['these days', 'nowadays'] },
  { xs: ['at the moment', 'right now', 'at present', 'currently'] },
  { xs: ['almost never', 'hardly ever', 'rarely', 'seldom'] },
  { xs: ['at last', 'finally'] },
  { xs: ['at first', 'initially'] },
  { xs: ['all of a sudden', 'suddenly'] },
  { xs: ['next to', 'beside'] },
  { xs: ['close to', 'near'], next: /^(the|a|an|my|our|his|her|their)\b/ },
  { xs: ['more than', 'over'], next: NUM },
  { xs: ['a bit', 'slightly', 'a little'], want: ['a bit', 'slightly'], not: /\ba bit of\b/ },
  { xs: ['and then', 'then'] },
  { xs: ['wait a moment', 'wait for a moment'] },
  { xs: ['wait a minute', 'wait for a minute'] },
  { xs: ['a few', 'several'], not: /\b(quite|only|just) a few\b/ },
]
/** 넓은 곳 전체 */
for (const [p, one] of [['country', 'nationwide'], ['world', 'worldwide'], ['city', ''], ['region', ''], ['nation', 'nationwide']])
  GROUPS.push({ xs: [...['across', 'throughout', 'all over', 'around'].map((x) => `${x} the ${p}`), ...(one ? [one] : [])] })
/** 늘 하는 요일 */
for (const d of ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']) {
  for (const t of ['morning', 'afternoon', 'evening', 'night']) GROUPS.push({ xs: [`every ${d} ${t}`, `each ${d} ${t}`, `on ${d} ${t}s`] })
  GROUPS.push({ xs: [`every ${d}`, `each ${d}`, `on ${d}s`], not: new RegExp(`\\b${d}s? (morning|afternoon|evening|night)`) })
}
/** 동사 덩어리: 다섯 꼴(원형, -s, 과거, 과거분사, -ing)을 같은 꼴끼리 */
const FORMS: Record<string, string> = {
  take: 'take takes took taken taking', come: 'come comes came come coming', throw: 'throw throws threw thrown throwing', put: 'put puts put put putting',
  seek: 'seek seeks sought sought seeking', deal: 'deal deals dealt dealt dealing', cancel: 'cancel cancels cancelled cancelled cancelling',
}
const forms = (v: string): string[] => {
  if (FORMS[v]) return FORMS[v].split(' ')
  const e = v.endsWith('e')
  return [v, `${v}s`, e ? `${v}d` : `${v}ed`, e ? `${v}d` : `${v}ed`, e ? `${v.slice(0, -1)}ing` : `${v}ing`]
}
for (const line of [
  'care for|look after|take care of', 'ask for|request', 'come back|return', 'call off|cancel', 'throw away|discard', 'put off|postpone|delay',
  'deal with|handle', 'turn down|reject', 'take part in|participate in', 'look for|search for|seek',
]) {
  const each = line.split('|').map((p) => {
    const [v, ...rest] = p.split(' ')
    return forms(v).map((f) => [f, ...rest].join(' '))
  })
  // request, delay, return 은 이름말이기도 하다: 원형은 동사 자리에서만, -s 는 목적어가 뒤따를 때만
  const back = line.startsWith('come back')
  // came 과 come 처럼 과거와 과거분사가 다른 동사: have came back, the students come back(과거 자리)을 맞다고 하지 않는다
  const two = each.some((x) => x[2] !== x[3])
  for (let i = 0; i < 5; i++)
    GROUPS.push({
      xs: each.map((x) => x[i]),
      ...(i === 0 ? { prev: /\b(to|can|could|will|would|shall|should|must|may|might|not|don't|didn't|doesn't|can't|won't|please|i|you|we|they)$/ } : {}),
      ...(two && i === 2 ? { prev: /^(?!.*\b(have|has|had|is|are|was|were|be|been|being|get|got)( \w+ly| not| already| just| never)?$)/ } : {}),
      ...(two && i === 3 ? { prev: /\b(have|has|had|is|are|was|were|be|been|being|get|got)( \w+ly| not| already| just| never)?$/ } : {}),
      // return the books 는 come back 으로 못 바꾼다
      ...(back ? { next: /^($|to|home|from|in|at|on|with|after|before|as|when|until|by|for|soon|late|early|and)( |$)/, not: /\b(is|are|was|were|be|been|being) returned\b/ } : i === 1 ? { next: /^(a|an|the|my|your|his|her|its|our|their|it|them|him|us|me|this|that|these|those|more|all|some|any)\b/ } : {}),
    })
}

const has = (s: string, p: string) => ` ${s} `.includes(` ${p} `)
/** 가운데 가장 긴 것 (and then 안의 then 을 따로 세지 않는다) */
const longest = (s: string, xs: readonly string[]) => xs.filter((x) => has(s, x)).sort((a, b) => b.length - a.length)[0]

/** 내가 쓴 덩어리의 is, are, has 가 앞의 주어와 맞나. 바꿔 버리면 we is able to 까지 맞다고 하게 된다. 가르기 어려우면 아니라고 한다 */
function agrees(text: string, m: string): boolean {
  const verb = m.split(' ')[0]
  if (!/^(is|are|am|was|were|has|have|want|wants|need|needs)$/.test(verb)) return true
  const before = ` ${text} `.split(` ${m} `)[0].trim().split(' ').filter((x) => !/^(also|really|often|still|always|never|just|only|usually|now|probably)$/.test(x))
  const s = before[before.length - 1] ?? ''
  if (/^(i|you|we|they|he|she|it)$/.test(s)) return s === 'i' ? /^(am|was|have|want|need)$/.test(verb) : /^(you|we|they)$/.test(s) ? /^(are|were|have|want|need)$/.test(verb) : /^(is|was|has|wants|needs)$/.test(verb)
  // a man who was planning to: 바로 앞 이름말을 본다
  if (s === 'who' && /^(was|were|is|are)$/.test(verb)) {
    const h = before[before.length - 2] ?? ''
    return /(people|children|men|women|[^s]s)$/.test(h) ? /^(are|were)$/.test(verb) : /^(is|was)$/.test(verb)
  }
  if (!s || /^(who|that|which|and|not|to)$/.test(s) || before.slice(-5).some((x) => /^(of|in|on|at|from|with|for|by|and|about|near)$/.test(x))) return false
  const many = /^(people|children|men|women|police|these|those)$/.test(s) || (/[^s]s$/.test(s) && !/'s$|^(this|news|bus|gas|physics|politics|mathematics|economics|gymnastics)$/.test(s))
  return many ? /^(are|were|have|want|need)$/.test(verb) : /^(is|was|has|wants|needs)$/.test(verb)
}

/** 내가 쓴 글에서 덩어리를 정답의 덩어리로 바꾼다. target = 목표 단어 (그 말이 든 덩어리는 바꾸지 않는다) */
export function swapPhrases(typed: string, want: string, target: readonly string[]): { text: string; swaps: { got: string; want: string }[] } {
  let text = typed
  const swaps: { got: string; want: string }[] = []
  for (const g of GROUPS) {
    const w = longest(want, g.xs)
    const m = longest(text, g.xs)
    if (!w || !m || w === m || (g.want && !g.want.includes(w))) continue
    // 정답에도 있는 말이면 그 자리의 말이다
    if (has(want, m) && !has(w, m)) continue
    if (has(text, w) && !has(m, w)) continue
    if (g.not && (g.not.test(want) || g.not.test(text))) continue
    if (w.split(' ').some((x) => target.includes(x))) continue
    const [l, n] = ` ${want} `.split(` ${w} `)
    if ((g.next && !g.next.test((n ?? '').trim())) || (g.prev && !g.prev.test(l.trim()))) continue
    // i has to 자리의 have to 는 수 일치를 틀린 것이다
    if (/^ha(s|ve) to$/.test(w) && /^ha(s|ve) to$/.test(m)) continue
    if (!agrees(text, m)) continue
    text = ` ${text} `.replace(` ${m} `, ` ${w} `).trim()
    swaps.push({ got: m, want: w })
  }
  // in order to V ↔ to V
  const long = / in order to (\w+) /
  const [lw, lt] = [long.exec(` ${want} `), long.exec(` ${text} `)]
  if (lw && !lt && has(text, `to ${lw[1]}`)) {
    text = ` ${text} `.replace(` to ${lw[1]} `, lw[0]).trim()
    swaps.push({ got: 'to', want: 'in order to' })
  } else if (lt && !lw && has(want, `to ${lt[1]}`)) {
    text = ` ${text} `.replace(lt[0], ` to ${lt[1]} `).trim()
    swaps.push({ got: 'in order to', want: 'to' })
  }
  return { text, swaps }
}
