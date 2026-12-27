import { DETERMINERS, TIME_NOUN, TIME_STARTERS, isInfinitiveTo, type Lexicon, type Tok } from './tokens'

/*
 * 두 낱말이나 한 자리의 차이가 무엇인지 (12/27, 코덱스가 쓴 틀린 문장 240개와 맞는 문장 151개를 채점해 보고 더함).
 * 철자가 가까운 다른 낱말(careful ↔ carefully, you ↔ your)을 철자 실수로 보아 넘겼고,
 * 써도 되고 빼도 되는 말(that, help 뒤의 to)은 틀렸다고 했다
 */

const posOf = (lex: Lexicon, k: string) => (lex.forms.get(k) ?? []).flatMap((e) => (e.kind ? [] : lex.pos.get(e.id) ?? []))

/* ---------------- 낱말 둘 ---------------- */

function lyOf(adj: string): string[] {
  const out = [`${adj}ly`]
  if (/[^aeiou]y$/.test(adj)) out.push(`${adj.slice(0, -1)}ily`)
  if (/le$/.test(adj)) out.push(`${adj.slice(0, -1)}y`)
  if (/ic$/.test(adj)) out.push(`${adj}ally`)
  if (/ll$/.test(adj)) out.push(`${adj}y`)
  if (/ue$/.test(adj)) out.push(`${adj.slice(0, -1)}ly`)
  return out
}
/** -ly 를 붙이면 뜻이 달라지는 말 (hardly 거의 ~ 않다, lately 요즘): 꼴이 아니라 다른 낱말이다 */
const NOT_LY = new Set(['hard', 'late', 'near', 'most'])
const isLy = (adj: string, adv: string, lex: Lexicon) => (adj === 'good' && adv === 'well') || (!NOT_LY.has(adj) && lyOf(adj).includes(adv) && (posOf(lex, adj).includes('adj') || posOf(lex, adv).includes('adv')))

const PRONS = [
  'i me my mine myself', 'you your yours yourself yourselves', 'he him his himself', 'she her hers herself', 'it its itself',
  'we us our ours ourselves', 'they them their theirs themselves',
].map((x) => new Set(x.split(' ')))
const NUM_DET = [['this', 'these'], ['that', 'those'], ['another', 'other'], ['many', 'much'], ['few', 'little'], ['fewer', 'less']]
const COMP = [['more', 'most'], ['less', 'least'], ['better', 'best'], ['worse', 'worst']]
const pair = (xs: string[][], a: string, b: string) => xs.some(([p, q]) => (a === p && b === q) || (a === q && b === p))
/** 느끼게 하는 -ing 와 느끼는 -ed 가 갈리는 말의 줄기 */
const FEEL = /^(bor|excit|interest|surpris|disappoint|confus|embarrass|tir|exhaust|frighten|frustrat|shock|annoy|amaz|depress|relax|satisf|pleas|worr|amus|disgust|fascinat|terrif|thrill)(?:y?ing|i?ed)$/
const UNCOUNT = new Set((
  'information advice furniture equipment homework housework luggage baggage knowledge evidence research software hardware traffic weather news progress work money music ' +
  'bread rice water electricity garbage trash rubbish jewelry jewellery clothing scenery machinery poetry patience happiness fun luck permission transportation transport ' +
  'employment unemployment housing mail snow dust sugar salt butter meat milk violence courage wealth poverty pollution safety attention feedback stuff underwear footwear ' +
  'health anger peace literature gold silver oxygen steel cotton wool curiosity help'
).split(' '))
/** 셀 수 없는 말 (informations 는 어디서도 틀린다) */
export const uncount = (t: Tok) => UNCOUNT.has(t.form === 'pl' ? (t.lem ?? t.k) : t.k)

/** three-day, 10-year-old 처럼 수로 시작하는 이은 말 */
const COUNT_HEAD = /^(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|forty|fifty|hundred)-[a-z-]+$/

/** 이름말, 동사, 형용사를 만드는 꼬리 (music ↔ musical, develop ↔ development) */
const TAIL = /^(al|ial|ical|ment|ness|ful|less|ous|ious|ive|ative|ion|ation|ition|ity|y|ic|ant|ent|ance|ence|able|ible|er|or|ist|ism|en|th|hood|ship|dom|ary|ery)$/
/** 뿌리가 같고 품사가 다른 말인가 */
function kinWord(x: string, y: string, lex: Lexicon): boolean {
  const [s, l] = x.length < y.length ? [x, y] : [y, x]
  if (s.length < 4 || !posOf(lex, s).length || !posOf(lex, l).length) return false
  return [s, s.replace(/[ey]$/, ''), s.replace(/y$/, 'i')].some((b) => l.startsWith(b) && TAIL.test(l.slice(b.length)))
}
/** two million dollars 의 million: 앞에 수가 오면 -s 를 붙이지 않는다 */
const UNIT = /^(hundred|thousand|million|billion|dozen)$/

