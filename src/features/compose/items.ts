import type { FormKind } from '@/lib/wordForms'
import {
  agrEither, aOrAn, DIRECT_VERBS, findGPs, formOf, IN_ON_AT_BOTH, isInfinitiveTo, LIGHT_TRAPS, LIGHT_VERBS, PREP_GROUPS, PREPS, prepHead, THE_ONLY, theFineAt, theOnlyAt, verbEither, TIME_NOUN, TIME_STARTERS,
  tokenize, zeroArticleAt, type GP, type Lexicon, type Tok,
} from './tokens'
import * as T from './tuning'
import { senseVerb } from './wordDiff'

/*
 * 문항 만들기 (12/11, 문서 3.2·3.5·3.6): 조각 · 함정 · 빈칸 여럿.
 * 어느 지점에 함정·칸을 넣을지는 약점 표집 값(need)을 받아 고른다. 난수는 rng 로 넘겨 시험이 고정할 수 있게.
 */

export type Lv = 0 | 1 | 2 | 3 | 4 | 5
/** 연습 꼴 (12/12): 듣고 쓰기 · 틀린 곳 고치기 · 빠르게 다시. 없으면 보통 문장 만들기 */
export type Mode = 'dict' | 'fix' | 'fast'
export type Rng = () => number
export type Need = Partial<Record<GP, number>>

/** 함정 조각: gp = 지점, vs = 겨루는 정답 토큰 자리, soft = 무른 함정(a↔the), extra = 정답에 없는 말을 끼우는 함정 */
export interface Trap {
  gp: GP
  tok: Tok
  vs: number
  soft?: true
  extra?: true
}

export interface Chip {
  id: number
  tok: Tok
  trap?: Trap
}

/** L4 칸: type = 직접 쓰기(목표 단어), pick = 고르기. len 0 = 정답 토큰 사이에 끼운 ∅ 자리 */
export interface Slot {
  id: number
  kind: 'type' | 'pick'
  /** 정답 토큰 자리 (len 0 이면 이 토큰 앞) */
  at: number
  len: number
  gp: GP
  /** 정답: 키 (∅ 면 '∅') · 쓰는 칸은 정답 글자 */
  answer: string
  options?: string[]
}

export interface Src {
  key: string
  wordId: string
  /** 예문 원문 ([대괄호] 포함) */
  en: string
  ko: string
  colloc?: true
}

export interface Item {
  key: string
  wordId: string
  lv: Lv
  ko: string
  /** 정답 문장 (대괄호 뗀 원문, 문장부호 포함) */
  en: string
  colloc?: true
  ans: Tok[]
  /** L1: 놓여 있는 앞쪽 토큰 수 */
  given: number
  /** 놓을 조각 (섞인 순서) */
  chips: Chip[]
  traps: Trap[]
  slots: Slot[]
  /** 문장에 든 지점 · 이번에 물은 지점 (약점 모델은 stake 만 센다) */
  has: GP[]
  stake: GP[]
  /** 받아 주는 다른 어순 (정답 토큰 자리 줄) */
  alts: number[][]
  /** L5: 대괄호를 둔 원문 (직접 쓰기 채점이 줄임말을 풀어 다시 자를 때 목표 단어 자리를 안다) */
  raw?: string
  /** 틀린 곳 고치기 문항 (12/12, practice.ts) */
  fix?: FixSpec
}

/** 틀린 곳 고치기: 정답 문장에서 한 군데만 틀리게 바꾼 문장과 고치는 법 */
export interface FixSpec {
  /** 보여 주는 틀린 문장 */
  shown: Tok[]
  /** 눌러야 맞는 자리 (shown 기준, 둘일 수 있다: 빠진 관사 뒤의 꾸미는 말과 명사) */
  hit: number[]
  /** 틀린 낱말 자리 (shown 기준) — 낱말이 빠진 문항이면 없음 */
  bad?: number
  /** 낱말이 빠진 자리 (shown 의 이 토큰 앞) */
  gap?: number
  /** 틀린 갈래 (labels.ts 의 키) */
  gp: GP
  sub: string
  /** 정답 문장에서 그 자리 (끼운 말이면 그 말이 들어간 자리) */
  at: number
  /** 틀리게 보여 준 말 · 바른 말 (없음은 ∅) */
  wrong: string
  right: string
  /** 고치는 법: 보기에서 고르기 · 바른 꼴 쓰기 */
  how: 'pick' | 'type'
  options?: string[]
}

export const ZERO = '∅'

/** 섞기 (rng 를 받는 판 — 시험에서 고정) */
export function shuffle<T>(arr: T[], rng: Rng = Math.random): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
const isVerbLike = (lex: Lexicon, t: Tok) => !!t.w && !!lex.pos.get(t.w)?.includes('v')
const isNounLike = (lex: Lexicon, t: Tok) => !!t.w && !!lex.pos.get(t.w)?.includes('n')
const artTok = (k: string): Tok => ({ t: k, k, cls: 'art' })
const prepTok = (k: string): Tok => ({ t: k, k, cls: PREPS.has(k) ? 'prep' : 'conj' })

/** 다른 꼴 토큰 (같은 단어) */
function formTok(lex: Lexicon, src: Tok, kind: FormKind | undefined): Tok | undefined {
  if (!src.w) return undefined
  const f = formOf(lex, src.w, kind)
  if (!f || f === src.k) return undefined
  const t: Tok = { t: f, k: f, w: src.w, lem: src.lem }
  if (kind) t.form = kind
  return t
}

const AUX_SWAP: Record<string, [string, GP]> = {
  is: ['are', 'agr'], are: ['is', 'agr'], was: ['were', 'agr'], were: ['was', 'agr'], has: ['have', 'agr'], have: ['has', 'agr'],
  does: ['do', 'agr'], do: ['does', 'agr'], did: ['does', 'tense'],
}

