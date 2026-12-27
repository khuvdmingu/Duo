import type { Word } from '@/data/types'
import { buildFormIndex, formKinds, variantPairs, type FormEntry, type FormKind } from '@/lib/wordForms'

/*
 * 문장 만들기 1단계 (12/11, docs/handoff/sentence-make.md 3.3·3.4·부록 A·B)
 * 예문을 토큰으로 자르고, 닫힌 낱말 표와 꼴 표로 토큰마다 종류·꼴을 붙이고, 문장에 든 문법 지점을 찾는다.
 * DB 를 읽지 않는 순수 함수 — 단어 목록은 부르는 쪽이 buildLexicon 으로 넘긴다.
 */

/** 문법 지점 (문서 3.4) */
export type GP = 'art' | 'num' | 'prep' | 'tense' | 'agr' | 'order' | 'subj' | 'verb' | 'form' | 'spell' | 'word' | 'etc'
export const GPS: GP[] = ['art', 'num', 'prep', 'tense', 'agr', 'order', 'subj', 'verb', 'form', 'spell', 'word', 'etc']

/** 닫힌 낱말 종류 (부록 A) */
export type Cls = 'art' | 'prep' | 'aux' | 'modal' | 'pron' | 'conj'

export interface Tok {
  /** 보여 줄 글자 (첫 낱말은 이름이 아니면 소문자로 내린 것) */
  t: string
  /** 견줄 키: 소문자, ’→', 앞뒤 문장부호 뗌 */
  k: string
  /** [대괄호] 안의 목표 단어 */
  target?: true
  /** 단어장 단어 id (꼴 표로 찾은 것) */
  w?: string
  /** 표제어 (소문자). 닫힌 낱말 be·have·do 꼴도 표제어(be·have·do)를 단다 — 문서 3.3 에 더함: 같은 표제어 견주기에 쓴다 */
  lem?: string
  cls?: Cls
  /** 표제어와 다른 꼴일 때 */
  form?: FormKind
  /** 원문에서 이 낱말 뒤에 쉼표가 있었음 (받아 주는 다른 어순에서 앞 덩어리 끝을 찾는 데만 쓴다 — 문서 3.3 에 더함) */
  comma?: true
  /** 뒤에서 문장이 끝난다 (마침표, 물음표, 느낌표) */
  end?: true
}

/* ---------------- 닫힌 낱말 표 (부록 A) ---------------- */

export const ARTICLES = new Set(['a', 'an', 'the'])
export const PREPS = new Set([
  'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'about', 'into', 'over', 'under', 'after', 'before', 'during',
  'between', 'among', 'through', 'against', 'without', 'within', 'toward', 'towards', 'across', 'behind', 'beyond', 'near',
  'off', 'onto', 'since', 'until', 'upon', 'despite', 'like', 'as', 'than', 'above', 'below',
])
/** 전치사 헷갈림 묶음 — 함정 조각과 고르기 칸의 보기 */
export const PREP_GROUPS: string[][] = [
  ['in', 'on', 'at'], ['to', 'for'], ['of', 'from'], ['by', 'with'], ['during', 'for', 'while'], ['until', 'by'],
  ['between', 'among'], ['about', 'on', 'of'], ['into', 'to', 'in'], ['over', 'above'], ['under', 'below'],
]
const BE = ['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being']
const HAVE = ['have', 'has', 'had', 'having']
const DO = ['do', 'does', 'did']
export const AUX_LEM: Record<string, string> = Object.fromEntries([
  ...BE.map((x) => [x, 'be']), ...HAVE.map((x) => [x, 'have']), ...DO.map((x) => [x, 'do']),
])
export const MODALS = new Set(['will', 'would', 'can', 'could', 'shall', 'should', 'may', 'might', 'must'])
export const PRONS = new Set([
  'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them', 'my', 'your', 'his', 'its', 'our', 'their',
  'this', 'that', 'these', 'those', 'there',
])
/**
 * 소리는 같고 철자만 다른 짝 가운데 표제어의 다른 철자(variantPairs)에 없는 것 (12/27). 예문에 나오는 낱말만 읽고 골랐다.
 * 듣고 쓰기에서 neighborhood 로 써도 맞게. 소리가 다른 mum 과 mom, towards 와 toward 는 넣지 않는다
 */
const SPELL_PAIRS = `
neighbourhood neighborhood|neighbourhoods neighborhoods|archaeologist archeologist|archaeologists archeologists|aesthetic esthetic
fibre fiber|fibres fibers|practise practice|practises practices|practised practiced|practising practicing|dialled dialed|dialling dialing
centimetre centimeter|centimetres centimeters|millimetre millimeter|millimetres millimeters|kerb curb|organiser organizer|organisers organizers
volcanoes volcanos|mosquitoes mosquitos|adviser advisor|advisers advisors|cosy cozy|ageing aging|pyjamas pajamas|jeweller jeweler
enrolment enrollment|doughnut donut|doughnuts donuts|yoghurt yogurt|barbecue barbeque`