export type WordSub = 'ly' | 'pron' | 'comp' | 'feel' | 'slip' | 'kin'
/** 철자는 가깝지만 다른 낱말인가. 철자 실수로 볼 것이면 null. num = 뒷말의 수에 맞추는 말, irr = 꼴이 바뀌는 복수 */
export function otherWord(r: Tok, a: Tok, lex: Lexicon): { gp: 'word'; sub: WordSub } | { gp: 'num'; sub: 'det' | 'irr' | 'adj' | 'unit' | 'pl' | 'sg' } | null {
  const [x, y] = [r.k, a.k]
  if (pair(NUM_DET, x, y)) return { gp: 'num', sub: 'det' }
  if (PRONS.some((s) => s.has(x) && s.has(y))) return { gp: 'word', sub: 'pron' }
  if (pair(COMP, x, y)) return { gp: 'word', sub: 'comp' }
  // children 자리의 childrens, childs
  if (r.form === 'pl' && r.lem && !/s$/.test(x) && [`${x}s`, `${r.lem}s`, `${r.lem}es`].includes(y)) return { gp: 'num', sub: 'irr' }
  if (UNIT.test(x) && y === `${x}s`) return { gp: 'num', sub: 'unit' }
  if (x === 'people' && y === 'person') return { gp: 'num', sub: 'pl' }
  if (x === 'person' && y === 'people') return { gp: 'num', sub: 'sg' }
  // a three-day trip 자리의 three-days
  if (COUNT_HEAD.test(x) && y.startsWith(x.split('-')[0]) && y !== x && y.replace(/s(?=-|$)/g, '') === x.replace(/s(?=-|$)/g, '') && y.length > x.length) return { gp: 'num', sub: 'adj' }
  const [fx, fy] = [x.match(FEEL), y.match(FEEL)]
  if (fx && fy && fx[1] === fy[1] && /ing$/.test(x) !== /ing$/.test(y)) return { gp: 'word', sub: 'feel' }
  if (!r.cls && !a.cls && (isLy(x, y, lex) || isLy(y, x, lex) || (r.form === 'comp' && !!r.lem && isLy(r.lem, y, lex)))) return { gp: 'word', sub: 'ly' }
  if (!r.cls && !a.cls && !r.form && !a.form && kinWord(x, y, lex)) return { gp: 'word', sub: 'kin' }
  return null
}

/** 앱의 단어나 예문에 있는 말인가 (있으면 철자를 틀린 것이 아니라 다른 말을 쓴 것이다) */
export const realWord = (t: Tok, lex: Lexicon) => !!t.cls || lex.forms.has(t.k) || lex.lower.has(t.k)

const plurals = (k: string) => [`${k}s`, `${k}es`, ...(/[^aeiou]y$/.test(k) ? [`${k.slice(0, -1)}ies`] : []), ...(/fe?$/.test(k) ? [k.replace(/fe?$/, 'ves')] : [])]
/** 단어장에 없는 말끼리의 -s 차이 (cookie ↔ cookies). 철자 실수로 보아 넘겼다 → 꼴을 붙여 돌려준다 */
export function looseForms(R: readonly Tok[], ri: number, a: Tok): [Tok, Tok] | null {
  const r = R[ri]
  if (r.cls || a.cls || r.w || a.w || COUNT_HEAD.test(r.k)) return null
  const base = plurals(a.k).includes(r.k) ? a.k : plurals(r.k).includes(a.k) ? r.k : null
  if (!base) return null
  const kind = /^(he|she|it|who|they|we|i)$/.test(R[ri - 1]?.k ?? '') ? '3sg' : 'pl'
  const as = (t: Tok): Tok => (t.k === base ? { ...t, lem: base } : { ...t, lem: base, form: kind })
  return [as(r), as(a)]
}

/** 자리를 가리지 않고 바꿔 쓰는 이음말과 앞말 (each of 는 every of 로 못 쓴다) */
export const sameFunc = (r: Tok, a: Tok, next?: Tok) => pair([['although', 'though'], ['until', 'till'], ['each', 'every']], r.k, a.k) && next?.k !== 'of'

