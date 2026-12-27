import { aOrAn, DETERMINERS, TEAM_LIKE, theOnlyAt, type GP, type Lexicon, type Tok } from './tokens'

/*
 * 「이 자리에서는 바꿔 써도 되는 말」 (12/27). 맞는 문장을 틀렸다고 한 131개를 갈래로 나눠 본 뒤 만들었다.
 * - 목표 단어 자리는 여기서 받지 않는다: 외우려는 말이라 쉬운 말로 바꿔 쓰면 안 된다 (유의어 칸에 있는 말은 wordDiff.synonym 이 받는다)
 * - 듣고 쓰기에서는 부르지 않는다
 * - 관사(a, the)를 빼거나 더한 것은 여기서 풀지 않는다. 한국어에 없는 말이라 가장 많이 틀리는 곳이다
 */

/** 양쪽으로 바꿔 쓰는 말 */
const BOTH = (
  'protester|demonstrator strange|unusual illness|disease researcher|scientist select|choose bike|bicycle couch|sofa cab|taxi jail|prison truck|lorry math|maths math|mathematics ' +
  'ad|advertisement lab|laboratory grandma|grandmother grandpa|grandfather huge|enormous clever|smart frequently|often entirely|completely totally|completely nevertheless|nonetheless therefore|thus ' +
  'vanish|disappear yell|shout cheap|inexpensive well-paid|well-paying'
).split(' ')
/** 정답 > 내가 쓴 말. 거꾸로는 안 된다 (big deal 자리의 huge 는 되지만 receive 자리가 아닌 get 은 뜻이 많다) */
const EASIER = (
  'physician>doctor attorney>lawyer pupil>student infant>baby adolescent>teenager youngster>child automobile>car airplane>plane smartphone>phone exam>test gift>present elevator>lift apartment>flat ' +
  'soccer>football sidewalk>pavement petrol>gas faucet>tap beverage>drink location>place occupation>job assistance>help opportunity>chance error>mistake semester>term magazine>publication beak>bill tourist>visitor ' +
  'meticulous>careful huge>big enormous>big gigantic>huge tiny>small ancient>old intelligent>smart wealthy>rich glad>happy entire>whole initial>first odd>strange weird>strange ill>sick ' +
  'rapidly>quickly swiftly>quickly primarily>mainly extremely>very incredibly>very highly>very ' +
  'depart>leave construct>build demonstrate>show reveal>show indicate>show utilize>use commence>start commence>begin conceal>hide receive>get obtain>get retain>keep select>pick choose>pick ' +
  'discover>find inform>tell occur>happen comprehend>understand weep>cry'
).split(' ')
/** 동사로 쓰인 자리에서만 */
const VERBS = 'connect|link call|phone praise|commend respond|reply complete>finish repair>fix fund|finance permit|allow signify|mean assist>help'.split(' ')
/** 오르내리는 것 */
const LEVEL = /\b(prices?|output|sales|temperatures?|rates?|numbers?|costs?|profits?|values?|demand|production|population|income|stocks?|unemployment|inflation|exports?|imports?)\b/
/** 둘레에 이런 말이 있을 때만. at: next = 바로 뒤 네 낱말, before = 앞, all = 문장 */
const NEAR: [string, 'next' | 'before' | 'all', RegExp, true?][] = [
  ['raise|collect', 'next', /^(\w+ )?(money|funds?|donations?)\b/],
  ['reduce|cut', 'next', /\b(costs?|expenses?|spending|prices?|budgets?)\b/],
  ['see|watch', 'next', /\b(parade|show|game|match|movie|film|play|concert|performance|fireworks|sunset|sunrise|race)\b/],
  ['search|look', 'next', /^for\b/, true],
  // business class, first class 는 course 가 아니다
  ['course|class', 'before', /\b(offer|offers|offered|take|takes|took|taking|teach|teaches|taught|attend|attended|attending|evening|online)\b(?!.*\b(business|first|economy)$)/],
  ['study|research', 'before', /\b(the|this|our|their|new|recent)$/],
  ['explore|examine', 'before', /\b(study|report|research|paper|article|book|essay|chapter)$/],
  ['song|track', 'all', /\b(album|singer|band|playlist)\b/],
  ['area|field', 'all', /\bspeciali[sz]e/],
  ['water|moisture', 'all', /\b(soil|skin)\b/],
  ['contain|hold', 'before', /\b(bottle|box|cup|jar|tank|glass|bag|bucket|container)$/],
  ['contain>include', 'before', /\b(medicine|book|list|package|report|kit|meal|dish)$/],
  ['transport|transportation', 'before', /\bpublic$/],
  ['missing|lost', 'before', /\b(the|a|his|her|my|their|our)$/],
  ['final|last', 'next', /^(piece|slice|one|chapter|page|day|exam|game|match|minute|stage|round|step|lap|scene|episode)\b/],
  ['piece|slice', 'next', /^of (cake|pizza|bread|pie|cheese|toast|ham)\b/],
  ['small|young', 'next', /^(children|child|kids?)\b/],
  ['some|certain', 'next', /^(parts|areas|regions|countries|cases|people|foods|places|animals|plants|students|companies)\b/],
  ['part|region', 'next', /^of the (world|country|city|island)\b/],
  ['part|area', 'next', /^of the (world|country|city|island)\b/],
  ['region|area', 'all', /\S/],
  ['give|provide', 'next', /^(\w+ )?(money|support|help|food|information|advice|aid|funding|training|services?|care|shelter|assistance)\b/],
  ['give|make', 'next', /\b(speech|presentation)\b/],
  ['take|ride', 'next', /\b(train|bus|subway)\b/],
  ['much|far', 'next', /^(\w+er|more|less|better|worse)\b/],
  ...['fall|drop', 'fall|decrease', 'fall|decline', 'drop|decrease', 'drop|decline', 'decrease|decline', 'rise|increase', 'rise|climb'].map((p): [string, 'all', RegExp] => [p, 'all', LEVEL]),
  ['win|capture', 'next', /\b(championship|title|crown|medal)\b/],
  // 단어장의 표제어는 영국 철자(practise)다
  ['train|practice', 'next', /^(all|every|hard|together|daily|for)\b/, true],
  ['train|practise', 'next', /^(all|every|hard|together|daily|for)\b/, true],
]
const PAIRS = new Map<string, { verb?: true; near?: [string, RegExp] }>()
const put = (p: string, v: { verb?: true; near?: [string, RegExp] }) => {
  const [x, y] = p.split(/[|>]/)
  PAIRS.set(`${x} ${y}`, v)
  if (p.includes('|')) PAIRS.set(`${y} ${x}`, v)
}
for (const p of [...BOTH, ...EASIER]) put(p, {})
for (const p of VERBS) put(p, { verb: true })
for (const [p, at, re, verb] of NEAR) put(p, { near: [at, re], ...(verb ? { verb } : {}) })