export const CONJS = new Set(['and', 'but', 'or', 'so', 'because', 'although', 'though', 'while', 'if', 'unless', 'when', 'whereas', 'who', 'which', 'whose', 'where'])
/** 가벼운 동사 (연어의 동사 고르기) */
export const LIGHT_VERBS = new Set(['make', 'do', 'take', 'have', 'give', 'get', 'pay', 'keep', 'hold', 'set', 'go', 'come', 'put', 'run', 'catch', 'draw', 'reach', 'raise'])
/** 함정에 쓰는 가벼운 동사 묶음 (문서 3.5) */
export const LIGHT_TRAPS = ['make', 'do', 'take', 'have', 'give', 'get']
/**
 * 가벼운 동사 둘이 다 어울리는 연어 (12/27, 가벼운 동사로 시작하는 연어 366개를 읽고 고름): give a presentation 자리의 make, do.
 * 「동사 이름말:다른 동사들」. 한국어 뜻으로 갈리는 것(have an appointment 있다 / make 잡다)은 넣지 않는다
 */
export const VERB_BOTH = new Map(`
have access:get|have fever:get|have swim:take|have abortion:get|have impact:make|have influence:make|have say:get|have nightmare:get
take measurement:make,get|take sample:get|take shot:have,get|take stand:make|take examination:do,have|take revenge:get|take shelter:get|take pleasure:have,get|take delight:have
take responsibility:have|take ownership:have|take lead:have,get|take hint:get|take pick:have|take initiative:have|take cue:get|take pulse:get|take role:have|take stance:have|take pity:have|take pride:have|take medication:have|take pill:have
make booking:do|make calculation:do|make comparison:do|make commitment:give|make contribution:give|make deal:do,get|make diagnosis:give,get|make donation:give|make pledge:give,take|make prediction:give
make profit:get,take,have|make recommendation:give|make reservation:get|make saving:get|make switch:do|make tackle:do|make withdrawal:do|make recovery:have|make impression:give,have|make adjustment:do|make announcement:give
make apology:give|make appointment:get|make assessment:do,give|make excuse:give,have|make substitution:do|make correction:do|make modification:do|make fortune:get|make comeback:have|make confession:give|make attempt:have|make assertion:give|make concession:give
get approval:have|get publicity:have|get divorce:have|get grip:take,have|get tattoo:have|get vaccination:have|get vaccine:have,take|get grade:have,make|get wrong:have|get better:have|get feel:have|get hold:take
give demonstration:do,make|give presentation:do,make|give definition:make|give command:make|give assurance:make|give injection:do|give warning:make|do workout:have,get
reach agreement:make,have,get|reach compromise:make,get|reach settlement:make,get|reach verdict:give,get|reach consensus:have,get|reach destination:get
draw conclusion:make|draw distinction:make|draw analogy:make|draw diagram:make,do|draw inspiration:take,get
hold protest:have,do|hold election:have|hold workshop:have,do,give|hold seminar:have,do,give|hold exhibition:have,do|hold referendum:have,do|hold qualification:have,get|hold copyright:have,get|hold patent:have,get|hold accountable:make|hold hostage:take
pay deposit:make,give|pay tribute:give|pay extra:give|set limit:make,give|set boundaries:make,have|set timeline:make,give|set agenda:make|set committee:make|raise funds:get|raise objection:make,have|raise cattle:have
run marathon:do|run simulation:do,make|run stall:have|run ad:do,make|run risk:take|catch chill:get,have,take|catch glimpse:get,have|catch sight:get
keep journal:have,make|keep hold:get,take,have|keep balance:get,have|keep touch:get|keep receipt:get,take,have|keep steady:have|put perspective:get|put cap:get`.trim().split(/[|\n]/).map((x) => {
  const [k, v] = x.split(':')
  return [k, v.split(',')] as [string, string[]]
}))
/** 하나로도 여럿으로도 보는 주어 (the team is / are): 영국식과 미국식이 다르다. news, politics 처럼 단수로만 쓰는 말은 넣지 않는다 */
export const TEAM_LIKE = new Set(['team', 'staff', 'family', 'committee', 'jury', 'audience', 'crew', 'government', 'majority', 'minority', 'group', 'couple', 'crowd', 'band', 'data', 'public', 'media', 'press', 'none', 'council', 'party', 'army', 'choir', 'orchestra', 'club', 'class'])
/** i 자리 동사를 단수로 써도 복수로 써도 되나: the team is / are, If I were / was you */
export function agrEither(toks: readonly Tok[], i: number): boolean {
  // If you was 는 어느 쪽으로도 틀린다 (12/27 코덱스 검토)
  if ((toks[i]?.k === 'were' || toks[i]?.k === 'was') && toks.slice(0, i).some((t) => t.k === 'if' || t.lem === 'wish' || t.k === 'wish')) {
    const s = toks[i - 1]
    return !!s && !/^(you|we|they|these|those)$/.test(s.k) && s.form !== 'pl'
  }
  // 바로 앞이거나, the staff at the hotel were 처럼 앞말 덩어리를 사이에 둔 주어
  for (let j = i - 1; j >= Math.max(0, i - 5); j--)
    if (toks[j].form !== 'pl' && TEAM_LIKE.has(toks[j].lem ?? toks[j].k) && (j === i - 1 || toks[j + 1].cls === 'prep')) {
      // participation in class improves 의 주어는 class 가 아니다 (12/27)
      let h = j - 1
      while (h >= 0 && (toks[h].cls === 'art' || toks[h].cls === 'pron')) h--
      if (toks[h]?.cls !== 'prep') return true
    }
  return false
}
/** 이 연어의 첫 동사를 lv 로 바꿔도 맞나 */
export function verbEither(toks: readonly Tok[], lv: string): boolean {
  const v = toks[0]?.lem ?? toks[0]?.k
  // go to heaven / get to heaven, come loose / get loose
  if ((v === 'go' || v === 'come') && lv === 'get') return /^(to|loose|undone|free|home|back|close|near|past|through|out|off|away|along|there|here)$/.test(toks[1]?.k ?? '')
  return toks.slice(1).some((t) => VERB_BOTH.get(`${v} ${t.k}`)?.includes(lv) || (!!t.lem && VERB_BOTH.get(`${v} ${t.lem}`)?.includes(lv)))
}
/** 관사 대신 앞에 올 수 있는 한정사 (관사 없는 복수 명사 = ∅ 자리 판정) */
export const DETERMINERS = new Set([
  'a', 'an', 'the', 'this', 'that', 'these', 'those', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'some', 'any', 'many',
  'few', 'several', 'all', 'both', 'each', 'every', 'no', 'more', 'most', 'other', 'such', 'what', 'which', 'whose', 'much',
  'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'hundreds', 'thousands', 'millions', 'enough',
])
/** the 만 되는 앞뒤 말 (부록 A): 걸리면 a↔the 를 굳게 본다 */
export const THE_ONLY = new Set(['same', 'only', 'first', 'last', 'next', 'sun', 'moon', 'world', 'sky', 'internet', 'environment', 'government'])
const THE_ONLY_OF = new Set(['rest', 'end', 'middle', 'top'])
/** 때를 나타내는 말 (받아 주는 다른 어순, 문서 4.1) */
export const TIME_STARTERS = new Set(['yesterday', 'today', 'tomorrow', 'now', 'recently', 'sometimes', 'usually', 'often', 'every', 'last', 'next', 'tonight', 'later', 'soon', 'finally', 'suddenly', 'once'])

