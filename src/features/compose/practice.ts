import type { Level, Word } from '@/data/types'
import { DETERMINERS, findGPs, IN_ON_AT_BOTH, PREP_GROUPS, PREPS, theOnlyAt, tokenize, type GP, type Lexicon, type Tok } from './tokens'
import { makeItem, shuffle, trapCandidates, ZERO, type FixSpec, type Item, type Mode, type Need, type Rng, type Src } from './items'
import { align, diffsOf, type Diff, type Res } from './grade'
import { median, scoreOf, updateGp, type ComposeState, type PracticeRec } from './skill'
import type { Cand, ComposeLogRow, RoundItem } from './round'
import * as T from './tuning'

/*
 * 연습 꼴 둘 (12/12, docs/handoff/sentence-plus.md). 순수 함수 — DB 는 round.ts 가 읽고 쓴다.
 * - 듣고 쓰기(dict): 예문을 듣고 문장 전체를 받아쓴다. 채점은 직접 쓰기(L5)의 gradeWrite 그대로.
 *   약하게 읽는 말(관사 · 전치사 · -s · -ed)이 든 문장을 먼저 고르고, 잘 맞히면 문장이 길어진다.
 * - 틀린 곳 고치기(fix): 정답 문장을 한 군데만 틀리게 바꿔 보여 주고, 찾아서 고치게 한다.
 *   「틀렸다고 해도 되는」 바꿈만 쓴다 — 둘 다 말이 되는 자리(the ↔ 없음, in ↔ at)는 문항으로 안 만든다.
 * 둘 다 단(L0~L5) · 틀린 문장 상자 · 하루 판 수를 건드리지 않는다. 카드 · 복습 날짜도 그대로.
 */

/* ---------------- 틀린 곳 고치기: 문항 만들기 ---------------- */

const lemOf = (t: Tok | undefined) => (t ? (t.lem ?? t.k) : '')
const posOf = (lex: Lexicon, t: Tok | undefined) => (t?.w ? (lex.pos.get(t.w) ?? []) : [])
const isNoun = (lex: Lexicon, t: Tok | undefined) => posOf(lex, t).includes('n')
/** 그 앞말이 관사 · 한정사 · 꾸미는 말이면 이 자리는 명사 자리다 (the screws, clean drinking water) */
const afterModifier = (lex: Lexicon, p: Tok | undefined) => !!p && (p.cls === 'art' || DETERMINERS.has(p.k) || p.k.endsWith("'s") || posOf(lex, p).includes('adj'))
/** the 대신 a 도 되는 말 (a first draft, a last chance, a world where …, a most interesting book): 이 말 앞의 the 는 a 로 바꾸지 않는다 */
const A_ALSO_OK = new Set(['first', 'last', 'next', 'world', 'sky', 'environment', 'government', 'most'])
/** last · next · first 뒤에 오면 the 를 빼도 되는 때 말 (next day we left, last time I saw him) */
const TIME_NOUNS = new Set(['day', 'week', 'month', 'year', 'time', 'night', 'morning', 'evening', 'afternoon', 'summer', 'winter', 'spring', 'autumn', 'fall', 'weekend', 'season', 'term', 'semester', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'thing'])
const BE_FORMS = new Set(['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being'])
/** 명사를 꾸미는 말로 굳은 -ing (rising prices, drinking water): 뒤에 명사가 오면 동사 꼴 문항으로 안 만든다 */
const ING_MODIFIER = new Set([
  'rising', 'growing', 'increasing', 'falling', 'changing', 'developing', 'existing', 'remaining', 'following', 'leading', 'working', 'living',
  'missing', 'moving', 'running', 'boiling', 'flying', 'sleeping', 'shopping', 'drinking', 'swimming', 'parking', 'washing', 'cooking', 'training',
  'building', 'reading', 'writing', 'learning', 'teaching', 'walking', 'waiting', 'dining', 'meeting', 'opening', 'closing', 'winning', 'losing',
  'ageing', 'aging', 'surrounding', 'neighbouring', 'neighboring', 'ongoing', 'upcoming', 'emerging', 'competing', 'participating', 'supporting',
])
/** to 가 전치사라 뒤에 -ing 가 와야 하는 앞말 (look forward to seeing, be used to working). 그 밖의 to + -ing 는 to 부정사로도 말이 되는 때가 많다 */
const TO_ING_PREV = new Set(['forward', 'used', 'accustomed', 'addition', 'object', 'objects', 'objected', 'comes', 'come', 'came', 'opposed', 'prior'])