const FORM: Record<string, string> = { past: 'past', pp: 'past', ing: 'ing', '3sg': 's', pl: 's' }
/** 이 낱말이 어떤 말의 어떤 꼴일 수 있나. 단어장에 없는 말(demonstrators)은 꼬리를 떼어 본다 */
function bases(t: Tok): [string, string][] {
  if (t.lem) return [[t.lem, FORM[t.form ?? ''] ?? t.form ?? '']]
  const k = t.k
  const out: [string, string][] = [[k, '']]
  const cut = (n: number, add = '') => k.slice(0, -n) + add
  if (/ies$/.test(k)) out.push([cut(3, 'y'), 's'])
  if (/es$/.test(k)) out.push([cut(2), 's'])
  if (/[^s]s$/.test(k) && !/[^aeiou]ys$/.test(k)) out.push([cut(1), 's'])
  if (/ied$/.test(k)) out.push([cut(3, 'y'), 'past'])
  if (/ed$/.test(k)) out.push([cut(2), 'past'], [cut(1), 'past'], [cut(3), 'past'])
  if (/ing$/.test(k)) out.push([cut(3), 'ing'], [cut(3, 'e'), 'ing'], [cut(4), 'ing'])
  return out
}

const words = (T: readonly Tok[], i: number, j: number) => T.slice(Math.max(0, i), j).map((t) => t.k).join(' ')
const asVerbHere = (R: readonly Tok[], i: number) => (i === 0 && !!R[1]?.cls) || /^(past|pp|ing|3sg)$/.test(R[i].form ?? '') || R[i - 1]?.cls === 'modal' || R[i - 1]?.form === 'pl' || /^(to|i|you|we|they|not|please|and)$/.test(R[i - 1]?.k ?? '') || (!!R[i].end && /^(do|does|did)$/.test(R.slice(0, i).find((t) => t.cls === 'aux')?.k ?? ''))

/** gets early access: 꾸미는 말 뒤에 이름말이 온다 (got angry with him, got home 은 아니다) */
const nounAhead = (R: readonly Tok[], i: number, lex: Lexicon) => {
  for (let j = i + 1; j < Math.min(R.length, i + 4); j++) {
    if (R[j].cls) return false
    const pos = lex.pos.get(R[j].w ?? '') ?? []
    if (pos.includes('n') && !pos.includes('adv') && !pos.includes('adj')) return true
  }
  return false
}