/** in, on, at 가운데 둘이 다 되는 말 (on/in time, at/on the weekend, in/at the end …): 이 말 앞의 전치사는 안 바꾼다 */
export const IN_ON_AT_BOTH = new Set(['time', 'weekend', 'weekends', 'end', 'beginning', 'start', 'street', 'road', 'school', 'hospital', 'team', 'corner', 'back', 'front', 'list', 'field', 'area', 'place', 'site', 'market', 'board'])
/** 때를 나타내는 이름말 (in the morning / on Monday morning 처럼 앞말에 따라 전치사가 달라진다) */
export const TIME_NOUN = /^((mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|march|april|may|june|july|august|september|october|november|december|mornings?|afternoons?|evenings?|nights?|noon|midnight|weekends?|minutes?|hours?|days?|weeks?|months?|years?|decades?|century|centuries|semester|spring|summer|autumn|fall|winter|\d{4})$/

/**
 * 전치사 뒤 이름말 덩어리의 열쇠: 관사나 소유격이 있나 + 마지막 말 (at the city hospital → 1|hospital).
 * 때를 나타내는 말은 덩어리째 본다 (in the morning 과 on Monday morning 이 같은 열쇠가 되지 않게). stop = 이 낱말 뒤에 문장부호
 */
export function prepHead(ks: readonly string[], stop: (j: number) => boolean, i: number): string | null {
  let j = i + 1
  while (j < ks.length && /^(art|pron)$/.test(closedCls(ks[j]) ?? '')) j++
  const det = j > i + 1 ? 1 : 0
  const run: string[] = []
  for (; j < ks.length && run.length < 4 && !closedCls(ks[j]); j++) {
    run.push(ks[j])
    if (stop(j)) break
  }
  const head = run[run.length - 1]
  if (!head) return null
  return `${det}|${TIME_NOUN.test(head) ? run.join(' ') : head.length > 3 && /[^s]s$/.test(head) ? head.slice(0, -1) : head}`
}

/** 한국어 화자 함정 동사 (부록 B): 표제어 → 잘못 붙이는 전치사 */
export const DIRECT_VERBS: Record<string, string[]> = {
  discuss: ['about'], mention: ['about'], marry: ['with'], resemble: ['with'], enter: ['into', 'to'], reach: ['to', 'at'],
  approach: ['to'], attend: ['to', 'at'], contact: ['to', 'with'], answer: ['to'], join: ['to', 'in'], await: ['for'],
  access: ['to'], lack: ['of'], emphasize: ['on'], oppose: ['to', 'against'], influence: ['on'], affect: ['on', 'to'],
}

export function closedCls(k: string): Cls | undefined {
  if (ARTICLES.has(k)) return 'art'
  if (PREPS.has(k)) return 'prep'
  if (MODALS.has(k)) return 'modal'
  if (k in AUX_LEM) return 'aux'
  if (PRONS.has(k)) return 'pron'
  if (CONJS.has(k)) return 'conj'
  return undefined
}

/* ---------------- 단어장 꼴 표 ---------------- */

export interface Lexicon {
  forms: Map<string, FormEntry[]>
  /** 단어 id → 그 단어의 꼴 [모양, 종류, 과거분사이기도 함] */
  kinds: Map<string, [string, FormKind | undefined, boolean?][]>
  /** 단어 id → 유의어 (소문자) */
  syn: Map<string, string[]>
  /** 단어 id → 품사 */
  pos: Map<string, string[]>
  /** 예문 가운데에서 소문자로 쓰인 낱말 (첫 낱말이 이름인지 가르는 데 쓴다) */
  lower: Set<string>
  /**
   * 연어에 나온 「낱말|전치사」 · 「전치사|낱말」 짝 (12/12, 틀린 곳 고치기):
   * 이 짝에 든 전치사만 바꿔서 틀린 문장을 만든다 (in/at 처럼 둘 다 되는 자리를 틀렸다고 하지 않게)
   */
  prepPairs: Set<string>
  /** 예문과 연어에 실제로 쓰인 「in, on, at|이름말 덩어리」 (prepHead, 12/27): at 자리에 in 도 되는지 보는 근거. 처음 읽을 때 만든다 */
  prepHeads: Set<string>
  /**
   * 예문에서 관사 · 한정사 없이 쓰인 적이 있는 낱말 (12/12, 틀린 곳 고치기): coffee, experience, correlation 처럼
   * 셀 수 없는 것으로도 쓰는 명사는 a/an 을 빼도 말이 된다 → 이 낱말 앞의 관사는 빼는 문항으로 안 만든다. 처음 읽을 때 만든다
   */
  readonly bare: Set<string>
  /**
   * 같은 자리에서 정답으로 받아 줄 다른 철자 (12/20 K1): 확인한 영·미 철자의 같은 꼴(colours ↔ colors) · 같은 칸의 a/b 불규칙형(burned ↔ burnt).
   * misspell.ts 의 spellingVariants 는 틀린 보기 거르기용 넉넉한 규칙이라 for ↔ four, sense ↔ sence 까지 잡는다 — 채점에는 이 표만 쓴다
   */
  alt: Map<string, Set<string>>
}

/** in, on, at 뒤의 여섯 낱말만 본다 (문장을 통째로 자르면 폰에서 판 시작이 눈에 띄게 늦는다) */
function prepHeadsOf(words: readonly Word[]): Set<string> {
  const out = new Set<string>()
  const add = (en: string) => {
    const s = en.includes('[') ? en.replace(/[[\]]/g, '') : en
    for (const m of s.matchAll(/(?:^|\s)([IiOoAa][nt])(?=\s)/g)) {
      const k = m[1].toLowerCase()
      if (k !== 'in' && k !== 'on' && k !== 'at') continue
      const at = m.index + m[0].length
      const raw = s.slice(at, at + 80).trim().split(/\s+/, 7)
      const ks = [k, ...raw.map(keyOf)]
      const h = prepHead(ks, (j) => /[^\p{L}\p{N}]$/u.test(raw[j - 1]), 0)
      if (h) out.add(`${k}|${h}`)
    }
  }
  for (const w of words) {
    for (const e of w.examples) add(e.en)
    for (const c of w.collocations ?? []) add(c.en)
  }
  return out
}

export function buildLexicon(words: Word[]): Lexicon {
  const kinds = new Map<string, [string, FormKind | undefined, boolean?][]>()
  const syn = new Map<string, string[]>()
  const pos = new Map<string, string[]>()
  for (const w of words) {
    kinds.set(w.id, formKinds(w))
    if (w.syn?.length) syn.set(w.id, w.syn.map((s) => s.toLowerCase()))
    pos.set(w.id, [...new Set([w.pos, ...(w.posList ?? [])])])
  }
  const lower = new Set<string>()
  for (const w of words)
    for (const e of [...w.examples, ...(w.collocations ?? [])])
      for (const p of e.en.replace(/[[\]]/g, '').split(/\s+/).slice(1)) if (/^[a-z]/.test(p)) lower.add(keyOf(p))
  const prepPairs = new Set<string>()
  for (const w of words)
    for (const c of w.collocations ?? []) {
      const ks = c.en.replace(/[[\]]/g, '').split(/\s+/).map(keyOf).filter(Boolean)
      for (let i = 0; i + 1 < ks.length; i++) {
        const [x, y] = [ks[i], ks[i + 1]]
        if (PREPS.has(y) && !closedCls(x)) prepPairs.add(`${x}|${y}`)
        if (PREPS.has(x) && !closedCls(y)) prepPairs.add(`${x}|${y}`)
      }
    }
  const forms = buildFormIndex(words)
  const alt = variantPairs(words)
  for (const p of SPELL_PAIRS.trim().split(/[|\n]/)) {
    const [a, b] = p.split(' ')
    alt.set(a, new Set([...(alt.get(a) ?? []), b]))
    alt.set(b, new Set([...(alt.get(b) ?? []), a]))
  }
  const lex = { forms, kinds, syn, pos, lower, prepPairs, alt } as Lexicon
  // bare 는 틀린 곳 고치기에서만 쓰고 전체 예문을 한 번 훑어야 해서, 처음 쓸 때 만든다 (만들기 판 시작을 늦추지 않게)
  let heads: Set<string> | null = null
  Object.defineProperty(lex, 'prepHeads', { get: () => (heads ??= prepHeadsOf(words)), enumerable: true })
  let bare: Set<string> | null = null
  Object.defineProperty(lex, 'bare', { get: () => (bare ??= bareWords(words, forms)), enumerable: true })
  return lex
}

/**
 * 관사 없이 쓰이는 낱말: 예문에서 그 낱말이 나온 횟수와, 앞 세 낱말 안에 관사 · 한정사 · 숫자 · 소유격이 없이 나온 횟수를 센다.
 * 뒤에 명사가 붙은 자리(dog food, car park)는 꾸미는 말이라 세지 않는다.
 * 「없이 쓰임」 = 두 번 넘게 그리고 열에 하나 반 넘게 (by car 같은 굳은 말 한두 번으로는 안 넣는다). 세 번 밑으로 나온 낱말은 한 번만 그래도 넣는다 (모르면 조심하는 쪽).
 */
function bareWords(words: Word[], forms: Lexicon['forms']): Set<string> {
  const nounKey = (k: string | undefined) => !!k && !!forms.get(k)?.some((e) => e.pos.includes('n'))
  const isDet = (k: string | undefined) => !!k && (ARTICLES.has(k) || DETERMINERS.has(k) || /^\d/.test(k) || k.endsWith("'s") || k.endsWith("s'"))
  const seen = new Map<string, [number, number]>()
  for (const w of words)
    for (const e of w.examples) {
      const ks = e.en.replace(/[[\]]/g, '').split(/\s+/).map(keyOf)
      ks.forEach((k, i) => {
        if (!k || nounKey(ks[i + 1])) return
        const c = seen.get(k) ?? [0, 0]
        c[0]++
        if (!isDet(ks[i - 1]) && !isDet(ks[i - 2]) && !isDet(ks[i - 3])) c[1]++
        seen.set(k, c)
      })
    }
  const bare = new Set<string>()
  for (const [k, [n, b]] of seen) if (b >= 1 && (n <= 3 || (b >= 2 && b / n >= 0.15))) bare.add(k)
  return bare
}

/** 그 단어의 이 종류 꼴 (없으면 undefined). kind 가 undefined 면 표제어 */
export function formOf(lex: Lexicon, id: string, kind: FormKind | undefined): string | undefined {
  const xs = lex.kinds.get(id)
  if (!xs) return undefined
  return xs.find(([, k]) => k === kind)?.[0]
}

/* ---------------- 토큰 자르기 ---------------- */

/** 견줄 키: 소문자, ’→', 앞뒤 문장부호 뗌 (낱말 안의 '·- 는 둔다) */
export function keyOf(raw: string): string {
  let s = raw.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"')
  s = s.replace(/^[^a-z0-9'é]+/, '').replace(/[^a-z0-9'é%]+$/, '')
  // 앞에 붙은 따옴표 (작은따옴표로 연 인용)
  if (s.startsWith("'")) s = s.replace(/^'+/, '').replace(/'+$/, '')
  return s
}

/** 앞뒤 문장부호를 뗀 낱말 (students' 의 끝 ' 는 소유격이라 둔다) */
export function trimWord(raw: string): string {
  let t = raw.replace(/[’‘]/g, "'").replace(/^[^A-Za-z0-9'é]+/, '').replace(/[^A-Za-z0-9'é%]+$/, '')
  t = t.replace(/^'+/, '')
  if (!/s'$/i.test(t)) t = t.replace(/'+$/, '')
  return t
}

const PP_BEFORE = new Set([...HAVE, ...BE])
const SKIP_ADV = new Set(['not', "n't", 'already', 'just', 'never', 'also', 'recently', 'finally', 'always', 'ever', 'still', 'been', 'being', 'really', 'only', 'even', 'often'])

/** have/be 꼴이 바로 앞(부사 건너뜀)에 있나 — made 가 과거인지 과거분사인지 가른다 */
function afterHaveBe(ks: string[], i: number): boolean {
  for (let j = i - 1; j >= 0 && j >= i - 3; j--) {
    if (PP_BEFORE.has(ks[j])) return true
    if (!SKIP_ADV.has(ks[j])) return false
  }
  return false
}

/** 예문에 나오지만 단어장에는 없는 동사의 원래 꼴과 -s */
const LOOSE_VERB = /^(glow|flicker|hum|beep|excite|nap|energize|bark|sparkle)(s?)$/

function lookup(lex: Lexicon, k: string): FormEntry[] | undefined {
  return lex.forms.get(k) ?? (k.endsWith("'s") ? lex.forms.get(k.slice(0, -2)) : undefined) ?? (k.endsWith("s'") ? lex.forms.get(k.slice(0, -1)) : undefined)
}

/** 하나인 주어로 쓰는 대명사: 바로 뒤의 -s 는 동사다 (she works, someone calls) */
const ONE_SUBJ = new Set(['he', 'she', 'it', 'who', 'which', 'that', 'what', 'this', 'someone', 'somebody', 'something', 'everyone', 'everybody', 'everything', 'nobody', 'nothing', 'anyone', 'anything'])
const OBJ_NEXT = new Set(['me', 'him', 'us', 'them', 'you', 'it', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'these', 'those'])
/** 이름말 바로 뒤의 -s 가 거의 늘 동사인 낱말 (my uncle works, the bus smells). test scores, phone calls 는 넣지 않는다 */
const VERB_AFTER_NOUN = new Set(['work', 'end', 'show', 'smell', 'taste', 'sound', 'look', 'matter', 'turn', 'help', 'focus', 'travel', 'mean', 'need', 'want', 'seem', 'love', 'offer', 'live'])
/** 뒤에 to + 원형을 받는 동사 (the city plans to build). sea levels to rise 는 이름말 */
const TO_AFTER = new Set(['plan', 'aim', 'need', 'want', 'try', 'hope', 'love', 'like', 'hate', 'work', 'help', 'claim', 'promise', 'offer', 'start', 'seek', 'wish', 'long', 'fight', 'struggle', 'move', 'use', 'attempt'])
/**
 * 이름말이기도 하고 동사이기도 한 낱말의 -s 꼴(helps, works, plays)이 여기서는 동사인가 (12/27).
 * 꼴 표는 이런 낱말의 -s 를 모두 복수로 적어 두어서, The manager help us 라고 써도 「하나로도 여럿으로도 돼요」라고 받아 주고
 * She work 는 「여럿이면 -s」 라고 알려 주었다. 앱 예문을 훑어 확인한 자리만 동사로 본다: 하나인 주어 대명사 뒤,
 * 뒤에 목적어나 꾸미는 말이 바로 옴(helps us, aims to cut, tastes bitter), 문장에 다른 동사가 없음
 */
export function verbSpot(toks: Tok[], i: number, lex: Lexicon): boolean {
  const is = (t: Tok | undefined, pos: string) => !!t?.w && !!lex.pos.get(t.w)?.includes(pos)
  const verbish = (t: Tok) => is(t, 'v')
  const t = toks[i]
  if (!verbish(t)) return false
  const p = toks[i - 1]
  const n = toks[i + 1]
  if (!p || p.cls === 'art' || p.cls === 'prep' || DETERMINERS.has(p.k) && !ONE_SUBJ.has(p.k)) return false
  // so that supplies could cross · promises you can't keep · street signs here are 는 이름말
  const helper = (x?: Tok) => x?.cls === 'aux' || x?.cls === 'modal' || !!x && /n't$/.test(x.k)
  if (helper(n) || ((n?.cls === 'pron' || is(n, 'adv')) && helper(toks[i + 2]))) return false
  // they works 처럼 잘못 붙인 -s 도 동사 자리다
  if (p.k === 'i' || p.k === 'we' || p.k === 'they') return true
  if (ONE_SUBJ.has(p.k)) return !(p.k === 'that' && toks[i - 2]?.k === 'so')
  // wooden blocks, two phone calls 는 이름말
  if (t.comma || (!p.cls && is(p, 'adj') && !is(p, 'n'))) return false
  if (toks.slice(Math.max(0, i - 3), i).some((x) => /^(\d+|two|three|four|five|six|several|many|few|both|these|those|all|some|most)$/.test(x.k))) return false
  if (n && (n.cls === 'art' || OBJ_NEXT.has(n.k))) return true
  // the city aims to cut · the soup tastes bitter · the charity helps people · the app works properly
  if (n && is(p, 'n') && p.form !== 'pl' && ((TO_AFTER.has(t.lem ?? '') && isInfinitiveTo(toks, i + 1, lex)) || /^(how|what|why|when|\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|better|well)$/.test(n.k) || (!n.cls && !DETERMINERS.has(n.k) && !verbish(n) && (is(n, 'n') || is(n, 'adj') || is(n, 'adv') || /ly$/.test(n.k))))) return true
  // when the boss calls · until the rain stops: 이어 주는 말 다음 절의 첫 동사 자리
  if (is(p, 'n') && p.form !== 'pl' && !(n && !n.cls && verbish(n))) {
    const c = [i - 2, i - 3].find((j) => j >= 0 && /^(when|until|if|because|where|while|how|so|once)$/.test(toks[j].k))
    if (c !== undefined && (c === i - 2 || DETERMINERS.has(toks[i - 2].k))) return true
  }
  if (is(p, 'n') && p.form !== 'pl' && VERB_AFTER_NOUN.has(t.lem ?? '')) return true
  if (p.cls === 'conj') return false
  // 다른 동사가 없는 문장: 관사, 전치사, 소유격 뒤가 아닌 동사 후보가 이것뿐
  return !toks.some((x, j) => {
    if (j === i) return false
    if (helper(x) || x.form === 'past' || x.form === '3sg' || (!x.w && /ed$/.test(x.k)) || x.k === 'used') return true
    const b = toks[j - 1]
    return !x.cls && verbish(x) && x.form !== 'ing' && x.form !== 'pp' && !(b && (b.cls === 'art' || b.cls === 'prep' || DETERMINERS.has(b.k)))
  })
}

/**
 * 예문 → 토큰. [대괄호] 안 낱말은 target. sourceId 를 주면 목표 토큰은 그 단어로 본다.
 * 띄어쓰기로 자르고 문장부호만 있는 조각은 버린다. don't, company's, well-known, 5 는 한 조각.
 */
export function tokenize(en: string, lex: Lexicon, sourceId?: string): Tok[] {
  const raw: { s: string; target: boolean }[] = []
  let inside = false
  for (const piece of en.replace(/—/g, ' ').split(/\s+/)) {
    if (!piece) continue
    let s = piece
    const open = s.includes('[')
    if (open) inside = true
    const target = inside
    if (s.includes(']')) inside = false
    s = s.replace(/[[\]]/g, '')
    raw.push({ s, target })
  }
  const toks: Tok[] = []
  for (const { s, target } of raw) {
    const k = keyOf(s)
    if (!k) continue
    // 보여 줄 글자: 앞뒤 문장부호를 뗀 원래 글자
    // 직접 쓰기는 소문자로 고른 글을 자르므로 I 만은 되살린다 (「my → i」로 보였다)
    const tok: Tok = { t: k === 'i' ? 'I' : trimWord(s) || k, k }
    if (/,["'’”)]*$/.test(s)) tok.comma = true
    if (/[a-z][.?!]["'’”)]*$/.test(s)) tok.end = true
    if (target) tok.target = true
    toks.push(tok)
  }
  const ks = toks.map((x) => x.k)
  toks.forEach((tok, i) => {
    const cls = closedCls(tok.k)
    if (cls) tok.cls = cls
    if (tok.k in AUX_LEM) tok.lem = AUX_LEM[tok.k]
    // 닫힌 낱말은 단어장에 찾지 않는다 (that, like 가 내용어로, is 가 다른 단어 꼴로 잡히지 않게). be, have, do 는 위에서 표제어를 단다
    if (cls && !tok.target) return
    const es = lookup(lex, tok.k)
    if (!es?.length) {
      // 단어장에 없는 동사 (barks ↔ bark)
      const m = tok.k.match(LOOSE_VERB)
      if (m) tok.lem = m[1]
      if (m?.[2]) tok.form = '3sg'
      return
    }
    const e = (tok.target && sourceId && es.find((x) => x.id === sourceId)) || es[0]
    tok.w = e.id
    tok.lem ??= e.lemma
    let kind = e.kind
    if (e.ppToo && kind === 'past' && afterHaveBe(ks, i)) kind = 'pp'
    if (kind) tok.form = kind
  })
  toks.forEach((tok, i) => {
    if (tok.form !== 'pl' && tok.form !== '3sg') return
    // lives(life 의 복수 / live), leaves(leaf 의 복수 / leave): 두 단어에 걸친 -s 는 자리를 보고 고른다. 목표 단어는 이미 정해졌다
    const es = tok.target && sourceId && tok.w === sourceId ? [] : lookup(lex, tok.k) ?? []
    const v = es.find((e) => e.kind === '3sg')
    const n = es.find((e) => e.kind === 'pl' && e.id !== v?.id)
    if (v && n) {
      const spot = verbSpot(toks.map((t, j): Tok => (j === i ? { ...t, w: v.id, lem: v.lemma, form: 'pl' } : t)), i, lex)
      const p = toks[i - 1]
      // 이름말로 바꾸는 것은 앞말이 분명할 때만 (the leaves, daily lives). 모르면 처음 읽은 대로 둔다
      const noun = !!p && (p.cls === 'art' || p.cls === 'prep' || (DETERMINERS.has(p.k) && !ONE_SUBJ.has(p.k)) || (!p.cls && !!p.w && !!lex.pos.get(p.w)?.includes('adj') && !lex.pos.get(p.w)?.includes('n')))
      if (spot) Object.assign(tok, { w: v.id, lem: v.lemma, form: '3sg' })
      else if (noun) Object.assign(tok, { w: n.id, lem: n.lemma, form: 'pl' })
    } else if (tok.form === 'pl' && verbSpot(toks, i, lex)) tok.form = '3sg'
  })
  // 첫 낱말 대문자: I 가 아니고, 소문자로 내린 꼴이 닫힌 낱말이나 꼴 표에 있으면 내린다 (없으면 이름으로 보고 둔다)
  const first = toks[0]
  //   (12/11 더함: 다른 예문 가운데에서 소문자로 쓰인 낱말, 닫힌 낱말로 시작하는 줄임말 It's, Don't 도 내린다)
  const root = first?.k.replace(/'(s|re|ve|d|ll|m)$|n't$/, '')
  if (first && first.t !== 'I' && !/^I'/.test(first.t) && /^[A-Z]/.test(first.t) && (first.cls || lex.forms.has(first.k) || lex.lower.has(first.k) || (first.k.endsWith('s') && (lex.lower.has(first.k.slice(0, -1)) || lex.forms.has(first.k.slice(0, -1)))) || TIME_STARTERS.has(first.k) || (root !== first.k && (closedCls(root!) || ['let', 'don', 'what', 'here', 'who', 'where', 'how'].includes(root!)))))
    first.t = first.t[0].toLowerCase() + first.t.slice(1)
  return toks
}

/** 토큰을 다시 붙인 문장 (문장부호 없음). 첫 글자는 대문자로 */
export function joinToks(toks: Pick<Tok, 't'>[], capitalize = true): string {
  const s = toks.map((x) => x.t).join(' ')
  return capitalize && s ? s[0].toUpperCase() + s.slice(1) : s
}

/** 끝 문장부호 (정답을 보여 줄 때만 붙인다) */
export function endPunct(en: string): string {
  const m = en.trim().match(/([.!?])["'”’]?$/)
  return m ? m[1] : '.'
}

/**
 * 원문에서 토큰 사이에 있던 글자들: [맨 앞, 1과 2 사이, …, 맨 끝] (12/27).
 * 토큰만 이으면 쉼표와 가운데 물음표가 빠져 Do you believe him His story … 처럼 보였다.
 * 토큰이 원문에 차례대로 없으면(풀어 쓴 줄임말 등) null
 */
export function gapsOf(en: string, toks: readonly Pick<Tok, 't'>[]): string[] | null {
  const src = en.replace(/[[\]]/g, '').trim()
  const low = src.toLowerCase().replace(/’/g, "'")
  const out: string[] = []
  let pos = 0
  for (const t of toks) {
    const at = low.indexOf(t.t.toLowerCase().replace(/’/g, "'"), pos)
    if (at < 0 || /[\p{L}\d]/u.test(src.slice(pos, at))) return null
    out.push(src.slice(pos, at))
    pos = at + t.t.length
  }
  const tail = src.slice(pos)
  return /[\p{L}\d]/u.test(tail) ? null : [...out, tail]
}
/** 낱말 하나를 바꾸거나(sub) 끼우거나(ins) 뺀(del) 문장의 사이 글자 */
export function gapsAfter(gaps: readonly string[], kind: 'sub' | 'ins' | 'del', at: number): string[] {
  const g = gaps.slice()
  if (kind === 'ins') g.splice(at + 1, 0, ' ')
  // 뺀 낱말 앞뒤 가운데 문장부호가 있는 쪽을 남긴다
  if (kind === 'del') g.splice(at, 2, /\S/.test(g[at + 1]) ? g[at + 1] : g[at])
  return g
}

/* ---------------- 문법 지점 찾기 (문서 3.4) ---------------- */

/** to 다음이 동사 원형인가 (to 부정사): 단어장에서 동사로 찾히고 다른 꼴이 아님 */
export function isInfinitiveTo(toks: Tok[], i: number, lex: Lexicon): boolean {
  if (toks[i]?.k !== 'to') return false
  const n = toks[i + 1]
  if (!n || n.form || n.cls === 'art' || n.cls === 'pron') return false
  if (n.k === 'be' || n.k === 'have' || n.k === 'do') return true
  const pos = n.w ? lex.pos.get(n.w) : undefined
  return !!pos?.includes('v')
}

/** 관사, 한정사 없는 복수 명사 자리 (∅ 자리): 앞 두 토큰 안에 한정사가 없음 */
export function zeroArticleAt(toks: Tok[], i: number): boolean {
  const t = toks[i]
  if (t.form !== 'pl') return false
  for (let j = i - 1; j >= Math.max(0, i - 2); j--) {
    const p = toks[j]
    if (DETERMINERS.has(p.k) || /^\d/.test(p.k) || p.k.endsWith("'s")) return false
    if (p.cls && p.cls !== 'art') break
  }
  return true
}

/**
 * 관사 없는 복수 앞에 the 를 붙여도 맞는 자리인가 (12/27): 지난 일을 말하는 문장의 (The) scientists found a new cave.
 * 두루 말하는 문장(Vaccines help …)과 a bunch of keys 는 the 가 필요 없는 자리 그대로다. i = 복수 이름말(또는 그 앞 꾸미는 말)의 자리
 */
export function theFineAt(toks: Tok[], i: number, lex: Lexicon): boolean {
  if (toks[i - 1]?.k === 'of') return false
  // are based · a used car 의 과거분사는 지난 일이 아니다
  const part = (j: number) => /^(is|are|am|be|been|being|get|gets|has|have|a|an|the|not)$/.test(toks[j - 1]?.k ?? '') || toks[j - 1]?.cls === 'prep'
  // found 는 「설립하다」로 읽혀 꼴이 안 붙는다 → 다른 단어(find)의 과거형이기도 한지 본다
  const past = (t: Tok) => t.form === 'past' || (!t.cls && !t.form && !!lex.forms.get(t.k)?.some((e) => e.kind === 'past' && e.lemma !== t.k))
  return toks.some((t, j) => (past(t) && !part(j)) || t.k === 'was' || t.k === 'were' || t.k === 'did' || t.k === 'had')
}

/** the 만 되는 자리인가 (토큰 i 가 the 이거나 the 가 올 자리일 때 그 뒤 말을 본다) */
export function theOnlyAt(toks: Tok[], i: number): boolean {
  const n = toks[i + 1]
  if (!n) return false
  if (THE_ONLY.has(n.k)) {
    // next week 의 next 는 시간 말이라 빼고 (관사가 없는 자리), 여기선 the next ~ 를 the 만 되는 것으로 본다
    return true
  }
  if (THE_ONLY_OF.has(n.k) && toks[i + 2]?.k === 'of') return true
  if (n.k === 'most' || (n.form === 'comp' && n.k.endsWith('est'))) return true
  return false
}

/** 문장에 든 문법 지점 (has). colloc = 연어 문항 */
export function findGPs(toks: Tok[], lex: Lexicon, colloc = false): GP[] {
  const has = new Set<GP>(['order'])
  toks.forEach((t, i) => {
    if (t.cls === 'art' || zeroArticleAt(toks, i)) has.add('art')
    if (t.form === 'pl') has.add('num')
    if (t.cls === 'prep' && !isInfinitiveTo(toks, i, lex)) has.add('prep')
    if (isInfinitiveTo(toks, i, lex)) has.add('form')
    if (t.form === 'ing' && i > 0 && toks[i - 1].cls === 'prep' && !isInfinitiveTo(toks, i - 1, lex)) has.add('form')
    if (t.form === 'past' || t.form === 'pp' || t.form === 'ing') has.add('tense')
    if (t.form === '3sg' || ['is', 'are', 'was', 'were', 'has', 'have', 'does', 'do'].includes(t.k)) has.add('agr')
  })
  if (toks[0] && (toks[0].k === 'it' || toks[0].k === 'there')) has.add('subj')
  if (colloc && toks[0] && LIGHT_VERBS.has(toks[0].lem ?? toks[0].k)) has.add('verb')
  return GPS.filter((g) => has.has(g))
}

/** a 인가 an 인가: 다음 말의 첫 소리로 (글자가 아니라 소리: an hour, a university) */
export function aOrAn(next: string | undefined): 'a' | 'an' {
  const s = (next ?? '').toLowerCase()
  if (/^(hour|honest|honou?r|heir)/.test(s)) return 'an'
  // un- 이 붙은 말(unimportant, uninteresting)은 an, 「유」로 읽는 unanimous 는 a (12/28 Duet K12)
  if (/^(uni(?!m|n)|unanim|use|usu|uti|eu|one|once|ewe|ura|uro)/.test(s)) return 'a'
  if (/^[aeiou]/.test(s)) return 'an'
  if (/^[0-9]/.test(s)) return /^(8|1[18](?!\d)|1[18],?\d{3}(?!\d))/.test(s) ? 'an' : 'a'
  return 'a'
}