/* in, on, at 을 바꿔도 말이 되는 이름말 (12/27, 고치기 문항 1,300여 개를 읽고 고름). 앞말이 정해 주는 것 같아도(work in, stay in) 곳을 나타낼 뿐이라 둘 다 된다 */
const IN_AT = new Set((
  'house houses apartment hotel hotels airport supermarket library university universities college club factory bakery warehouse lab laboratory farm shop shops store stores ' +
  'office restaurant museum station party meeting company park cafe café cinema theatre theater bank church camp port hall lobby cabin garage gym bar zoo stadium court clinic ' +
  'event conference concert auction home referendum'
).split(' '))
const IN_ON = new Set((
  'lake ocean sea river pond water snow grass mirror subway bus train plane boat ship window porch map bed farm sand hill hills mountain mountains way lines'
).split(' '))
const ON_AT = new Set('desk laptop computer edge top bottom side sides window table counter gate border coast beach farm door doors'.split(' '))
/** 앞말이 두 전치사를 다 받는 짝 (work in films / on films, a wound on his arm / in his arm, comment on / in the class) */
const PREV_BOTH: Record<string, Set<string>> = {
  'in|on': new Set((
    'work key settle hand say expertise reflection comment cut wound burn label oil mud logo light pin raid restraint seminar turn cheat collaborate influence speculate strain limit'
  ).split(' ')),
  'at|in': new Set(['look', 'skilled']),
  'at|on': new Set(['bang', 'switch', 'turn', 'comment', 'cut']),
}
/** 뒤에 the 나 my 가 오면 「~에서 나온」도 되는 말 (a piece of / from the cake, thousands of / from the city) */
export const OF_FROM_THE = new Set(['piece', 'pieces', 'slice', 'bit', 'some', 'many', 'one', 'cup', 'glass', 'bottle', 'box', 'bag', 'hundreds', 'thousands', 'millions', 'dozens'])
/** by 와 with 가 다 되는 앞말 (covered by / with snow, delighted by / with) */
export const BY_WITH_BOTH = new Set(['cover', 'covered', 'delight', 'delighted', 'satisfied', 'amazed', 'surprise', 'surprised', 'confused', 'puzzled', 'impressed', 'trouble', 'troubled', 'multiply', 'surround', 'surrounded', 'filled', 'accompanied'])
/* 만들기 보기에서 둘 다 되는 앞말 (12/27, 함정 31,000여 개를 앞말별로 읽고 고름). 한국어 뜻으로도 갈리지 않는 것만 넣었다 */
const TO_FOR_BOTH = new Set((
  'important essential vital crucial necessary harmful damaging beneficial useful accessible fair ticket train bus boat ferry flight key solution answer approach support aid adjustment suggestion letter gift present prize funding sympathy'
).split(' '))
const FROM_OF_BOTH = new Set((
  'noise smell sound signal extract sample literature quotation quote music art result approval crop story line poem song objection rejection resistance endorsement sponsorship scene passage photo picture painting trait review complaint member researcher participant student product'
).split(' '))
const OF_ABOUT_BOTH = new Set('story tale legend dream idea memory think thinking talk speak hear learn know news warn warning complain complaint knowledge memoir truth rumour rumor report'.split(' '))
/** 옷이나 물건을 두고 「파티에」: wore a hat to / for the party */
const EVENTS = new Set(['party', 'wedding', 'interview', 'dinner', 'lunch', 'picnic', 'concert', 'festival', 'ceremony', 'funeral', 'graduation'])
/** 「공사로 닫다」: closed for / during repairs */
const WORKS = new Set(['repair', 'repairs', 'maintenance', 'renovation', 'renovations', 'construction', 'holiday', 'holidays', 'cleaning'])

function placeEither(ans: Tok[], i: number, a: string, b: string): boolean {
  const pair = [a, b].sort().join('|')
  const prev = ans[i - 1]?.lem ?? ans[i - 1]?.k ?? ''
  if (PREV_BOTH[pair]?.has(prev) || PREV_BOTH[pair]?.has(ans[i - 1]?.k ?? '')) return true
  const next = ans[i + 1]
  // Come in. / Come on. · on behalf of 는 미국에서 in behalf of 도 쓴다
  if (pair === 'in|on' && (!next || next.cls === 'conj' || next.k === 'behalf')) return true
  // arrive 는 곳에 따라 하나로 정해 배운다 (arrive at the airport). at home 의 home 은 관사가 없을 때 at 만 된다
  if (prev === 'arrive' || next?.k === 'home') return false
  const set = pair === 'at|in' ? IN_AT : pair === 'in|on' ? IN_ON : ON_AT
  for (let j = i + 1; j < Math.min(ans.length, i + 6); j++) {
    if (ans[j].cls === 'prep' || ans[j].cls === 'conj') break
    if (set.has(ans[j].k)) return true
    if (ans[j].comma) break
  }
  return false
}

/** 앞말이 두 전치사를 다 받나 (to/for, of/from, of/about, by/with). bound = 앞말에 묶여 하나만 되는 자리 */
function headEither(ans: Tok[], i: number, a: string, b: string, bound: boolean): boolean {
  const both = (...xs: string[]) => xs.includes(a) && xs.includes(b)
  const pt = ans[i - 1]
  const nt = ans[i + 1]
  const hit = (s: Set<string>) => !!pt && (s.has(pt.lem ?? pt.k) || s.has(pt.k))
  if (both('to', 'for')) return hit(TO_FOR_BOTH) || (!bound && ans.slice(i + 1, i + 4).some((x) => EVENTS.has(x.k)))
  if (both('of', 'from')) return hit(FROM_OF_BOTH) || (hit(OF_FROM_THE) && !!nt && (nt.k === 'the' || nt.cls === 'pron'))
  if (both('of', 'about')) return hit(OF_ABOUT_BOTH)
  if (both('by', 'with')) return hit(BY_WITH_BOTH) || ['card', 'cash', 'force'].includes(nt?.k ?? '')
  return false
}

/** 전치사만 다르고 뜻이 같은 곳: at / in the hospital, on / in the team, at / on the weekend */
const SAME_AT_IN = new Set((
  'shelter clinic lab laboratory meeting conference hospital school library university college office restaurant hotel airport station supermarket museum café cafe park shop store factory bakery cinema theatre theater bank gym zoo stadium market'
).split(' '))
/**
 * 직접 쓴 문장에서 전치사를 b 로 썼을 때 뜻이 그대로인가 (12/27). 한국어 뜻 「병원에서」만 보고 in 과 at 을 가를 수는 없다.
 * prepEither 는 문항을 고를 때 넉넉히 거르는 규칙이라(in time 과 on time 도 거른다) 채점에는 좁은 이 규칙을 쓴다.
 */