/** 늘 바꿔 쓰는 쉬운 말 (유의어 칸에 없는 것) */
const EVERYDAY = new Set((
  'everybody|everyone anybody|anyone somebody|someone child|kid shop|store big|large little|small journey|trip holiday|vacation film|movie begin|start mom|mum ' +
  'autumn|fall phone|telephone photo|picture photo|photograph father|dad mother|mom tv|television fridge|refrigerator maybe|perhaps nearly|almost quick|fast ' +
  'need|require buy|purchase hard|difficult area|region road|street garbage|trash rubbish|trash'
).split(' ').map((x) => x.split('|').sort().join('|')))
const VERB_FORM: Record<string, string> = { past: 'past', pp: 'past', ing: 'ing', '3sg': 's', pl: 's' }
/** 뜻이 통하는 다른 말인가. 어느 쪽 유의어 칸에 있어도 된다. same = 꼴(때, 수)도 같다: tried 자리의 attempted 는 되고 attempt 는 안 된다 */
export function synonym(r: Tok, a: Tok, lex: Lexicon): { same: boolean } | null {
  if (r.cls || a.cls) return null
  const [rl, al] = [r.lem ?? r.k, a.lem ?? a.k]
  const has = (x: Tok, y: string, yl: string) => !!x.w && !!lex.syn.get(x.w)?.some((s) => s === y || s === yl)
  if (!has(r, a.k, al) && !has(a, r.k, rl) && !EVERYDAY.has([rl, al].sort().join('|'))) return null
  // 품사가 다르면 그 자리에 못 쓴다 (go to school 자리의 educate)
  const [rp, ap] = [r, a].map((t) => (t.w ? (lex.pos.get(t.w) ?? []) : []))
  if (rp.length && ap.length && !rp.some((p) => ap.includes(p))) return null
  const f = (t: Tok) => VERB_FORM[t.form ?? ''] ?? ''
  return { same: f(r) === f(a) }
}

/* ---------------- 써도 되고 빼도 되는 말 ---------------- */

const THAT_VERB = new Set((
  'say warn think know believe hope feel find realize realise notice suggest agree decide show mean guess suppose understand remember forget hear see learn claim report admit ' +
  'expect fear prove discover wish imagine assume doubt predict argue'
).split(' '))
const TELL = new Set(['tell', 'remind', 'inform', 'convince', 'assure', 'warn', 'promise', 'show', 'teach'])
const THAT_ADJ = new Set('glad happy sure afraid sorry certain aware confident surprised proud worried pleased sad lucky clear true possible likely convinced'.split(' '))
/** 뒤에 「~라는」 절이 오는 이름말: 여기서 that 은 which 로 바꾸거나 뺄 수 없다 */
const THAT_NOUN = new Set((
  'fact idea news belief hope feeling chance evidence proof sign claim view report rumor rumour possibility conclusion opinion certainty myth suspicion doubt promise fear theory ' +
  'argument assumption impression rule agreement decision statement explanation announcement warning guarantee risk danger concern complaint condition requirement demand request ' +
  'suggestion proposal thought understanding knowledge awareness confidence reminder message saying way time reason contention insight'
).split(' '))
const SUBJ = /^(i|you|he|she|it|we|they|there)$/
const key = (t?: Tok) => t?.lem ?? t?.k ?? ''
const nounish = (t: Tok | undefined, lex: Lexicon) => !!t && !t.cls && (!t.w || !!lex.pos.get(t.w)?.includes('n'))