/** 이 말이 앞 두 낱말 안에 있으면 뒤 명사는 꼭 복수 (many student ✗) */
const PLURAL_CUES = new Set([
  'many', 'several', 'few', 'these', 'those', 'both', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'various', 'numerous', 'multiple', 'hundreds', 'thousands', 'millions',
])
/** 이 말 바로 뒤 명사는 꼭 단수 (a books ✗) */
const SINGULAR_CUES = new Set(['a', 'an', 'each', 'every', 'one', 'another'])
/** 고치기에 쓰는 지점 */
const FIX_GPS = new Set<GP>(['art', 'prep', 'num', 'agr', 'tense', 'form'])
/** 고치기 문항으로 낼 수 있는 지점인가 (만들기 판 끝의 「이 지점만 모아 고치기」 단추) */
export const fixable = (gp: GP): boolean => FIX_GPS.has(gp)
const COMMON_PREPS = ['in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'about']
/** of · from 이 다 되는 앞말 (made of/from, die of/from …) */
const OF_FROM_BOTH = new Set(['make', 'die', 'tired', 'free', 'hear', 'learn', 'know'])
/**
 * to · for 가 굳게 붙는 앞말만 (12/12 뽑아 읽고 고침): beneficial to/for · apply to/for · come to/for 처럼 둘 다 되는 말이 많아서,
 * 막는 목록 대신 「이 말 뒤에는 이것만」인 목록으로 받는다
 */
const TO_FIXED = new Set([
  'listen', 'belong', 'refer', 'respond', 'reply', 'lead', 'contribute', 'relate', 'object', 'react', 'stick', 'adjust', 'commit',
  'admit', 'happen', 'talk', 'devote', 'dedicate', 'expose', 'similar', 'equal', 'related', 'due', 'accustomed', 'loyal', 'married',
  'allergic', 'addicted', 'opposed', 'committed', 'dedicated', 'devoted', 'superior', 'inferior', 'identical', 'prior', 'subject', 'entitled',
  'close', 'closer', 'according', 'thanks', 'addition', 'response', 'reaction', 'contrast', 'attention', 'damage', 'threat', 'exposure', 'up', 'next',
])
const FOR_FIXED = new Set([
  'wait', 'pay', 'search', 'care', 'account', 'prepare', 'vote', 'stand', 'ask', 'hope', 'long', 'apologize', 'apologise', 'blame', 'thank',
  'compensate', 'substitute', 'qualify', 'responsible', 'famous', 'known', 'eligible', 'sorry', 'qualified', 'demand', 'request', 'respect',
  'excuse', 'cure', 'appetite', 'passion', 'talent',
])
/** of 가 「~의 일부 · 얼마」를 나타내는 앞말: from 으로 바꾸면 분명히 틀린다 (remains of/from, a letter of/from 처럼 나온 곳을 뜻할 수 있는 말은 뺌) */
const OF_PARTITIVE = new Set([
  'lot', 'lots', 'kind', 'kinds', 'type', 'types', 'sort', 'sorts', 'part', 'parts', 'piece', 'pieces', 'number', 'couple', 'pair', 'group', 'set',
  'bag', 'box', 'cup', 'glass', 'bottle', 'slice', 'bit', 'millions', 'thousands', 'hundreds', 'dozens', 'plenty', 'most', 'some', 'many', 'all',
  'one', 'each', 'half', 'rest', 'majority', 'minority', 'variety', 'range', 'series', 'amount', 'edge', 'end', 'top', 'bottom', 'middle', 'side',
  'front', 'back', 'centre', 'center', 'percent', 'thousand', 'million',
])
/** 뒤에 the 나 my 가 오면 「~에서 나온」도 되는 말 (a piece of / from the cake, thousands of / from the city) */
const OF_FROM_THE = new Set(['piece', 'pieces', 'slice', 'bit', 'some', 'many', 'one', 'cup', 'glass', 'bottle', 'box', 'bag', 'hundreds', 'thousands', 'millions', 'dozens'])
/** by 와 with 가 다 되는 앞말 (covered by / with snow, delighted by / with) */
const BY_WITH_BOTH = new Set(['cover', 'covered', 'delight', 'delighted', 'satisfied', 'amazed', 'trouble', 'troubled', 'multiply', 'surrounded', 'filled'])
/** 얼마 동안인지 세는 말 (for two full hours, for about ten minutes): for 와 때 말 사이에는 이것만 */
const HOW_LONG = /^(a|an|\d[\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|eighteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|hundreds|thousands|of|about|around|over|nearly|almost|several|many|few|half|another|full|whole|long|more|than)$/
/**
 * 셀 수 없는 것으로도 쓰는 명사의 끝 모양 (correlation, disagreement, dependence, commentary …)과 낱말:
 * 예문에 관사 없이 나온 적이 없어도 a/an 을 빼면 말이 될 수 있다 → 관사 빼기 문항으로 안 만든다
 */
const MASSY_END = /(tion|sion|ment|ness|ity|ance|ence|ancy|ency|ship|ism|ery|ary|ory|ogy|phy|ure|ing)$/
const MASSY = new Set([
  'canvas', 'breach', 'denial', 'approval', 'refusal', 'arrival', 'survival', 'criticism', 'growth', 'strength', 'depth', 'truth', 'death', 'breath',
  'warmth', 'length', 'width', 'doubt', 'hope', 'fear', 'pain', 'joy', 'pride', 'shame', 'fun', 'luck', 'peace', 'trouble', 'damage', 'harm',
  'justice', 'advice', 'progress', 'research', 'evidence', 'cloth', 'stone', 'glass', 'paper', 'wood', 'iron', 'steel', 'gold', 'silver', 'ice',
  'yield', 'stroke', 'cancer', 'ethic',
])
/** 단수 · 복수 동사를 다 받는 주어 (the team is/are, the data was/were): 이 말 뒤의 수 일치는 문항으로 안 만든다 */
const COLLECTIVE = new Set([
  'data', 'company', 'team', 'staff', 'government', 'family', 'committee', 'jury', 'audience', 'crew', 'police', 'public', 'media', 'majority',
  'minority', 'group', 'class', 'club', 'council', 'firm', 'band', 'party', 'army', 'couple', 'crowd', 'board', 'press', 'faculty', 'management',
  'none', 'number', 'rest', 'half', 'lot', 'series', 'species', 'means', 'news', 'politics', 'economics', 'statistics', 'physics', 'mathematics',
  'association', 'organization', 'organisation', 'generation', 'population', 'community', 'panel', 'squad', 'gang', 'household', 'enemy', 'navy', 'parliament', 'corporation',
  'defense', 'defence', 'opposition', 'department', 'office', 'school', 'university', 'bank', 'union', 'cabinet', 'ministry', 'agency', 'orchestra', 'choir',
])
/** 동사이기도 한 명사 가운데 of · from 이 다 되는 말 (proceeds from/of the concert) */
const OF_FROM_NOUN = new Set(['proceed', 'proceeds', 'result', 'profit', 'benefit', 'view', 'remain', 'remains', 'quote', 'extract', 'escape', 'release', 'visit', 'call', 'help', 'support', 'sound', 'light', 'smoke', 'heat'])
/** for + 수 + 이 말 = 얼마 동안 (for two hours): during 으로 바꾸면 분명히 틀린다 */
const TIME_UNITS = new Set(['second', 'seconds', 'minute', 'minutes', 'hour', 'hours', 'day', 'days', 'week', 'weeks', 'month', 'months', 'year', 'years', 'while', 'decades', 'centuries'])

/**
 * 전치사를 바꿔도 「분명히 틀린」 자리인가 (정답 a → 보여 줄 b).
 * 조각 함정의 헷갈림 묶음을 다 쓰지 않고 좁게: in·on·at 끼리 · to↔for · of↔from · by↔with · for→during(얼마 동안).
 * about·on·of, into·to·in, between·among, over·above, until·by 는 둘 다 되는 문장이 많아 안 쓴다.
 * 그리고 연어에 그 짝이 있을 때만 (depend on, in advance) — 낱말에 묶인 전치사라야 바꾼 것이 틀림이 된다.
 */
function prepSwapOk(ans: Tok[], i: number, b: string, lex: Lexicon): boolean {
  const a = ans[i].k
  const both = (xs: string[]) => xs.includes(a) && xs.includes(b)
  const prev = lemOf(ans[i - 1])
  const prevBound = lex.prepPairs.has(`${prev}|${a}`)
  const nextBound = lex.prepPairs.has(`${a}|${lemOf(ans[i + 1])}`)
  // 틀리게 보여 줄 전치사도 같은 이웃과 연어를 이루면 (arrive at / arrive in, on time / in time) 둘 다 되는 자리다
  if (lex.prepPairs.has(`${prev}|${b}`) || lex.prepPairs.has(`${b}|${lemOf(ans[i + 1])}`)) return false
  if (both(['in', 'on', 'at'])) return (prevBound || nextBound) && ![ans[i + 1]?.k, ans[i + 2]?.k, ans[i + 3]?.k].some((k) => k && IN_ON_AT_BOTH.has(k))
  if (both(['to', 'for'])) return a === 'to' ? TO_FIXED.has(prev) : FOR_FIXED.has(prev)
  if (both(['of', 'from'])) {
    // from → of: 동사 · 꾸미는 말 뒤(suffer from, different from)에서만. 명사 뒤는 둘 다 되는 말이 많다 (proceeds from/of, results from/of)
    if (a === 'from') {
      const pos = posOf(lex, ans[i - 1])
      return prevBound && !OF_FROM_BOTH.has(prev) && (pos.includes('v') || pos.includes('adj')) && !OF_FROM_NOUN.has(prev)
    }
    // of → from: 「~의 일부 · 얼마」나 꾸미는 말 뒤(proud of, aware of)에서만
    const pos = posOf(lex, ans[i - 1])
    if (OF_FROM_THE.has(ans[i - 1]?.k ?? '') && (ans[i + 1]?.k === 'the' || DETERMINERS.has(ans[i + 1]?.k ?? '') || ans[i + 1]?.cls === 'pron')) return false
    return OF_PARTITIVE.has(ans[i - 1]?.k ?? '') || (prevBound && pos.includes('adj') && !pos.includes('n') && !OF_FROM_BOTH.has(prev))
  }
  // payment by / with card, by / with force 도 둘 다 쓴다
  if (both(['by', 'with'])) return (prevBound || nextBound) && !BY_WITH_BOTH.has(prev) && !BY_WITH_BOTH.has(ans[i - 1]?.k ?? '') && !['card', 'cash', 'force'].includes(ans[i + 1]?.k ?? '')
  if (a === 'for' && b === 'during') {
    // for repairs next month 는 during repairs 도 말이 된다 (12/27) → for 와 때 말 사이가 수를 세는 말뿐일 때만
    let j = i + 1
    while (j < i + 5 && HOW_LONG.test(ans[j]?.k ?? '')) j++
    return TIME_UNITS.has(ans[j]?.k ?? '')
  }
  return false
}

/** 바꿈 하나: sub = 정답 토큰을 다른 말로 · del = 뺌 · ins = 없는 말을 끼움 (at = 정답 토큰 자리, ins 는 이 토큰 앞). w = 고를 무게 */
export interface FixErr {
  kind: 'sub' | 'del' | 'ins'
  at: number
  tok?: Tok
  w: number
}


/**
 * 이 문장을 「분명히 틀리게」 만드는 바꿈 모두.
 * 조각 함정(trapCandidates)에서 무른 것 · 둘 다 되는 것을 걸러 쓰고, 관사 빼기를 더한다:
 * - 관사: a ↔ an · the 만 되는 자리의 a · a/an 빼기 · the 만 되는 자리의 the 빼기 (the 끼우기는 안 씀)
 * - 전치사: 바로 목적어가 오는 동사 뒤에 끼우기(discuss about) · 연어에 묶인 전치사 바꾸기(depend on → in)
 * - 복수: 앞에 many · several · 숫자가 있을 때만 -s 빼기 · a/an 뒤에만 -s 붙이기
 * - 수 일치 · 시제 · to/-ing: 동사 꼴을 원형으로, is ↔ are 같은 짝 (조동사 · to 뒤는 뺌)
 */
export function fixErrors(ans: Tok[], lex: Lexicon): FixErr[] {
  const out: FixErr[] = []
  const nounishAt = (t: Tok | undefined) => !!t && !t.cls && (!t.w || isNoun(lex, t))
  for (const tr of trapCandidates(ans, lex, false)) {
    if (tr.soft) continue
    const r = ans[tr.vs]
    // neighbor's 같은 소유격 자리는 꼴 바꿈이 엉뚱하게 나온다
    if (r.k.includes("'")) continue
    if (tr.gp === 'art') {
      if (tr.extra) continue
      if (r.k === 'the' && A_ALSO_OK.has(ans[tr.vs + 1]?.k ?? '')) continue
      const an = (k: string) => k === 'a' || k === 'an'
      out.push({ kind: 'sub', at: tr.vs, tok: tr.tok, w: an(r.k) && an(tr.tok.k) ? T.FIX_AAN_WEIGHT : 1 })
    } else if (tr.gp === 'prep') {
      if (tr.extra) {
        // discuss about: 그 낱말이 동사로 쓰인 자리만 (a specific answer 처럼 명사로 쓰인 자리는 뺌)
        const pp = ans[tr.vs - 2]
        const adj = posOf(lex, pp)
        if (pp && (pp.cls === 'art' || DETERMINERS.has(pp.k) || (adj.includes('adj') && !adj.includes('n') && !adj.includes('v')))) continue
        // join in 은 「끼다」로 맞는 말이다
        if (lemOf(ans[tr.vs - 1]) === 'join' && tr.tok.k === 'in') continue
        out.push({ kind: 'ins', at: tr.vs, tok: tr.tok, w: 1.5 })
      } else if (prepSwapOk(ans, tr.vs, tr.tok.k, lex)) out.push({ kind: 'sub', at: tr.vs, tok: tr.tok, w: 1 })
    } else if (tr.gp === 'num') {
      const p1 = ans[tr.vs - 1]?.k ?? ''
      const p2 = ans[tr.vs - 2]?.k ?? ''
      // a banana peel 의 banana 처럼 뒤 명사를 꾸미는 자리는 뺀다 (a bananas peel 은 문항으로 어색하다)
      const nx = ans[tr.vs + 1]
      const head = !nounishAt(nx) && !(nx && !nx.cls && !nx.form && lex.forms.get(nx.k)?.some((e) => e.pos.includes('n')))
      // 둘째 앞말의 단서(three things egg ✗)는 바로 앞말이 명사가 아닐 때만 (many young students)
      const cue = PLURAL_CUES.has(p1) || (PLURAL_CUES.has(p2) && !isNoun(lex, ans[tr.vs - 1]))
      if (r.form === 'pl' ? cue : SINGULAR_CUES.has(p1) && head) out.push({ kind: 'sub', at: tr.vs, tok: tr.tok, w: 1 })
    } else if (tr.gp === 'agr' || tr.gp === 'tense' || tr.gp === 'form') {
      const p = ans[tr.vs - 1]
      let w = 1
      // 꾸미는 말로 굳은 -ing (about rising sea levels) 는 뺀다
      if (r.form === 'ing' && ING_MODIFIER.has(r.k) && nounishAt(ans[tr.vs + 1])) continue
      // approach to lending / to lend 처럼 to 뒤는 부정사로도 읽힌다 → to 가 전치사로 굳은 앞말 뒤에서만
      if (tr.gp === 'form' && p?.k === 'to' && !TO_ING_PREV.has(ans[tr.vs - 2]?.k ?? '')) continue
      // 원형이 명사로도 쓰이면 -ing 를 떼도 말이 된다 (started work, after work, for use) → be 뒤의 진행형일 때만
      const be = BE_FORMS.has(p?.k ?? '')
      if (r.form === 'ing' && tr.tok.cls !== 'aux' && isNoun(lex, tr.tok) && !be) continue
      // 같은 모양의 명사가 다른 단어로 따로 있어도 마찬가지다: a date for sentencing / for sentence, the art of filming / of film.
      // 뒤에 목적어가 있으면(after finish the work) 명사로는 못 읽으니 그대로 낸다
      if (r.form === 'ing' && tr.tok.cls !== 'aux' && !be && !BE_FORMS.has(ans[tr.vs - 2]?.k ?? '')) {
        const n = ans[tr.vs + 1]
        if ((!n || n.cls === 'prep' || n.cls === 'conj' || n.cls === 'modal' || n.cls === 'aux') && lex.forms.get(tr.tok.k)?.some((e) => !e.kind && e.pos.includes('n'))) continue
      }
      if (tr.tok.cls === 'aux') {
        if (tr.gp !== 'agr' || p?.cls === 'modal' || p?.k === 'to') continue
        // If I were you / If I was you 는 둘 다 쓴다
        if ((r.k === 'was' || r.k === 'were') && ans.slice(0, tr.vs).some((x) => x.k === 'if' || x.k === 'wish' || x.lem === 'wish')) continue
      } else if (tr.gp !== 'form') {
        // 동사 꼴 바꿈은 동사 자리에서만: the screws(명사) · the delayed flight · clean drinking water(꾸미는 말)는 뺀다
        if (afterModifier(lex, p) || (tr.gp === 'agr' && (!p || p.cls === 'prep' || /^\d/.test(p.k)))) continue
        // 과거 → 원형인데 주어가 여럿(we walk …)이면 문장만으로는 말이 된다 → 한글 뜻과 견주어야 하는 문항이라 덜 낸다
        if (tr.gp === 'tense' && r.form === 'past' && (['i', 'you', 'we', 'they'].includes(p?.k ?? '') || p?.form === 'pl' || (!!p && COLLECTIVE.has(lemOf(p))))) w = T.FIX_MEANING_ONLY_WEIGHT
      }
      // the team is/are · the staff at the hotel was/were 는 둘 다 받는다 (주어가 몇 낱말 앞에 있을 수 있어 다섯 낱말 앞까지 본다)
      if (tr.gp === 'agr' && ans.slice(Math.max(0, tr.vs - 5), tr.vs).some((x) => COLLECTIVE.has(lemOf(x)))) continue
      out.push({ kind: 'sub', at: tr.vs, tok: tr.tok, w })
    }
  }
  // 관사 빼기
  const nounish = nounishAt
  ans.forEach((t, i) => {
    if (!ans[i + 1]) return
    if (t.k === 'the' && theOnlyAt(ans, i)) {
      // criticize government · next day we left · last time I saw him 은 the 없이도 쓴다
      const n1 = ans[i + 1].k
      if (n1 === 'government' || ((n1 === 'last' || n1 === 'next' || n1 === 'first') && TIME_NOUNS.has(ans[i + 2]?.k ?? ''))) return
      // complained (the) most 처럼 꾸밀 말이 뒤에 없는 most 는 the 없이도 쓴다
      if (n1 === 'most' && (!ans[i + 2] || !!ans[i + 2].cls)) return
      return void out.push({ kind: 'del', at: i, w: 1.5 })
    }
    if (t.k !== 'a' && t.k !== 'an') return
    // a few · a little 은 빼도 말이 된다
    if (ans[i + 1].k === 'few' || ans[i + 1].k === 'little') return
    // 관사가 붙은 명사 덩어리의 끝 낱말(a car seat 의 seat)을 찾는다. 네 낱말 안에 없으면 판단하지 않는다
    let j = i + 1
    while (j < i + 5 && ans[j] && !nounish(ans[j])) j++
    if (j >= i + 5 || !ans[j]) return
    while (nounish(ans[j + 1]) && !ans[j + 1].form) j++
    // 그 낱말이 관사 없이도 쓰이는 말이면 (coffee, experience, correlation) a/an 을 빼도 말이 될 수 있다 → 문항으로 안 만든다
    if (ans[j].form || lex.bare.has(ans[j].k) || MASSY.has(ans[j].k) || MASSY_END.test(ans[j].k)) return
    out.push({ kind: 'del', at: i, w: 1.5 })
  })
  return out
}

/** 바꿈을 넣은 문장 */
export function applyFix(ans: Tok[], e: FixErr): Tok[] {
  const shown = ans.slice()
  if (e.kind === 'sub') shown[e.at] = e.tok!
  else if (e.kind === 'ins') shown.splice(e.at, 0, e.tok!)
  else shown.splice(e.at, 1)
  return shown
}

/**
 * 고치기 문항 하나. 약점 값(need)이 큰 지점의 바꿈을 더 자주 고른다. 만들 수 없으면 null.
 * 채점기(diffsOf)가 그 바꿈을 「굳은 차이 딱 하나」로 볼 때만 문항이 된다 — 화면의 갈래 이름 · 설명이 채점과 같아진다.
 */
export function makeFixItem(src: Src, lex: Lexicon, need: Need, rng: Rng = Math.random): Item | null {
  const ans = tokenize(src.en, lex, src.wordId)
  if (ans.length < 3) return null
  const cands: { e: FixErr; shown: Tok[]; d: Diff }[] = []
  for (const e of fixErrors(ans, lex)) {
    const shown = applyFix(ans, e)
    const diffs = diffsOf(ans, shown, align(ans, shown, lex.alt).ops, { lex })
    if (diffs.length !== 1 || !diffs[0].hard || !FIX_GPS.has(diffs[0].gp)) continue
    cands.push({ e, shown, d: diffs[0] })
  }
  if (!cands.length) return null
  const ws = cands.map((c) => (need[c.d.gp] ?? 1 / 3) * c.e.w)
  let x = rng() * ws.reduce((a, b) => a + b, 0)
  let pick = cands[cands.length - 1]
  for (const [i, c] of cands.entries()) {
    x -= ws[i]
    if (x <= 0) {
      pick = c
      break
    }
  }
  const { e, shown, d } = pick
  const r = ans[e.at]
  const fix: FixSpec = { shown, hit: [e.at], gp: d.gp, sub: d.sub, at: e.at, wrong: e.tok?.t ?? ZERO, right: e.kind === 'ins' ? ZERO : r.t, how: 'type' }
  if (e.kind === 'del') {
    // 빠진 관사: 그 뒤 낱말을 누르면 맞다. 꾸미는 말이 끼어 있으면 (a very large animal) 명사까지 받아 준다
    fix.gap = e.at
    for (let j = e.at; j < e.at + 3 && shown[j + 1] && !isNoun(lex, shown[j]); j++) fix.hit.push(j + 1)
  } else {
    fix.bad = e.at
    if (d.gp === 'art' && shown[e.at + 1]) fix.hit.push(e.at + 1)
    if (e.kind === 'ins' && e.at > 0) fix.hit.push(e.at - 1)
  }
  if (d.gp === 'art') {
    fix.how = 'pick'
    fix.options = ['a', 'an', 'the', ZERO].filter((o) => o !== fix.wrong)
  } else if (d.gp === 'prep') {
    fix.how = 'pick'
    const near = PREP_GROUPS.filter((g) => g.includes(r.k) || (!!e.tok && g.includes(e.tok.k))).flat()
    const others = shuffle([...new Set([...near, ...COMMON_PREPS])].filter((o) => PREPS.has(o) && o !== fix.wrong && o !== r.k), rng).slice(0, 2)
    fix.options = e.kind === 'ins' ? [ZERO, ...others] : shuffle([r.k, ...others], rng)
  }
  return {
    key: src.key, wordId: src.wordId, lv: 3, ko: src.ko, en: src.en.replace(/[[\]]/g, ''), ans, given: 0, chips: [], traps: [], slots: [],
    has: findGPs(ans, lex), stake: [d.gp], alts: [], fix,
  }
}

/* ---------------- 한 판 고르기 ---------------- */

export interface PracticeInput {
  /** 배운 단어의 예문 후보 (round.ts candidatesOf) */
  cands: Cand[]
  /** 목표 단어를 지금 꺼내기 좋은가 (0~1) */
  fit: (wordId: string) => number
  lex: Lexicon
  state: ComposeState
  need: Need
  goalLevels: Level[]
  rng: Rng
}

/** 한 번에 살펴볼 후보 수 (배운 단어가 많아도 판 만들기가 느려지지 않게 무작위로 덜어 낸다) */
const POOL_MAX = 800

const seenOf = (s: ComposeState) => new Set([...s.seen, ...(s.pseen ?? [])])

/** 단어마다 가장 점수 높은 문항 하나 → 점수 순으로 n 개 (같은 의미 묶음 둘까지, ok 가 막으면 건너뜀) */
function takeBest(scored: { it: Item; w: Word; s: number }[], n: number, ok: (it: Item, taken: Item[]) => boolean): Item[] {
  const best = new Map<string, { it: Item; w: Word; s: number }>()
  for (const x of scored) {
    const cur = best.get(x.w.id)
    if (!cur || x.s > cur.s) best.set(x.w.id, x)
  }
  const out: Item[] = []
  const sem = new Map<number, number>()
  for (const x of [...best.values()].sort((a, b) => b.s - a.s)) {
    if (out.length >= n) break
    if (x.w.sem !== undefined && (sem.get(x.w.sem) ?? 0) >= T.SAME_SEM_MAX) continue
    if (!ok(x.it, out)) continue
    out.push(x.it)
    if (x.w.sem !== undefined) sem.set(x.w.sem, (sem.get(x.w.sem) ?? 0) + 1)
  }
  return out
}

const baseScore = (inp: PracticeInput, c: Cand) =>
  T.W_DUE_FIT * inp.fit(c.w.id) + T.W_GOAL_WORD * (c.w.level && inp.goalLevels.includes(c.w.level) ? 1 : 0) - T.W_UNKNOWN * c.unknown + inp.rng() * T.W_JITTER

/**
 * 고치기 한 판: 약점 큰 지점부터, 같은 지점은 셋까지, 붙지 않게 섞어서.
 * focus = 한 지점만 모아 고치기 (만들기 판에서 가장 많이 틀린 지점): 그 지점을 다섯까지, 나머지는 다른 지점으로 채운다
 */
export function selectFix(input: PracticeInput, focus?: GP): RoundItem[] {
  const inp = focus && FIX_GPS.has(focus) ? { ...input, need: { ...input.need, [focus]: 1 } } : input
  const cap = (gp: GP) => (gp === focus ? T.FIX_FOCUS_N : T.FIX_SAME_GP_MAX)
  const seen = seenOf(inp.state)
  const pool = shuffle(inp.cands.filter((c) => !seen.has(c.src.key) && c.unknown <= 1 && c.len >= T.FIX_LEN[0] && c.len <= T.FIX_LEN[1]), inp.rng).slice(0, POOL_MAX)
  const scored: { it: Item; w: Word; s: number }[] = []
  for (const c of pool) {
    const it = makeFixItem(c.src, inp.lex, inp.need, inp.rng)
    // a ↔ an 은 쉬운 문항이라 점수를 깎아 뒤로 보낸다 (관사는 빼기 · the 자리가 먼저)
    if (it) scored.push({ it, w: c.w, s: T.W_NEED_MAX * (inp.need[it.fix!.gp] ?? 1 / 3) + baseScore(inp, c) - (it.fix!.sub === 'aan' ? T.FIX_AAN_PENALTY : 0) })
  }
  // 같은 지점은 cap 까지, a ↔ an 은 한 판에 하나만
  const picked = takeBest(
    scored,
    T.FIX_SIZE,
    (it, taken) => taken.filter((x) => x.fix!.gp === it.fix!.gp).length < cap(it.fix!.gp) && !(it.fix!.sub === 'aan' && taken.some((x) => x.fix!.sub === 'aan')),
  )
  // 관사는 판마다 하나 넘게: 한국어에 없어서 가장 늦게 붙는 곳이라, 약점 표집 값이 낮게 뽑힌 판에도 넣는다 (a ↔ an 보다 빼기 · the 자리 먼저)
  if (picked.length && !picked.some((x) => x.fix!.gp === 'art')) {
    const used = new Set(picked.map((x) => x.wordId))
    const aan = (x: { it: Item }) => (x.it.fix!.sub === 'aan' ? 1 : 0)
    const art = scored.filter((x) => x.it.fix!.gp === 'art' && !used.has(x.w.id)).sort((a, b) => aan(a) - aan(b) || b.s - a.s)[0]
    if (art) picked[picked.length - 1] = art.it
  }
  // 같은 지점이 붙지 않게
  const left = [...picked]
  const out: Item[] = []
  while (left.length) {
    const prev = out.at(-1)
    const i = prev ? left.findIndex((x) => x.fix!.gp !== prev.fix!.gp) : 0
    out.push(...left.splice(i < 0 ? 0 : i, 1))
  }
  return out.map((it) => ({ ...it, kind: 'new' as const, mode: 'fix' as const }))
}

/** 듣고 쓰기에서 놓치기 쉬운 지점 (약하게 읽는 말) */
export const WEAK_SOUND_GPS: GP[] = ['art', 'prep', 'num', 'agr', 'tense']

/**
 * 받아쓰기로 내기에 공평한 문장인가: 숫자(2009 · 25th — 어떻게 적을지 갈린다)와 이름(Tom · Geneva — 철자를 알 길이 없다)이 든 문장은 뺀다.
 * 요일 · 달 · I'm 같은 줄임말 · English · Korean 은 둔다.
 */
const CAP_OK = /^((mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|march|april|may|june|july|august|september|october|november|december|english|korean)$/
export const dictFair = (ans: Tok[]): boolean => !ans.some((t) => /\d/.test(t.k) || (/^[A-Z]/.test(t.t) && t.k !== 'i' && !t.k.startsWith("i'") && !CAP_OK.test(t.k)))

/** 듣고 쓰기 띠: 기록의 띠 ± shift (시작 창의 「짧게 · 길게」) */
export function dictBand(st: ComposeState, shift: -1 | 0 | 1 = 0): number {
  return Math.max(0, Math.min(T.DICT_BANDS.length - 1, (st.px?.dict?.band ?? T.DICT_START_BAND) + shift))
}

/** 듣고 쓰기 한 판: 그 띠 길이의 문장 가운데 약하게 읽는 말이 든 것부터. 모르는 말이 없는 문장만 (모자라면 하나까지) */
export function selectDict(inp: PracticeInput, band: number): RoundItem[] {
  const seen = seenOf(inp.state)
  const fresh = inp.cands.filter((c) => !seen.has(c.src.key))
  let [lo, hi] = T.DICT_BANDS[band]
  let pool: Cand[] = []
  for (let k = 0; k < 3; k++) {
    for (const maxUnknown of [0, 1]) {
      pool = fresh.filter((c) => c.len >= lo && c.len <= hi && c.unknown <= maxUnknown)
      if (pool.length >= T.DICT_SIZE * 2) break
    }
    if (pool.length >= T.DICT_SIZE * 2) break
    lo -= 1
    hi += 1
  }
  const scored: { it: Item; w: Word; s: number }[] = []
  for (const c of shuffle(pool, inp.rng).slice(0, POOL_MAX)) {
    const it = makeItem(c.src, 5, inp.lex, inp.need, inp.rng)
    if (!it || !dictFair(it.ans)) continue
    const weak = it.has.filter((g) => WEAK_SOUND_GPS.includes(g))
    const needMean = weak.length ? weak.reduce((a, g) => a + (inp.need[g] ?? 1 / 3), 0) / weak.length : 0
    it.stake = it.stake.filter((g) => g !== 'order' && g !== 'subj')
    scored.push({ it, w: c.w, s: T.W_NEED_MAX * needMean + 0.1 * Math.min(weak.length, 4) + baseScore(inp, c) })
  }
  return takeBest(scored, T.DICT_SIZE, () => true).map((it) => ({ ...it, kind: 'new' as const, mode: 'dict' as const, band }))
}

/* ---------------- 빠르게 다시 ---------------- */

/** 빠르기 단 (없으면 처음 단) */
export const fastBand = (st: ComposeState): number => Math.max(0, Math.min(T.FAST_FACTORS.length - 1, st.px?.fast?.band ?? T.FAST_START_BAND))

/** 시간 한도(ms): (바탕 + 조각마다) × 빠르기 단 */
export const fastLimit = (chips: number, band: number): number => Math.round((T.FAST_BASE_MS + T.FAST_EACH_MS * chips) * T.FAST_FACTORS[band])

export interface FastInput {
  /** KV composeLog (시간 순) */
  log: ComposeLogRow[]
  cands: Cand[]
  lex: Lexicon
  band: number
  now: number
  rng: Rng
}

/**
 * 빠르게 다시 한 판: 만들기에서 **마지막으로 풀었을 때 맞힌** 문장(힌트 없이, 30분 넘게 지남)을 다 놓기 꼴로.
 * 새로 배우는 것이 없어야 하는 연습이라 함정 조각도, 처음 보는 문장도 없다.
 * - 빠르게 놓아 본 지 가장 오래된 문장부터 절반, 나머지는 무작위 (같은 단어는 한 판에 한 번)
 * - 맞힌 문장이 FAST_MIN 개 밑이면 빈 판 (have = 지금 쌓인 수)
 */
export function selectFast(inp: FastInput): { items: RoundItem[]; have: number } {
  const lastMake = new Map<string, ComposeLogRow>()
  const lastFast = new Map<string, ComposeLogRow>()
  for (const r of inp.log) {
    if (r.m === 'fast') lastFast.set(r.key, r)
    else if (!r.m) lastMake.set(r.key, r)
  }
  const byKey = new Map(inp.cands.map((c) => [c.src.key, c]))
  const pool = [...lastMake.values()].filter((r) => (r.res === 'ok' || r.res === 'soft') && !r.hint && r.at <= inp.now - T.FAST_GAP_MS && byKey.has(r.key))
  if (pool.length < T.FAST_MIN) return { items: [], have: pool.length }
  const touched = (r: ComposeLogRow) => lastFast.get(r.key)?.at ?? 0
  const sorted = [...pool].sort((a, b) => touched(a) - touched(b) || a.at - b.at)
  const half = Math.ceil(T.FAST_SIZE / 2)
  const order = [...sorted.slice(0, half), ...shuffle(sorted.slice(half), inp.rng)]
  const items: RoundItem[] = []
  const words = new Set<string>()
  for (const r of order) {
    if (items.length >= T.FAST_SIZE) break
    const c = byKey.get(r.key)!
    if (words.has(c.w.id)) continue
    const it = makeItem(c.src, 2, inp.lex, {}, inp.rng)
    if (!it) continue
    words.add(c.w.id)
    const prev = lastFast.get(r.key)
    items.push({ ...it, kind: 'new', mode: 'fast', band: inp.band, limitMs: fastLimit(it.chips.length, inp.band), ...(prev ? { prevMs: prev.ms } : {}) })
  }
  return { items: shuffle(items, inp.rng), have: pool.length }
}

/* ---------------- 기록 ---------------- */

export const freshPractice = (mode: Mode): PracticeRec => ({ band: mode === 'dict' ? T.DICT_START_BAND : mode === 'fast' ? T.FAST_START_BAND : 0, recent: [], pace: [], n: 0, rounds: 0 })

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN)

export interface PracticeAnswer {
  res: Res | 'self'
  diffs: Pick<Diff, 'gp' | 'hard'>[]
  ms: number
  hint?: boolean
  /** 빠르게 다시: 시간 한도를 넘김 */
  over?: boolean
}

/**
 * 연습 꼴 문항 하나를 풀고 상태를 고친다 (단 · 상자 · 하루 판 수는 그대로).
 * - 힌트 · self 는 결과 목록과 약점 셈에서 뺀다
 * - 고치기: 만들기의 약점 모델(state.gp)에 절반 무게로 넣는다 — 틀린 곳을 알아보는 것도 그 지점의 힘이라
 * - 듣고 쓰기: 따로 둔 놓친 비율(px.dict.gp)에만 넣는다. 그 띠 문장(band 가 같음)을 잘 맞히면 띠가 오른다
 * - 빠르게 다시: 약점 셈에 안 넣는다 (다 아는 문장이라 정보가 없다). 점수 = 한도 안에 맞힘 1 · 맞혔지만 넘김 0.5 · 틀림 0,
 *   잘하면 빠르기 단이 한 칸 빡빡해진다. 최근 문장 목록(pseen)에도 안 넣는다 — 같은 문장을 되풀이하는 연습이라
 */
export function recordPractice(s: ComposeState, item: Pick<RoundItem, 'key' | 'stake' | 'band'>, mode: Mode, a: PracticeAnswer, now: number, today: string): ComposeState {
  const cur = s.px?.[mode] ?? freshPractice(mode)
  const rec: PracticeRec = { ...cur, n: cur.n + 1, d: today }
  if (!a.hint) rec.pace = [...rec.pace, a.ms].slice(-T.PACE_N)
  let gp = s.gp
  if (!a.hint && a.res !== 'self') {
    const good = a.res === 'ok' || a.res === 'soft'
    rec.recent = [...rec.recent, mode === 'fast' ? (good ? (a.over ? 0.5 : 1) : 0) : scoreOf(a.res)].slice(-T.DICT_UP_N)
    if (mode === 'fix') gp = updateGp(s.gp, item.stake, a.diffs, now, T.FIX_WEIGHT)
    else {
      if (mode === 'dict') rec.gp = updateGp(rec.gp ?? {}, item.stake, a.diffs, now)
      const top = (mode === 'dict' ? T.DICT_BANDS.length : T.FAST_FACTORS.length) - 1
      if (item.band === undefined || item.band === rec.band) {
        const last = rec.recent.slice(-T.DICT_DOWN_N)
        if (rec.recent.length >= T.DICT_UP_N && avg(rec.recent) >= T.DICT_UP_AVG && rec.band < top) {
          rec.band++
          rec.recent = []
        } else if (last.length >= T.DICT_DOWN_N && avg(last) < T.DICT_DOWN_AVG && rec.band > 0) {
          rec.band--
          rec.recent = []
        }
      }
    }
  }
  const pseen = mode === 'fast' ? (s.pseen ?? []) : [...(s.pseen ?? []).filter((k) => k !== item.key), item.key].slice(-T.PSEEN_MAX)
  return { ...s, gp, px: { ...(s.px ?? {}), [mode]: rec }, pseen }
}

/** 한 판 끝: 판 수만 올린다 */
export function finishPractice(s: ComposeState, mode: Mode, today: string): ComposeState {
  const cur = s.px?.[mode] ?? freshPractice(mode)
  return { ...s, px: { ...(s.px ?? {}), [mode]: { ...cur, rounds: cur.rounds + 1, d: today } } }
}

/** 한 판 걸릴 어림(분): 내 걸린 시간 가운데값 (기록이 없으면 어림 값) */
export function practiceMinutes(st: ComposeState, mode: Mode): number {
  const m = median(st.px?.[mode]?.pace ?? [])
  const each = Number.isFinite(m) ? m / 1000 : T.PRACTICE_GUESS_SEC[mode]
  return Math.max(1, Math.round((each * (mode === 'dict' ? T.DICT_SIZE : mode === 'fast' ? T.FAST_SIZE : T.FIX_SIZE)) / 60))
}