/** 앞말이 전치사 둘을 다 받는 짝 (12/27, 코덱스가 쓴 맞는 문장을 틀렸다고 하던 것): compare A with / to B, put it in / into the box */
const HEAD_PREPS: Record<string, string> = {
  'to|with': 'comparison speak talk', 'around|on': 'centre center', 'for|of': 'expectation', 'in|with': 'assistance difficulty experience', 'of|to': 'entrance',
  'at|with': 'angry annoyed mad', 'by|with': 'disappointed bored pleased', 'at|by': 'surprised amazed shocked', 'about|with': 'pleased happy', 'for|to': 'late remedy deadly fatal dangerous harmful important useful helpful suitable available essential crucial vital',
  'about|on': 'agreement view opinion report book article lecture talk debate discussion discourse research advice information seminar lesson class course workshop presentation', 'of|on': 'view opinion', 'about|of': 'view', 'about|over': 'argue fight worry quarrel',
  'on|upon': 'depend rely base dependent reliant call act reflect insist agree impose',
}
/** 목적어를 사이에 두는 동사 (put it into the box, compared the old map to the new one) */
const VERB_PREPS: Record<string, string> = { 'into|to': 'drag copy transfer', 'to|with': 'compare connect link', 'in|into': 'put pour place drop pack load', 'by|on': 'judge rank rate' }
/** 문항을 고를 때는 넉넉히 거르지만, 채점에서 둘 다 된다고 하기에는 뜻이 달라지는 앞말 (many of our habits, stole paintings from the museum) */
const OF_FROM_NOT = new Set('many some one story painting picture photo review member student product crop researcher participant complaint rejection sound million thousand hundred'.split(' '))
const LEAVE = /^(holidays?|vacations?|trip|visit|break)$/
/** 바라보거나 겨누는 at: look at the school 과 look in the school 은 뜻이 다르다 */
const AT_OBJECT = new Set(['look', 'stare', 'glance', 'gaze', 'point', 'shout', 'yell', 'laugh', 'aim', 'smile', 'throw', 'wave', 'knock'])
const isIn = (words: string | undefined, t: Tok | undefined) => !!words && !!t && words.split(' ').some((w) => w === t.k || w === t.lem)
/** 동사와 목적어 뒤의 전치사인가. the drop in, took place in 의 이름말은 아니다 */
const verbHead = (ans: Tok[], i: number, words: string | undefined, lex: Lexicon) => {
  for (let j = i - 1; j >= Math.max(0, i - 7); j--) {
    if (isIn(words, ans[j])) {
      const p = ans[j - 1]
      return !p || !(p.cls === 'art' || p.lem === 'take' || /^(my|your|his|its|our|their)$/.test(p.k) || (!!p.w && !!lex.pos.get(p.w)?.includes('adj')))
    }
    if ((ans[j].cls === 'prep' && ans[j].k !== 'of') || ans[j].cls === 'aux' || (ans[j].cls === 'conj' && ans[j].k !== 'and')) return false
  }
  return false
}
export function prepSame(ans: Tok[], i: number, b: string, lex: Lexicon): boolean {
  const a = ans[i].k
  const pair = [a, b].sort().join('|')
  const prev = ans[i - 1] ? (ans[i - 1].lem ?? ans[i - 1].k) : ''
  const next = ans[i + 1]
  if (isIn(HEAD_PREPS[pair], ans[i - 1]) || verbHead(ans, i, VERB_PREPS[pair], lex)) return true
  // made of leather 는 made from leather 도 되지만, 모양이 바뀐 것(Cheese is made from milk)에는 of 를 쓰지 않는다
  if (a === 'of' && b === 'from' && ans[i - 1]?.k === 'made') return true
  if (pair === 'beneath|under' || pair === 'below|beneath' || pair === 'under|underneath' || pair === 'beneath|underneath') return true
  if (pair === 'during|in' && ans.slice(i + 1, i + 3).some((x) => x.k === 'absence')) return true
  // repaired it within / in two hours
  if (pair === 'in|within' && ans.slice(i + 2, i + 4).some((x) => TIME_NOUN.test(x.k)) && (/^\d/.test(next?.k ?? '') || next?.cls === 'art' || /^(one|two|three|four|five|six|seven|eight|nine|ten|few)$/.test(next?.k ?? ''))) return true
  if (pair === 'during|on') return !!next && (next.cls === 'art' || next.cls === 'pron') && ans.slice(i + 2, i + 5).some((x, j, xs) => LEAVE.test(x.k) && !isNounLike(lex, xs[j + 1] ?? x) === !!xs[j + 1])
  if (pair === 'at|in' && AT_OBJECT.has(prev)) return false
  const bound = lex.prepPairs.has(`${prev}|${a}`) && !lex.prepPairs.has(`${prev}|${b}`)
  if (pair === 'at|in' || pair === 'in|on' || pair === 'at|on') {
    if (prev === 'arrive' || !['the', 'a', 'an'].includes(ans[i + 1]?.k ?? '') && ans[i + 1]?.cls !== 'pron') return false
    const h = ans.slice(i + 2, i + 5).find((x) => !x.cls && (SAME_AT_IN.has(x.k) || x.k === 'weekend' || x.k === 'weekends' || x.k === 'team' || x.k === 'street'))
    if (pair === 'in|on' && (ans[i + 2]?.k === 'grass' || (ans[i + 2]?.k === 'field' && ans.some((x) => /^(play|football|soccer|baseball|game|match|player|team)$/.test(x.lem ?? x.k))))) return true
    if (!h || ans.slice(i + 2, ans.indexOf(h)).some((x) => x.cls || x.comma)) return false
    if (h.k === 'market' && a === 'in') return false
    if (h.k === 'team' || h.k === 'street') return pair === 'in|on'
    if (h.k.startsWith('weekend')) return pair === 'at|on'
    return pair === 'at|in'
  }
  if (pair === 'from|of' && ans[i - 1] && (OF_FROM_NOT.has(prev) || OF_FROM_NOT.has(ans[i - 1].k))) return false
  if (pair === 'for|to') {
    // won a prize for · presented the prize to 는 뜻이 갈린다
    if (/^(prize|award|medal)$/.test(prev)) return false
    // trained for months · a boat for the trip · go to the concert 는 하나만 된다. 옷차림을 말할 때(wore a suit to / for the interview)만 자리를 보고 받는다
    const np = ans.slice(i + 1, i + 5)
    if (!next || /^\d/.test(next.k) || np.some((x) => TIME_NOUN.test(x.k) || LEAVE.test(x.k)) || /^(past|ing|3sg)$/.test(ans[i - 1]?.form ?? '')) return false
    if (np.some((x) => EVENTS.has(x.k)) && !ans.slice(0, i).some((x) => /^(wear|dress|invite)$/.test(x.lem ?? '') || x.k === 'dressed')) return false
  }
  if (pair === 'by|with' && ((next && (TIME_NOUN.test(next.k) || next.form === 'ing')) || (ans[i - 1] && !ans[i - 1].form && isNounLike(lex, ans[i - 1]) && !lex.pos.get(ans[i - 1].w ?? '')?.includes('adj')))) return false
  return headEither(ans, i, a, b, bound)
}