/** 유의어라도 이 자리에는 못 쓰나 */
export function synWrongHere(R: readonly Tok[], i: number, a: Tok, lex: Lexicon): boolean {
  // was received 를 was got 으로 쓰지는 않는다
  if ((a.lem ?? a.k) === 'get' && R[i - 1]?.lem === 'be') return true
  // got a letter 는 received 로 바꿔도 되지만 got angry, got home 은 안 된다
  const n = R[i + 1]
  if ((R[i].lem ?? R[i].k) === 'get' && /^(receive|obtain|gain|acquire)$/.test(a.lem ?? a.k)) return !(n?.cls === 'art' || (n && DETERMINERS.has(n.k)) || /^(it|them)$/.test(n?.k ?? '') || nounAhead(R, i, lex))
  return verbInNounSpot(R, i, a, lex)
}

/** 이름말 자리에 동사로만 쓰는 말을 넣었나 (hold a valid permit 자리의 allow) */
function verbInNounSpot(R: readonly Tok[], i: number, a: Tok, lex: Lexicon): boolean {
  const pos = a.w ? (lex.pos.get(a.w) ?? []) : []
  if (!pos.length || pos.some((p) => p !== 'v') || /^(past|pp|3sg|ing)$/.test(R[i].form ?? '')) return false
  let j = i - 1
  while (j >= Math.max(0, i - 2) && !R[j].cls && !R[j].form && !DETERMINERS.has(R[j].k)) j--
  return !!R[j] && j >= i - 3 && (R[j].cls === 'art' || (DETERMINERS.has(R[j].k) && !/^(this|that|these|those|all|both|each|few|many|some|most|more|which|what)$/.test(R[j].k)))
}

function pairOk(R: readonly Tok[], ri: number, a: Tok): boolean {
  for (const [x, f] of bases(R[ri])) for (const [y, g] of bases(a)) {
    const p = f === g ? PAIRS.get(`${x} ${y}`) : undefined
    if (!p) continue
    if (p.verb && !asVerbHere(R, ri)) continue
    if (p.near && !p.near[1].test(p.near[0] === 'next' ? words(R, ri + 1, ri + 5) : p.near[0] === 'before' ? words(R, 0, ri) : words(R, 0, R.length))) continue
    return true
  }
  return false
}

export const WEEKDAY = /^(mon|tues|wednes|thurs|fri|satur|sun)days?$/
const ABOUT = /^(about|around|approximately|roughly)$/
const PLACE = /^(river|lake|sea|ocean|beach|coast|shore|window|door|gate|entrance|road|fire|station|pool)$/
const OWN: Record<string, RegExp> = { my: /^(내|제)\s|(^|\s)(나의|저의)\s/, our: /우리|저희/, his: /(^|\s)(그의|자신의|자기)\s/, her: /(^|\s)(그녀의|자신의|자기)\s/, their: /(^|\s)(그들의|자신의|자기)\s/ }
/** 문장에 이런 말이 있으면 「우리」, 「자기」는 거기서 나온 말이다 */
const PERSON = /^(i|me|my|mine|myself|we|us|our|ours|ourselves|he|him|his|himself|she|her|hers|herself|they|them|their|theirs|themselves|its|itself|own)$/

/** the 뒤의 이름말이 여럿인가 (this 와 these 를 가른다) */
function pluralAfter(T: readonly Tok[], i: number): boolean {
  for (let j = i + 1; j < Math.min(T.length, i + 5); j++) {
    const t = T[j]
    if (t.cls || t.form === 'past' || t.form === '3sg') return false
    if (t.form === 'pl' || (!t.w && /[^s]s$/.test(t.k))) return true
  }
  return false
}