/** i 부터가 주어와 동사를 갖춘 절인가 (felt a tear in my eye 의 a tear 는 아니다) */
function clauseAt(toks: readonly Tok[], i: number, lex: Lexicon): boolean {
  for (let j = i + 1; j < toks.length; j++) {
    const [t, b] = [toks[j], toks[j - 1]]
    if (t.cls === 'aux' || t.cls === 'modal' || t.form === 'past' || t.form === '3sg' || /n't$/.test(t.k)) return true
    if (!t.form && !!t.w && !!lex.pos.get(t.w)?.includes('v') && (b.form === 'pl' || /^(i|you|we|they|people|children|men|women|police)$/.test(b.k) || (/ly$|^(never|often|always|still|also|only)$/.test(b.k) && j - i < 4))) return true
    if (t.cls === 'conj' || /^(to|how|what|which|who|as|when|if)$/.test(t.k) || b.comma) return false
  }
  return false
}

/** toks[i] 의 that 을 빼도 되는 자리인가 (said that it was, the book that I bought). 더한 that 도 같은 규칙으로 본다 */
export function thatFine(toks: readonly Tok[], i: number, lex: Lexicon): boolean {
  const [p, n] = [toks[i - 1], toks[i + 1]]
  if (!p || !n || /^(what|which|who|whose|how|that)$/.test(n.k)) return false
  // 뒤가 절의 주어인가. that film 처럼 하나를 가리키는 that 은 뒤에 이름말 하나가 바로 온다
  const subj = SUBJ.test(n.k) || n.cls === 'art' || DETERMINERS.has(n.k) || n.form === 'pl' || n.k === 'people' || /^(nobody|everyone|everybody|someone)$/.test(n.k) || /^[A-Z]/.test(n.t)
  // found (that) violent films can …: 꾸미는 말로 시작하는 주어
  const adj = !n.cls && !!n.w && !!lex.pos.get(n.w)?.includes('adj') && nounish(toks[i + 2], lex)
  if ((!subj && !adj) || !clauseAt(toks, i + 1, lex)) return false
  // found 는 「설립하다」로 읽힌다
  if (THAT_VERB.has(key(p)) || THAT_ADJ.has(p.k) || p.k === 'found') return true
  if (!subj) return false
  // so that he could → so he could 는 되지만, 결과를 말하는 so 에 that 을 더하면 어색하다 (so 뒤에 더한 that 은 부르는 쪽에서 막는다)
  if (p.k === 'so') return true
  // so funny (that) nobody …
  if (toks[i - 2]?.k === 'so' && !p.cls) return true
  if (TELL.has(key(toks[i - 2])) && (p.cls === 'pron' || nounish(p, lex))) return true
  // the book (that) I bought: 앞말이 관사 붙은 이름말이고, 때나 곳을 말하며 시작한 문장(Last year we …)이 아닐 때
  if (!/^(i|you|he|she|we|they)$/.test(n.k) || !nounish(p, lex) || p.comma || TIME_NOUN.test(p.k) || THAT_NOUN.has(key(p))) return false
  const f = toks[0]
  if (f.cls === 'prep' || f.cls === 'conj' || TIME_STARTERS.has(f.k)) return false
  return /^(everything|anything|something|nothing|all)$/.test(p.k) || toks.slice(Math.max(0, i - 4), i).some((t) => t.cls === 'art' || /^(only|first|every|any|same)$/.test(t.k))
}

const PERSON = new RegExp(
  '^(' +
    'man|men|woman|women|person|people|child|children|kid|boy|girl|friend|student|guest|neighbou?r|parent|mother|father|brother|sister|son|daughter|uncle|aunt|cousin|nurse|chef|guide|guard|king|queen|' +
    'hero|expert|member|patient|citizen|witness|volunteer|athlete|colleague|couple|anyone|someone|everyone|those|somebody|anybody|everybody|teacher|worker|manager|doctor|actor|actress|driver|player|' +
    'leader|writer|singer|farmer|customer|visitor|officer|owner|buyer|seller|reader|user|speaker|lawyer|engineer|soldier|sailor|professor|author|director|editor|investor|survivor|supporter|settler|' +
    'candidate|client|president|resident|agent|assistant|immigrant|servant|participant|applicant|babysitter|teenager|adult|traveler|traveller|tourist|scientist|artist|pianist|dentist|journalist|' +
    'musician|politician|physician|historian|thief|victim|partner|coach|judge|boss|employee|employer|contributor|researcher|stranger|passenger|entrepreneur|winner|beginner|learner' +
    ')s?$',
)
const person = (k: string) => PERSON.test(k) || /(ist|eer)s?$/.test(k)
const REL = new Set(['that', 'which', 'who', 'whom'])
/** 이름말을 꾸미는 who, which, that 을 서로 바꾼 것. ok = 바꿔도 되는 짝, null = 꾸미는 자리가 아님 */
export function relSwap(R: readonly Tok[], ri: number, a: Tok, lex: Lexicon): { ok: boolean } | null {
  const [r, p] = [R[ri], R[ri - 1]]
  if (!REL.has(r.k) || !REL.has(a.k) || !p || !(nounish(p, lex) || PERSON.test(p.k)) || !R[ri + 1]) return null
  const n = R[ri + 1]
  // the fact that · show which song · tell your coworker that · that evening · so cold that 은 앞말을 꾸미는 자리가 아니다
  if (THAT_NOUN.has(key(p)) || THAT_VERB.has(key(p)) || TELL.has(key(p)) || (r.k === 'that' && (TIME_NOUN.test(n.k) || R.slice(Math.max(0, ri - 5), ri).some((t) => /^(so|such)$/.test(t.k) || TELL.has(key(t)))))) return null
  // It was plain from her smile that … 의 that 은 앞말을 꾸미지 않는다
  if (r.k === 'that' && R[0].k === 'it' && R[1]?.cls === 'aux' && R[2]?.cls !== 'art') return null
  if (a.k === 'that') return { ok: !p.comma }
  if (a.k === 'which') return { ok: r.k === 'that' && !PERSON.test(p.k) }
  if (a.k === 'who') return { ok: r.k === 'whom' || (r.k === 'that' && person(p.k)) }
  return { ok: false }
}

/** 목적어 자리의 which, who 도 that 처럼 빼도 되고 넣어도 된다 (the book (which) I bought) */
export function whoFine(toks: readonly Tok[], i: number, lex: Lexicon): boolean {
  const [k, p] = [toks[i].k, toks[i - 1]]
  if (!p || !/^(which|who|whom)$/.test(k) || THAT_VERB.has(key(p)) || THAT_ADJ.has(p.k) || TELL.has(key(toks[i - 2]))) return false
  return (k === 'which' ? !PERSON.test(p.k) : person(p.k)) && thatFine(toks, i, lex)
}

const TO_ING = new Set(['begin', 'start', 'continue', 'like', 'love', 'hate', 'prefer'])
/** 뒤에 to + 원형과 -ing 가 다 오는 동사인가 (It started to rain / raining) */
export const toIngBoth = (t: Tok | undefined) => !!t && t.form !== 'ing' && TO_ING.has(key(t))

/** 앞쪽 다섯 낱말 안에 그 동사가 있고, 사이에는 목적어만 있나 */
function verbBefore(toks: readonly Tok[], i: number, verbs: ReadonlySet<string>, lex: Lexicon): boolean {
  for (let j = i - 1; j >= Math.max(0, i - 5); j--) {
    const t = toks[j]
    if (verbs.has(key(t)) && (j === 0 || t.form || !notObject(toks[j - 1], lex))) return j < i - 1 || verbs === HELP
    if (key(t) === 'listen' && verbs === SENSE) return true
    if (t.cls === 'aux' || t.cls === 'modal' || t.cls === 'conj' || t.k === 'that' || t.comma || t.form === 'past' || t.form === '3sg') return false
    if (t.cls === 'prep' && !(t.k === 'to' && key(toks[j - 1]) === 'listen')) return false
    if (!t.cls && t.w && !nounish(t, lex) && !lex.pos.get(t.w)?.includes('adj')) return false
  }
  return false
}
const HELP: ReadonlySet<string> = new Set(['help'])
const SENSE: ReadonlySet<string> = new Set(['see', 'hear', 'watch', 'feel', 'notice'])
/** 뒤에 이름말이 더 올 말 (a funny play 의 play 는 동사가 아니다) */
const notObject = (t: Tok | undefined, lex: Lexicon) =>
  !t || t.cls === 'art' || /^(my|your|his|its|our|their|this|that|these|those)$/.test(t.k) || (!!t.w && !!lex.pos.get(t.w)?.includes('adj') && !lex.pos.get(t.w)?.includes('n'))
/** help (me) (to) finish 의 to */
export const helpTo = (toks: readonly Tok[], i: number, lex: Lexicon) => isInfinitiveTo(toks as Tok[], i, lex) && !notObject(toks[i - 1], lex) && verbBefore(toks, i, HELP, lex)
const CAUSE: ReadonlySet<string> = new Set(['make', 'let', 'help'])
/** make, let, help 의 목적어 뒤 (helps you keep): 동사를 원래 꼴로 쓴다 */
export const causeVerb = (toks: readonly Tok[], i: number, lex: Lexicon) =>
  !!toks[i].w && !toks[i].form && !!lex.pos.get(toks[i].w!)?.includes('v') && (toks[i - 1]?.cls === 'pron' ? !DETERMINERS.has(toks[i - 1].k) || toks[i - 1].k === 'her' : nounish(toks[i - 1], lex)) && verbBefore(toks, i, CAUSE, lex)
/** heard the band play / playing */
export const senseVerb = (toks: readonly Tok[], i: number, lex: Lexicon) => !notObject(toks[i - 1], lex) && verbBefore(toks, i, SENSE, lex)