/**
 * i 자리의 전치사를 b 로 바꿔도 맞는 문장일 수 있나 (12/27). 그러면 함정이나 보기로 내지 않는다.
 * My aunt works at the hospital 에 in 을 고르면 틀렸다고 했다. 한국어 뜻은 둘 다 「병원에서」라 가를 길이 없다.
 * 앞말에 묶인 전치사(focus on, rise in)는 하나만 맞으니 그대로 낸다.
 */
export function prepEither(ans: Tok[], i: number, b: string, lex: Lexicon): boolean {
  // 직접 쓰면 맞다고 하는 말(made of ↔ made from)은 보기로도 내지 않는다 (12/27)
  if (prepSame(ans, i, b, lex)) return true
  const a = ans[i].k
  const both = (...xs: string[]) => xs.includes(a) && xs.includes(b)
  const prev = ans[i - 1] ? (ans[i - 1].lem ?? ans[i - 1].k) : ''
  const prevB = lex.prepPairs.has(`${prev}|${b}`)
  const bound = lex.prepPairs.has(`${prev}|${a}`) && !prevB
  if (both('in', 'on', 'at')) {
    if (placeEither(ans, i, a, b)) return true
    if (bound) return false
    if (ans.slice(i + 1, i + 4).some((x) => IN_ON_AT_BOTH.has(x.k))) return true
    const h = prepHead(ans.map((x) => x.k), (j) => !!ans[j].comma, i)
    return !!h && lex.prepHeads.has(`${b}|${h}`)
  }
  if (both('in', 'into') || both('into', 'to') || both('over', 'above') || both('under', 'below') || both('between', 'among')) return true
  if (both('during', 'for')) {
    const h = prepHead(ans.map((x) => x.k), (j) => !!ans[j].comma, i)
    if (ans.slice(i + 1, i + 4).some((x) => WORKS.has(x.k))) return true
    return !!h && h.startsWith('1|') && TIME_NOUN.test(h.split(/[| ]/).pop()!)
  }
  if (headEither(ans, i, a, b, bound)) return true
  return prevB || (both('about', 'on') && !bound)
}

/** 한국어 뜻에 「들」이 붙은 이름말이 있나 (만들다, 힘들다의 들은 빼고) */
const KO_PLURAL = /(?<![만흔힘잠붙거])들(?=[이은을의에과도로께만,.\s]|한테|처럼|끼리|보다|$)/
export const koPlural = (ko: string) => /[가-힣]/.test(ko) && KO_PLURAL.test(ko.replace(/(^|\s)들/g, '$1'))
/** 수가 정해지는 말: 이 말이 앞에 있으면 단수와 복수 가운데 하나만 맞다 */
const COUNTED = /^(\d[\d,.]*|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|million|dozen|hundreds|thousands|millions|dozens|many|several|few|both|all|each|every|either|neither|another|this|that|these|those|half|most|some|none|any|various|other|much|percent|number|lot|lots|couple|variety|series|set|pair|group|kind|kinds|type|types)$/
const AGREE = new Set(['is', 'are', 'was', 'were', 'has', 'have', 'does', 'do'])

/**
 * i 자리의 이름말을 단수로 써도 복수로 써도 되나 (12/27). read the passage 와 read the passages 는 한국어로 둘 다 「지문을 읽고」다.
 * the 나 소유격 뒤이고, 개수를 말하는 말도 뒤따르는 동사의 꼴도 수를 알려 주지 않으며, 한국어에 「들」도 없을 때 그렇다.
 * free = 뒤따르는 동사의 꼴은 보지 않는다 (동사도 함께 바꾼 것을 따로 볼 때)
 */