/** 한정하는 말과 이음말: 한국어 뜻에 그 말이 있거나 어느 쪽으로도 읽히면 둘 다 된다 */
function funcOk(R: readonly Tok[], ri: number, A: readonly Tok[], ai: number, ko: string): boolean {
  const [r, a, next, mine] = [R[ri], A[ai], R[ri + 1]?.k ?? '', A[ai + 1]?.k ?? '']
  // the 가 여럿이면 한국어 뜻의 「이」나 「우리」가 어느 것에 붙은 말인지 알 수 없다
  if (r.k === 'the' && !theOnlyAt(R as Tok[], ri) && R.filter((t) => t.k === 'the').length === 1) {
    // 문장에 this 가 따로 있으면 「이」는 그 말이다
    if (a.k === 'this' || a.k === 'these') return !R.some((t) => /^(this|these)$/.test(t.k)) && (a.k === 'these') === pluralAfter(R, ri) && /(^|\s)(이|이번|이런)\s(?!분|초|시간|주 |년|개월|명|번)|올해/.test(ko)
    if (Object.hasOwn(OWN, a.k)) return OWN[a.k].test(ko) && !R.some((t) => PERSON.test(t.k))
  }
  // 「한 청취자」는 one listener 로도 a listener 로도 쓴다
  const one = /(^|\s)한\s(?!번)|하나/.test(ko) && !/^(of|few|lot|little|bit|number|couple|great|day|week|month|year|time|hour|minute|second)$/.test(next)
  // only one bathroom 의 one 은 수를 세는 말이라 a 로 못 바꾼다
  if (one && r.k === 'one' && (a.k === 'a' || a.k === 'an')) return !!mine && !/^(only|just|exactly|everyone|wants?|than|at|least)$/.test(R[ri - 1]?.k ?? '') && aOrAn(mine) === a.k
  if (one && a.k === 'one' && (r.k === 'a' || r.k === 'an')) return ri === 0 && next !== 'single'
  // has only basic features ↔ has just ~. has only arrived 는 다른 말이다
  if (/^(only|just)$/.test(r.k) && /^(only|just)$/.test(a.k)) return /^(a|an|one|two|three|four|five)$/.test(next) || (/^(has|have|had|takes?|took|costs?|needs?|with|in|after|for|eats?|ate)$/.test(R[ri - 1]?.k ?? '') && !!R[ri + 1] && !R[ri + 1].form)
  // about half ↔ around half
  if (ABOUT.test(r.k) && ABOUT.test(a.k)) return /^(\d|half$|one$|two$|three$|four$|five$|six$|seven$|eight$|nine$|ten$|twelve$|fifteen$|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)/.test(next)
  // even worse 를 much worse 로. 거꾸로 훨씬(much)을 even 으로 쓰면 뜻이 달라진다
  if (r.k === 'even' && (a.k === 'much' || a.k === 'far')) return /^(\w{2,}er|more|less|worse)$/.test(next) && !/심지어|조차/.test(ko)
  // enquire whether ↔ enquire if
  if (/^(if|whether)$/.test(r.k) && /^(if|whether)$/.test(a.k)) return next !== 'or' && R.slice(Math.max(0, ri - 3), ri).some((t) => /^(ask|enquire|inquire|wonder|know|check|see|tell|sure|find|question|remember)$/.test(t.lem ?? t.k))
  if (r.k === 'when' && a.k === 'if') return /면[\s,.]/.test(ko) && !/때/.test(ko)
  // The team gave their coach. 거꾸로 staff, couple 처럼 사람 여럿으로만 보는 말은 its 로 못 받는다
  if (r.k === 'its' && a.k === 'their') return R.slice(0, Math.min(3, ri)).some((t) => t.form !== 'pl' && TEAM_LIKE.has(t.lem ?? t.k))
  if (r.k === 'their' && a.k === 'its') return R[0]?.cls === 'art' && /^(team|family|group|committee|band|government|council|party|army|choir|crew|club)$/.test(R[1]?.k ?? '') && !R.slice(2, ri).some((t) => t.k === 'their' || t.form === 'pl')
  if (r.k === 'following' && a.k === 'after') return R[ri + 1]?.cls === 'art'
  // after the team won 의 after 는 절을 끄니 following 으로 못 바꾼다
  if (r.k === 'after' && a.k === 'following') return R[ri + 1]?.cls === 'art' && !R.slice(ri + 2, ri + 7).some((t) => t.form === 'past' || t.form === '3sg' || t.cls === 'aux' || t.cls === 'modal')
  if (/^(concerning|regarding)$/.test(r.k)) return a.k === 'about'
  if (r.k === 'about' && /^(concerning|regarding)$/.test(a.k)) return /^(letter|question|report|information|article|email|message|news|advice|book|details|complaint|decision|rule|rules|concerns?|documents?)s?$/.test(R[ri - 1]?.k ?? '')
  if (/^(by|near)$/.test(r.k) && /^(by|near)$/.test(a.k)) return R[ri + 1]?.cls === 'art' && PLACE.test(R[ri + 2]?.k ?? '')
  return false
}

/** 정답 자리 ri 에 A[ai] 를 써도 되나. 되면 무른 차이의 갈래 */
export function sameHere(R: readonly Tok[], ri: number, A: readonly Tok[], ai: number, lex: Lexicon, ko = ''): { gp: GP; sub: string } | null {
  const [r, a] = [R[ri], A[ai]]
  if (r.target) return null
  if (WEEKDAY.test(r.k) && r.k.replace(/s$/, '') === a.k.replace(/s$/, '')) {
    // 늘 하는 일이면 on Sunday 도 on Sundays 도 된다
    return R[ri - 1]?.k === 'on' && !R.some((t) => t.form === 'past' || /^(was|were|did|had|will)$/.test(t.k)) ? { gp: 'num', sub: 'either' } : null
  }
  if (funcOk(R, ri, A, ai, ko)) return r.cls === 'prep' || a.cls === 'prep' ? { gp: 'prep', sub: 'either' } : { gp: 'word', sub: 'syn' }
  return !r.cls || !a.cls ? (pairOk(R, ri, a) && !synWrongHere(R, ri, a, lex) ? { gp: 'word', sub: 'syn' } : null) : null
}