export function numEither(ans: Tok[], i: number, lex: Lexicon, ko = '', free = false): boolean {
  const t = ans[i]
  if (THE_ONLY.has(t.k) || (t.lem && THE_ONLY.has(t.lem))) return false
  if (t.form === 'pl' && koPlural(ko)) return false
  // next year · each loaf 는 하나만 된다
  if (/^(next|last|each|every|this|that)$/.test(ans[i - 1]?.k ?? '') && ans[i - 2]?.k !== 'the') return false
  // the sea turtles 의 sea: 뒤 이름말을 꾸미는 말은 -s 를 붙이지 않는다
  const mod = ans[i + 1]
  if (t.form !== 'pl' && mod && !t.comma && !mod.cls && (mod.form === 'pl' || (!mod.form && isNounLike(lex, mod) && !isVerbLike(lex, mod)))) return false
  let j = i - 1
  while (j >= 0 && j > i - 5 && !ans[j].cls && !COUNTED.test(ans[j].k) && !/['’]s?$/.test(ans[j].k)) {
    // 동사를 넘어가면 다른 말의 the 다: The company needs skilled workers (12/27). the delayed flights 처럼 꾸미는 말이면 바로 앞이 the 다
    const x = ans[j]
    if (x.form === '3sg' || (!x.form && isVerbLike(lex, x) && !isNounLike(lex, x) && !lex.pos.get(x.w!)?.includes('adj'))) return false
    if ((x.form === 'past' || x.form === 'pp' || x.form === 'ing' || (!x.w && /ed$/.test(x.k))) && !(ans[j - 1] && (ans[j - 1].cls === 'art' || ans[j - 1].cls === 'pron' || /ly$|['’]s?$/.test(ans[j - 1].k)))) return false
    j--
  }
  const det = ans[j]
  // Are there any cookies left? 는 are 가 여럿임을 알려 준다
  if (det?.k === 'any' && ans.slice(0, j).some((x) => AGREE.has(x.k))) return false
  if (!det || !(det.k === 'the' || det.k === 'any' || /^(my|your|his|her|its|our|their)$/.test(det.k) || (!det.cls && /['’]s?$/.test(det.k)))) return false
  // all the books · one of the books · a number of the books
  if (COUNTED.test(ans[j - 1]?.k ?? '') || (ans[j - 1]?.k === 'of' && COUNTED.test(ans[j - 2]?.k ?? ''))) return false
  const n = ans[i + 1]
  if (n && !t.comma && !free) {
    if (n.form === '3sg' || AGREE.has(n.k)) return false
    // the dog in the park is barking · the book that was lost: 앞말을 꾸미는 덩어리 뒤의 동사가 수를 알려 준다 (12/27 코덱스 검토)
    if (n.cls === 'prep' || /^(that|which|who)$/.test(n.k))
      for (let m = i + 2; m < Math.min(ans.length, i + 8); m++) {
        if (AGREE.has(ans[m].k) || ans[m].form === '3sg') return false
        if (ans[m].cls === 'conj' || ans[m].cls === 'modal' || ans[m].form === 'past' || ans[m].comma) break
      }
    if (n.cls === 'conj' && ans[i + 2] && (AGREE.has(ans[i + 2].k) || ans[i + 2].form === '3sg')) return false
    // the students study … : 주어가 복수라서 동사가 원형이다
    if (t.form === 'pl' && !n.cls && !n.form && isVerbLike(lex, n)) return false
  }
  return true
}

/** 이 문장에 넣을 수 있는 함정 모두 (지점마다 여럿일 수 있다). ko = 한국어 뜻 (수를 말로 알려 주는지 본다) */
export function trapCandidates(ans: Tok[], lex: Lexicon, colloc = false, ko = ''): Trap[] {
  const out: Trap[] = []
  ans.forEach((t, i) => {
    const next = ans[i + 1]?.k
    // 관사: the → a/an (무름, the 만 되는 자리면 굳음) · a/an → the (무름) 과 a↔an (굳음) · 관사 없는 복수 → the
    if (t.k === 'the') out.push({ gp: 'art', tok: artTok(aOrAn(next)), vs: i, ...(theOnlyAt(ans, i) ? {} : { soft: true as const }) })
    else if (t.k === 'a' || t.k === 'an') {
      out.push({ gp: 'art', tok: artTok('the'), vs: i, soft: true })
      out.push({ gp: 'art', tok: artTok(t.k === 'a' ? 'an' : 'a'), vs: i })
    } else if (zeroArticleAt(ans, i) && (i === 0 || ans[i - 1].cls)) out.push({ gp: 'art', tok: artTok('the'), vs: i, extra: true, ...(theFineAt(ans, i, lex) ? { soft: true as const } : {}) })
    // 전치사: 헷갈림 묶음의 이웃
    if (t.cls === 'prep' && !isInfinitiveTo(ans, i, lex)) {
      const ns = new Set(PREP_GROUPS.filter((g) => g.includes(t.k)).flat().filter((x) => x !== t.k && PREPS.has(x)))
      for (const n of ns) if (!prepEither(ans, i, n, lex)) out.push({ gp: 'prep', tok: prepTok(n), vs: i })
    }
    // 한국어 화자 함정: discuss about
    const wrong = t.lem ? DIRECT_VERBS[t.lem] : undefined
    if (wrong && isVerbLike(lex, t) && ans[i + 1] && ans[i + 1].cls !== 'prep') for (const p of wrong) out.push({ gp: 'prep', tok: prepTok(p), vs: i + 1, extra: true })
    // 수: 복수 ↔ 단수
    if (t.form === 'pl') {
      const s = formTok(lex, t, undefined)
      if (s && !numEither(ans, i, lex, ko)) out.push({ gp: 'num', tok: s, vs: i })
    } else if (!t.form && !t.cls && isNounLike(lex, t) && !isVerbLike(lex, t) && i > 0 && ans[i - 1].cls === 'art') {
      const p = formTok(lex, t, 'pl')
      if (p && !numEither(ans, i, lex, ko)) out.push({ gp: 'num', tok: p, vs: i })
    }
    // 시제·수 일치: 동사 꼴 ↔ 원형, be·have·do 짝
    if ((t.form === 'past' || t.form === 'ing') && isVerbLike(lex, t)) {
      const b = formTok(lex, t, undefined)
      // 전치사 뒤 -ing (approach to measuring) 를 원형으로 바꾸면 to / -ing 차이
      const afterPrep = t.form === 'ing' && ans[i - 1]?.cls === 'prep'
      if (b) out.push({ gp: afterPrep ? 'form' : 'tense', tok: b, vs: i })
    }
    if (t.form === '3sg') {
      const b = formTok(lex, t, undefined)
      if (b && !agrEither(ans, i)) out.push({ gp: 'agr', tok: b, vs: i })
    }
    const sw = AUX_SWAP[t.k]
    if (sw && !(sw[1] === 'agr' && agrEither(ans, i))) out.push({ gp: sw[1], tok: { t: sw[0], k: sw[0], cls: 'aux', lem: t.lem }, vs: i })
  })
  // 동사 고르기: 연어의 첫 가벼운 동사 → 다른 가벼운 동사 (같은 꼴로)
  const v = ans[0]
  if (colloc && v && LIGHT_VERBS.has(v.lem ?? v.k)) {
    for (const lv of LIGHT_TRAPS) if (lv !== (v.lem ?? v.k) && !verbEither(ans, lv)) out.push({ gp: 'verb', tok: { t: lv, k: lv, lem: lv }, vs: 0 })
  }
  // 문장에 이미 있는 조각과 키가 같으면 버린다 (둘 다 the 면 가를 수 없다)
  const keys = new Set(ans.map((x) => x.k))
  return out.filter((x) => !keys.has(x.tok.k))
}

/** 약점 값(need)이 큰 지점부터, 지점마다 하나씩 n 개. 같은 지점에 굳은 함정과 무른 함정이 있으면 굳은 것을 반쯤 더 자주 */
export function pickTraps(cands: Trap[], n: number, need: Need, rng: Rng): Trap[] {
  const by = new Map<GP, Trap[]>()
  for (const c of cands) by.set(c.gp, [...(by.get(c.gp) ?? []), c])
  const gps = [...by.keys()].map((g) => ({ g, s: (need[g] ?? 1 / 3) + rng() * 0.05 })).sort((a, b) => b.s - a.s)
  const out: Trap[] = []
  const usedKeys = new Set<string>()
  for (const { g } of gps) {
    if (out.length >= n) break
    const xs = by.get(g)!.filter((x) => !usedKeys.has(x.tok.k))
    if (!xs.length) continue
    const hard = xs.filter((x) => !x.soft)
    const pool = hard.length && (hard.length === xs.length || rng() < 0.5) ? hard : xs
    const t = pool[Math.floor(rng() * pool.length)]
    out.push(t)
    usedKeys.add(t.tok.k)
  }
  return out
}

/** after, before, since 는 뺐다: after ten years at the station 처럼 뒤의 장소가 때에 붙어 뜻이 달라진다 */
const TIME_HEAD = new Set(['on', 'in', 'at', 'during', 'for', 'until', 'by', 'within', 'every', 'last', 'next', 'this'])
/** at 은 at night, at the weekend 만 (at a desk all day 는 때 덩어리가 아니다) */
const AT_TIME = /^(night|noon|midnight|weekends?)$/
/** on 은 요일과 날 (on the museum's opening hours 는 때가 아니다) */
const ON_TIME = /(day|days|mornings?|afternoons?|evenings?|nights?|weekends?)$/
/** 장소, 방법 덩어리의 첫 전치사로 안 보는 것: of, like 는 앞말에 붙고, over 는 「넘게」일 때가 많고, 나머지는 때나 절을 끄는 일이 많다 */
const NOT_PLACE = new Set(['of', 'like', 'than', 'over', 'under', 'after', 'before', 'since', 'until'])

/** 때를 말하는 덩어리인가: yesterday, last week, on Friday, for ten years */
function isTimeChunk(c: Tok[]): boolean {
  if (c.length === 1) return /^(yesterday|today|tomorrow|tonight)$/.test(c[0].k)
  if (c.length < 2 || c.length > 5 || !TIME_HEAD.has(c[0].k)) return false
  const end = c[c.length - 1].k
  if (c.slice(1).some((x) => x.cls === 'prep' || x.cls === 'conj' || x.cls === 'aux' || x.cls === 'modal')) return false
  if (c[0].k === 'at') return AT_TIME.test(end) && c.length <= 3
  return TIME_NOUN.test(end) && (c[0].k !== 'on' || ON_TIME.test(end))
}

/** 장소나 방법을 말하는 덩어리인가: at the station, with her sister. 이름말로 끝나고, 안에 동사나 다른 덩어리가 없어야 한다 */
function isPlaceChunk(c: Tok[], toks: Tok[], at: number, lex: Lexicon): boolean {
  if (c.length < 2 || c.length > 6 || c[0].cls !== 'prep' || NOT_PLACE.has(c[0].k) || isInfinitiveTo(toks, at, lex) || isTimeChunk(c)) return false
  // 한 모양이 여러 단어일 수 있다 (meeting = 회의, meet 의 -ing). 단어장에 없는 말은 이름말로 본다
  const entries = (x: Tok) => lex.forms.get(x.k) ?? []
  const can = (x: Tok, pos: string, base = false) => entries(x).some((e) => lex.pos.get(e.id)?.includes(pos) && (!e.kind || (!base && e.kind === 'pl')))
  const end = c[c.length - 1]
  // the company's | next decade, for the first time | in years 는 한 덩어리다
  if (/['’]s?$|^times?$/.test(end.k)) return false
  if (end.cls || (entries(end).length > 0 && !can(end, 'n'))) return false
  // to ship, to top 처럼 이름말로도 쓰는 동사는 to 부정사인지 가를 수 없어 뺀다. about six inches 는 「쯤」
  if (c[0].k === 'to' && !c[1].cls && !/^[A-Z]/.test(c[1].t) && (!entries(c[1]).length || can(c[1], 'v', true))) return false
  if (c[0].k === 'about' && (/^\d/.test(c[1].k) || can(c[1], 'num'))) return false
  return !c.slice(1).some(
    (x, i) =>
      (x.cls === 'prep' && x.k !== 'of') || x.cls === 'conj' || x.cls === 'aux' || x.cls === 'modal' || x.comma || x.form === '3sg' || x.form === 'past' ||
      // 관사와 my, his 는 전치사나 of 바로 뒤에만 온다 (at work reviews | my reports 를 거른다)
      ((x.cls === 'art' || x.cls === 'pron') && c[i].cls !== 'prep') ||
      /^(i|he|she|we|they|who|which|that)$/.test(x.k),
  )
}

/**
 * 문장 끝에 나란한 때 덩어리와 장소 덩어리를 서로 바꾼 어순 (12/27).
 * We met at the station on Friday 와 We met on Friday at the station 은 둘 다 맞다. 한국어는 때를 먼저 말해서 뒤쪽처럼 놓기 쉬운데 틀렸다고 했다.
 */
function swapTail(order: number[], ans: Tok[], lex: Lexicon): number[] | null {
  const toks = order.map((i) => ans[i])
  const n = toks.length
  for (let i = n - 1; i >= 3; i--)
    for (let j = i - 1; j >= Math.max(2, i - 6); j--) {
      const [a, b] = [toks.slice(j, i), toks.slice(i)]
      const before = toks[j - 1].cls
      // 덩어리 앞이 관사나 전치사면 덩어리를 가운데에서 자른 것이다 (over the | last century)
      if (before === 'art' || before === 'prep' || toks[i - 1].cls === 'art' || toks[i - 1].cls === 'prep') continue
      if ((isTimeChunk(b) && isPlaceChunk(a, toks, j, lex)) || (isTimeChunk(a) && isPlaceChunk(b, toks, i, lex))) return [...order.slice(0, j), ...order.slice(i), ...order.slice(j, i)]
    }
  return null
}

/** for … time, for … years 의 가운데에 올 수 있는 말 (altOrders) */
const FOR_LONG = /^(an?|the|this|that|more|less|than|about|around|almost|nearly|over|at|least|only|just|another|first|second|third|last|next|past|long|short|very|whole|entire|good|few|many|several|some|couple|rest|of|half|\d[\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|hundred|thousand)$/

/**
 * 받아 주는 다른 어순 (문서 4.1, 좁게): 덩어리 하나를 문장 끝 ↔ 문장 앞으로, 끝의 때와 장소를 서로 (swapTail).
 * - 뒤 → 앞: 전치사나 때 말로 시작하는 끝 덩어리(6낱말까지)를 앞으로
 * - 앞 → 뒤: 문장이 전치사나 때 말로 시작하면, 쉼표가 있는 곳까지(없으면 대명사·관사·이름 앞까지, 3낱말까지)를 뒤로
 */
export function altOrders(ans: Tok[], lex: Lexicon): number[][] {
  const ix = ans.map((_, i) => i)
  const out: number[][] = []
  const swapped = swapTail(ix, ans, lex)
  if (swapped) out.push(swapped)
  const starts = (i: number) => (ans[i].cls === 'prep' && !isInfinitiveTo(ans, i, lex)) || TIME_STARTERS.has(ans[i].k)
  /**
   * 끝 덩어리를 앞으로 옮겨도 되나 (12/28): of, than, like, as 는 앞말에 붙어 다녀 떼지 않는다 (「than my bag the box is heavier」도 맞다고 했다).
   * to, for, about, from 은 때나 장소일 때만, 때 말은 그 뒤가 정말 때 덩어리일 때만 (suddenly crossed the road 를 거른다)
   */
  /** 이 from 과 뒤의 to 사이에 동사가 있나 (Many people from Asia travel | to Europe). 그러면 한 덩어리가 아니다: 이름말 바로 뒤의 동사 원형 */
  const ofSubject = (i: number) => {
    const to = ans.findIndex((x, j) => j > i + 1 && x.k === 'to')
    // one shop, short contract 처럼 앞이 꾸미는 말이면 동사가 아니다
    const noun = (x: Tok) => x.form === 'pl' || (/^[A-Z]/.test(x.t) && !x.cls)
    return ans.slice(i + 2, Math.max(i + 2, to)).some((x, j) => !x.cls && !x.form && !!x.w && !!lex.pos.get(x.w)?.includes('v') && noun(ans[i + 1 + j]))
  }
  const front = (i: number) => {
    if (!starts(i)) return false
    const c = ans.slice(i)
    const end = c[c.length - 1].k
    const prev = ans[i - 1]?.k ?? ''
    // 한 덩어리의 가운데부터는 떼지 않는다: for | about two hours, now and | then, from Monday | to Friday
    // (People from neighbouring towns come | to the market 처럼 from 이 임자말에 붙은 것은 뗀다)
    if (/^(for|from|and|or)$/.test(prev) || (c[0].k === 'to' && [2, 3, 4].some((d) => ans[i - d]?.k === 'from' && !ofSubject(i - d)))) return false
    if (c[0].cls !== 'prep')
      return (
        c.length === 1 ||
        (c.length <= 3 && TIME_NOUN.test(end)) ||
        /^(once more|now and then|now and again|once in a while)$/.test(c.map((x) => x.k).join(' ')) ||
        // yesterday at the station, later in the evening
        (/^(yesterday|today|tomorrow|tonight|later)$/.test(c[0].k) && c[1].cls === 'prep' && (isTimeChunk(c.slice(1)) || isPlaceChunk(c.slice(1), ans, i + 1, lex)))
      )
    if (/^(of|than|like)$/.test(c[0].k)) return false
    // as a child, as a result 는 앞으로 갈 수 있다. as tall as his father 의 as 는 안 된다
    if (c[0].k === 'as') return /^an?$/.test(c[1]?.k ?? '') && !ans.slice(0, i).some((x) => /^(as|same|such|so)$/.test(x.k))
    // for a long time, for the first time, for a while, for more than ten years / from time to time, from Monday to Friday
    // 안에 동사가 있으면 한 덩어리가 아니다 (for the assignment is next Friday, from starting to bleed 를 거른다)
    // 9 am, last May 는 동사가 아니고, to end, to open fields 의 to 는 부정사가 아니다
    const only = (x: Tok | undefined) => !!x?.w && !lex.pos.get(x.w)?.some((p) => p === 'n' || p === 'adj')
    const verb = c.some(
      (x, j) =>
        ((x.cls === 'aux' || x.cls === 'modal') && x.t !== 'May' && !(x.k === 'am' && /^\d/.test(c[j - 1]?.k ?? ''))) ||
        x.cls === 'conj' ||
        /^(ing|past|3sg)$/.test(x.form ?? '') ||
        (isInfinitiveTo(ans, i + j, lex) && only(c[j + 1])),
    )
    const time = (k: string) => /^(time|while)$/.test(k) || TIME_NOUN.test(k)
    if (c[0].k === 'for' && time(end) && (!verb || c.slice(1, -1).every((x) => FOR_LONG.test(x.k)))) return true
    if (c[0].k === 'from' && c.slice(2, -1).some((x) => x.k === 'to')) return !ofSubject(i) && (!verb || (c.length === 4 && time(c[1].k) && time(end)))
    return !/^(to|for|about|from)$/.test(c[0].k) || isTimeChunk(c) || isPlaceChunk(c, ans, i, lex)
  }
  for (let i = Math.max(2, ans.length - 6); i < ans.length; i++) if (front(i)) out.push([...ix.slice(i), ...ix.slice(0, i)])
  if (ans.length > 2 && starts(0)) {
    let j = ans.findIndex((x) => x.comma) + 1
    if (j <= 0 || j >= ans.length) {
      j = 0
      for (let x = 1; x <= 3 && x < ans.length; x++)
        // 요일과 달은 대문자라도 이름이 아니라 때 덩어리의 일부다 (On Friday we met, 12/27)
        if (ans[x].cls === 'pron' || ans[x].cls === 'art' || (/^[A-Z]/.test(ans[x].t) && !TIME_NOUN.test(ans[x].k))) {
          j = x
          break
        }
    }
    if (j > 0) {
      const back = [...ix.slice(j), ...ix.slice(0, j)]
      const s = swapTail(back, ans, lex)
      out.push(back, ...(s ? [s] : []))
    }
  }
  const keyOfOrder = (a: number[]) => a.map((i) => ans[i].k).join(' ')
  const self = keyOfOrder(ix)
  return out.filter((a, i) => keyOfOrder(a) !== self && out.findIndex((b) => keyOfOrder(b) === keyOfOrder(a)) === i)
}

/** L4 고르기 칸 후보 (목표 단어 자리는 빼고) */
export function slotCandidates(ans: Tok[], lex: Lexicon, rng: Rng): Omit<Slot, 'id'>[] {
  const out: Omit<Slot, 'id'>[] = []
  const commonPreps = ['in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'about']
  ans.forEach((t, i) => {
    if (t.target) return
    if (t.cls === 'art') out.push({ kind: 'pick', at: i, len: 1, gp: 'art', answer: t.k, options: ['a', 'an', 'the', ZERO] })
    else if (zeroArticleAt(ans, i) && !theFineAt(ans, i, lex) && (i === 0 || (ans[i - 1].cls && ans[i - 1].cls !== 'art')) && !ans[i - 1]?.target)
      out.push({ kind: 'pick', at: i, len: 0, gp: 'art', answer: ZERO, options: ['a', 'an', 'the', ZERO] })
    if (t.cls === 'prep' && !isInfinitiveTo(ans, i, lex) && commonPreps.includes(t.k)) {
      const near = shuffle(PREP_GROUPS.filter((g) => g.includes(t.k)).flat().filter((x) => x !== t.k && x !== 'while' && !prepEither(ans, i, x, lex)), rng)
      const fill = shuffle(commonPreps.filter((x) => x !== t.k && !near.includes(x) && !prepEither(ans, i, x, lex)), rng)
      const opts = [...new Set([...near, ...fill])].slice(0, 2)
      out.push({ kind: 'pick', at: i, len: 1, gp: 'prep', answer: t.k, options: shuffle([t.k, ...opts], rng) })
    }
    const wrong = t.lem ? DIRECT_VERBS[t.lem] : undefined
    const nx = ans[i + 1]
    if (wrong && isVerbLike(lex, t) && nx && nx.cls !== 'prep' && !nx.target)
      out.push({ kind: 'pick', at: i + 1, len: 0, gp: 'prep', answer: ZERO, options: [...wrong.slice(0, 2), ZERO] })
    if (t.w && isVerbLike(lex, t) && (t.form === 'past' || (t.form === '3sg' && !agrEither(ans, i)) || (t.form === 'ing' && !senseVerb(ans, i, lex)))) {
      const base = formOf(lex, t.w, undefined)
      const other = t.form === '3sg' ? formOf(lex, t.w, 'past') : t.form === 'past' ? formOf(lex, t.w, 'ing') : formOf(lex, t.w, 'past')
      const opts = [...new Set([t.k, base, other].filter((x): x is string => !!x))]
      if (opts.length >= 3) out.push({ kind: 'pick', at: i, len: 1, gp: t.form === '3sg' ? 'agr' : 'tense', answer: t.k, options: shuffle(opts, rng) })
    }
  })
  return out
}

/** 목표 단어 자리 (이어진 target 토큰) */
export function targetSpan(ans: Tok[]): [number, number] | null {
  const a = ans.findIndex((x) => x.target)
  if (a < 0) return null
  let b = a
  while (ans[b + 1]?.target) b++
  return [a, b - a + 1]
}

/** L4 칸 고르기: 약점 큰 지점부터, 같은 지점 둘까지, 겹치지 않게 */
export function pickSlots(cands: Omit<Slot, 'id'>[], n: number, need: Need, rng: Rng, taken: Set<number>): Omit<Slot, 'id'>[] {
  const scored = cands.map((c) => ({ c, s: (need[c.gp] ?? 1 / 3) + rng() * 0.15 })).sort((a, b) => b.s - a.s)
  const out: Omit<Slot, 'id'>[] = []
  const per = new Map<GP, number>()
  const used = new Set(taken)
  for (const { c } of scored) {
    if (out.length >= n) break
    if ((per.get(c.gp) ?? 0) >= T.L4_SAME_GP_MAX) continue
    // ∅ 자리(len 0)는 그 앞뒤 토큰을, 보통 칸은 그 토큰을 차지한다
    const cells = c.len ? [c.at] : [c.at - 0.5]
    if (cells.some((x) => used.has(x)) || (!c.len && (used.has(c.at) || used.has(c.at - 1))) || (c.len && (used.has(c.at - 0.5) || used.has(c.at + 0.5)))) continue
    out.push(c)
    for (const x of cells) used.add(x)
    per.set(c.gp, (per.get(c.gp) ?? 0) + 1)
  }
  return out.sort((a, b) => a.at - b.at || a.len - b.len)
}

/** 문항 하나 만들기. 만들 수 없으면 null (L4 에 칸이 없음, L0 에 함정을 못 넣어 조각이 3개 밑 등) */
export function makeItem(src: Src, lv: Lv, lex: Lexicon, need: Need, rng: Rng = Math.random): Item | null {
  const ans = tokenize(src.en, lex, src.wordId)
  if (ans.length < 2) return null
  const has = findGPs(ans, lex, !!src.colloc)
  const item: Item = {
    key: src.key, wordId: src.wordId, lv, ko: src.ko, en: src.en.replace(/[[\]]/g, ''), ans, given: 0, chips: [], traps: [], slots: [], has, stake: ['order'],
    alts: altOrders(ans, lex),
  }
  if (src.colloc) item.colloc = true
  let next = 0
  const chip = (tok: Tok, trap?: Trap): Chip => (trap ? { id: next++, tok, trap } : { id: next++, tok })
  if (lv <= 3) {
    if (lv === 1) {
      const tail = Math.min(ans.length >= T.L1_TAIL_LONG_AT ? 5 : 4, ans.length - 1)
      item.given = ans.length - tail
    }
    const nTraps = lv === 0 ? T.TRAPS_L0 : lv === 3 ? T.TRAPS_L3 : 0
    item.traps = nTraps ? pickTraps(trapCandidates(ans, lex, !!src.colloc, src.ko), nTraps, need, rng) : []
    if (lv === 0 && ans.length + item.traps.length < 3) return null
    if (lv === 3 && !item.traps.length) return null
    item.chips = shuffle([...ans.slice(item.given).map((t) => chip(t)), ...item.traps.map((tr) => chip(tr.tok, tr))], rng)
    for (const tr of item.traps) if (!item.stake.includes(tr.gp)) item.stake.push(tr.gp)
    return item
  }
  // L4·L5: 목표 단어를 쓴다
  const span = targetSpan(ans)
  if (!span) return null
  item.stake = ['word', 'spell']
  if (lv === 5) {
    item.stake = [...new Set<GP>([...has, 'word', 'spell'])]
    item.raw = src.en
    return item
  }
  const [a, len] = span
  const taken = new Set<number>()
  for (let x = a; x < a + len; x++) taken.add(x)
  const n = ans.length >= T.L4_LONG_AT ? T.L4_PICKS_LONG : T.L4_PICKS
  const picks = pickSlots(slotCandidates(ans, lex, rng), n, need, rng, taken)
  if (!picks.length) return null
  const typed: Omit<Slot, 'id'> = { kind: 'type', at: a, len, gp: 'word', answer: ans.slice(a, a + len).map((x) => x.t).join(' ') }
  item.slots = [...picks, typed].sort((x, y) => x.at - y.at || x.len - y.len).map((s, id) => ({ ...s, id }))
  for (const s of picks) if (!item.stake.includes(s.gp)) item.stake.push(s.gp)
  return item
}
