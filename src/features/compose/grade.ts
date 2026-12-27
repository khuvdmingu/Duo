import { acceptTyped } from '@/srs/grading'
import { sameSound } from '@/data/homophones'
import { classifySpelling, type SpellKind } from '@/srs/mistakes'
import type { Item, Slot } from './items'
import { numEither, prepSame, ZERO } from './items'
import { matchNumbers } from './numbers'
import { swapPhrases } from './phraseSame'
import { isPlaceSpot } from './prepSpot'
import { sameHere, synWrongHere, WEEKDAY } from './sameHere'
import { causeVerb, helpTo, looseForms, otherWord, realWord, relSwap, sameFunc, senseVerb, synonym, thatFine, toIngBoth, uncount, whoFine } from './wordDiff'
import { agrEither, aOrAn, DETERMINERS, DIRECT_VERBS, isInfinitiveTo, keyOf, LIGHT_VERBS, theFineAt, theOnlyAt, tokenize, verbEither, verbSpot, type GP, type Lexicon, type Tok } from './tokens'

/*
 * 채점과 틀린 곳 나누기 (12/11, 문서 4·5장). 순수 함수.
 * 결과: ok(정답·받아 주는 어순) · soft(무른 차이만) · near(굳은 차이 하나 + 목표 단어 맞음) · miss
 */

export type Res = 'ok' | 'soft' | 'near' | 'miss'

/** 차이 하나: gp = 지점, sub = 갈래(labels.ts 의 키), hard = 굳은 차이, ri/ai = 정답·내 답 토큰 자리 */
export interface Diff {
  gp: GP
  sub: string
  hard: boolean
  ri?: number
  ai?: number
  want?: string
  got?: string
  /** 목표 단어 철자를 틀렸을 때의 종류 (오답노트 classifySpelling) */
  spell?: SpellKind
  /** 곳을 말하는 자리의 전치사를 바꿔 씀: 두 전치사의 그림을 보여 준다 */
  scene?: true
}

export interface Graded {
  res: Res
  diffs: Diff[]
  /** 받아 주는 다른 어순으로 맞음 (정답 어순도 같이 보여 준다) */
  alt?: true
}

/* ---------------- 낱말 견주기 ---------------- */

const NUM_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty']

/** 견줄 때만: é 처럼 폰 자판으로 치기 어려운 글자는 e 로 (12/27: 예문의 café 38곳에서 cafe 라고 쓰면 철자가 틀렸다고 했다) */
const plainLetters = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** 견줄 때만: 하이픈을 지운다 (well-known ↔ wellknown). 글자가 든 말은 점도 (p.m. ↔ pm, U.S. ↔ US) */
const compactKey = (s: string) => {
  const x = plainLetters(s).replace(/[-‐–]/g, '')
  // 1.5kg 의 점은 소수점이다: 15kg 과 같다고 했다 (12/27)
  return x === 'ok' ? 'okay' : /[a-z]/.test(x) ? x.replace(/\.(?!\d)|(?<!\d)\./g, '') : x
}

/**
 * 낱말 같음 (문서 4.3): 키 · 영·미 철자 · 하이픈 · 1~20 숫자와 글자.
 * 영·미 철자는 Lexicon.alt (확인한 짝 표)로만 본다 (12/20 K1: spellingVariants 로 보던 때는 four·sence·faling 을 맞았다고 했다)
 */
export function sameTok(a: string, b: string, alt?: Lexicon['alt']): boolean {
  if (a === b) return true
  if (compactKey(a) === compactKey(b)) return true
  if (alt?.get(a)?.has(b)) return true
  if (WARDS.test(a) && WARDS.test(b) && a.replace(/s$/, '') === b.replace(/s$/, '')) return true
  const na = /^\d+$/.test(a) ? NUM_WORDS[+a] : a
  const nb = /^\d+$/.test(b) ? NUM_WORDS[+b] : b
  return !!na && na === nb
}

/** toward 와 towards 는 같은 말 */
const WARDS = /^(to|after|back|for|up|down|in|out)wards?$/

/** 편집 거리 (글자) */
export function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

/** 철자가 가까움: 5글자 이하는 편집 거리 1, 그보다 길면 2 */
export function closeSpelling(a: string, b: string): boolean {
  if (a === b || a.length < 2 || b.length < 2) return false
  // 1995 자리의 1996 은 철자가 아니라 수가 틀린 것이다 (12/27)
  if (/\d/.test(a) || /\d/.test(b)) return false
  const e = editDistance(a, b)
  return e <= (Math.max(a.length, b.length) <= 5 ? 1 : 2)
}

const sameLemma = (r: Tok, a: Tok) => (!!r.w && r.w === a.w) || (!!r.lem && r.lem === a.lem)

/**
 * 정답 R[ri] 와 내 답 a 가 한 낱말의 다른 꼴이면 그 꼴로 읽은 둘, 아니면 null (12/27).
 * found(설립하다 / find 의 과거형), left, saw 처럼 한 모양이 두 낱말에 걸리면 토큰에는 앞의 낱말만 적혀 있어서
 * She found ↔ She find 를 「다른 낱말」이라고 했다. 내 답은 정답 쪽 낱말로 읽고, 정답은 지난 일 꼴로만 다시 읽는다
 * (목표 단어는 이미 그 단어로 읽었고, a saw 처럼 이름말 자리면 두지 않는다)
 */
/** 목적어로 -ing 를 데려오는 동사 (enjoy reading 의 reading 은 단어장에 이름말로도 있다) */
const ING_OBJ = /^(enjoy|stop|finish|keep|mind|avoid|suggest|practice|practise|start|begin|like|love|hate|prefer|continue|consider|quit|go|spend)$/

function sameWord(R: Tok[], ri: number, a: Tok, forms?: Lexicon['forms']): [Tok, Tok] | null {
  const r = R[ri]
  if (sameLemma(r, a)) return [r, a]
  // like 는 전치사로도 쓰여 단어장을 찾지 않는다: She likes ↔ She like 를 철자 실수로 보아 넘겼다 (12/27)
  if (r.w && !r.cls && a.cls === 'prep' && a.k === r.lem) return [r, { t: a.t, k: a.k, w: r.w, lem: r.lem }]
  if (a.w && !a.cls && r.cls === 'prep' && r.k === a.lem) return [{ ...r, cls: undefined, w: a.w, lem: a.lem }, a]
  const loose = looseForms(R, ri, a)
  if (loose) return loose
  if (!forms || r.cls || a.cls || !r.w || !a.w) return null
  const as = (t: Tok, e: { id: string; lemma: string; kind?: Tok['form'] }): Tok => ({ ...t, w: e.id, lem: e.lemma, form: e.kind })
  const mine = forms.get(a.k)?.find((e) => e.id === r.w || e.lemma === r.lem)
  if (mine) return [r, as(a, mine)]
  const prev = R[ri - 1]
  if (r.target || prev?.cls === 'art' || (prev && DETERMINERS.has(prev.k))) return null
  for (const e of forms.get(r.k) ?? []) {
    // with moving 자리의 with move: moving 은 단어장에 형용사로도 있다
    if (e.kind !== 'past' && e.kind !== 'pp' && !(e.kind === 'ing' && (prev?.cls === 'prep' || ING_OBJ.test(prev?.lem ?? '')))) continue
    const it = forms.get(a.k)?.find((x) => x.id === e.id || x.lemma === e.lemma)
    if (it) return [as(r, e), as(a, it)]
  }
  return null
}

/* ---------------- 정렬 (문서 5.1) ---------------- */

export type Op =
  | { op: 'same'; ri: number; ai: number }
  | { op: 'sub'; ri: number; ai: number }
  | { op: 'del'; ri: number }
  | { op: 'ins'; ai: number }
  /** near = 이웃한 두 낱말의 차례만 바뀜 (saw only ↔ only saw) */
  | { op: 'move'; ri: number; ai: number; near?: true }

function subCost(R: Tok[], ri: number, a: Tok, lex?: Pick<Lexicon, 'alt' | 'forms'>): number {
  const r = R[ri]
  if (sameTok(r.k, a.k, lex?.alt)) return 0
  if (sameWord(R, ri, a, lex?.forms)) return 0.5
  if (r.cls && r.cls === a.cls && (r.cls === 'art' || r.cls === 'prep')) return 0.5
  if (closeSpelling(r.k, a.k)) return 0.5
  return 1
}

/** 토큰 단위 편집 거리로 맞추고, 빠뜨림과 더함의 키가 같으면 옮김 하나로 합친다. lex = 받아 줄 다른 철자(alt)와 꼴 표(forms) */
export function align(R: Tok[], A: Tok[], lex?: Pick<Lexicon, 'alt' | 'forms'>): { ops: Op[]; cost: number } {
  const alt = lex?.alt
  const n = R.length
  const m = A.length
  const d: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0))
  for (let i = 1; i <= n; i++) d[i][0] = i
  for (let j = 1; j <= m; j++) d[0][j] = j
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + subCost(R, i - 1, A[j - 1], lex))
  const ops: Op[] = []
  let i = n
  let j = m
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + subCost(R, i - 1, A[j - 1], lex)) {
      ops.push(sameTok(R[i - 1].k, A[j - 1].k, alt) ? { op: 'same', ri: i - 1, ai: j - 1 } : { op: 'sub', ri: i - 1, ai: j - 1 })
      i--
      j--
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      ops.push({ op: 'del', ri: i - 1 })
      i--
    } else {
      ops.push({ op: 'ins', ai: j - 1 })
      j--
    }
  }
  ops.reverse()
  // 옮김: 빠뜨린 토큰과 더한 토큰의 키가 같으면 하나로
  const out: Op[] = []
  const usedIns = new Set<number>()
  for (const o of ops) {
    if (o.op !== 'del') continue
    const k = ops.find((x) => x.op === 'ins' && !usedIns.has(x.ai) && sameTok(A[x.ai].k, R[o.ri].k, alt)) as { op: 'ins'; ai: number } | undefined
    if (k) {
      usedIns.add(k.ai)
      ;(o as Op & { mv?: number }).mv = k.ai
    }
  }
  // 관사는 혼자 자리를 옮기지 않는다: 한 곳에 더하고 다른 곳에서 빠뜨린 the 는 어순이 아니라 관사 둘이다 (12/27). 뒤의 이름말이 같이 옮겨 갔을 때만 어순으로 본다
  for (const o of ops) {
    const mv = (o as Op & { mv?: number }).mv
    if (o.op !== 'del' || mv === undefined || R[o.ri].cls !== 'art') continue
    if (ops.some((p) => p.op === 'del' && p.ri > o.ri && p.ri <= o.ri + 2 && (p as Op & { mv?: number }).mv !== undefined)) continue
    delete (o as Op & { mv?: number }).mv
    usedIns.delete(mv)
  }
  for (let x = 0; x < ops.length; x++) {
    const o = ops[x]
    const nx = ops[x + 1]
    // 이웃한 두 낱말의 차례만 바뀐 것은 「다른 낱말」 둘이 아니라 어순 하나다 (12/27)
    if (o.op === 'sub' && nx?.op === 'sub' && nx.ri === o.ri + 1 && nx.ai === o.ai + 1 && sameTok(R[o.ri].k, A[nx.ai].k, alt) && sameTok(R[nx.ri].k, A[o.ai].k, alt)) {
      out.push({ op: 'move', ri: o.ri, ai: nx.ai, near: true }, { op: 'same', ri: nx.ri, ai: o.ai })
      x++
      continue
    }
    if (o.op === 'ins' && usedIns.has(o.ai)) continue
    const mv = (o as Op & { mv?: number }).mv
    if (o.op === 'del' && mv !== undefined) out.push({ op: 'move', ri: o.ri, ai: mv })
    else out.push(o)
  }
  return { ops: out, cost: d[n][m] }
}

/* ---------------- 차이 → 문법 지점 (문서 5.2) ---------------- */

const AGR_PAIRS = [['is', 'are'], ['am', 'are'], ['am', 'is'], ['was', 'were'], ['has', 'have'], ['do', 'does']]
const isAgrPair = (x: string, y: string) => AGR_PAIRS.some(([p, q]) => (x === p && y === q) || (x === q && y === p))
const tensed = (t: Tok) => t.form === 'past' || t.form === 'pp' || t.form === 'ing'
/** do, can, will 뒤인가 (사이에 주어나 not, always 가 끼어도: Did you go, can always help) */
const BEFORE_BASE = /^(do|does|did)(n't)?$|^(ca|wo|sha|could|would|should|might|must)n't$|^cannot$/
const BETWEEN = /^(not|never|always|really|also|just|even|still|only|ever|often|usually|easily|quickly)$/
/** 동사를 원래 꼴로 쓰는 자리인가 (12/27): didn't went, can works, to goes 는 시제나 수가 아니라 이 규칙을 놓친 것이다 */
function baseSpot(R: Tok[], ri: number, lex: Lexicon): boolean {
  const r = R[ri]
  if (r.form || (r.cls && !/^(be|have|do)$/.test(r.k))) return false
  if (isInfinitiveTo(R, ri - 1, lex)) return true
  for (let j = ri - 1; j >= Math.max(0, ri - 3); j--) {
    if (R[j].cls === 'modal' || BEFORE_BASE.test(R[j].k)) return true
    if (R[j].cls !== 'pron' && !BETWEEN.test(R[j].k)) break
  }
  // What does this strange symbol mean? : 물음에서는 주어가 길어도 do, can 뒤의 원래 꼴이다
  for (let j = ri - 1; j >= Math.max(0, ri - 9); j--) {
    const t = R[j]
    if (t.cls === 'modal' || BEFORE_BASE.test(t.k)) return j === 0 || /^(what|where|when|why|how|who|which|whom)$/.test(R[j - 1].k) || R[j - 1].cls === 'conj' || !!R[j - 1].comma
    if (t.cls === 'aux' || t.cls === 'conj' || t.comma || t.form === 'past' || t.form === '3sg') return false
  }
  return false
}
/** The scientists study birds 의 study 자리에 쓴 studies: 복수 이름말 뒤라 토큰에는 복수로 적히지만, 정답이 동사인 자리다 (12/27) */
function asVerb(R: Tok[], ri: number, a: Tok, lex: Lexicon): Tok {
  if (a.form !== 'pl' || R[ri].form) return a
  // 정답에서 복수 이름말 바로 뒤에 온 동사 (Many graduates struggle). sports car 같은 말은 빼고
  const p = R[ri - 1]
  if (p?.form === 'pl' && !p.comma && !/^(sports|savings|sales|goods|clothes|arms|customs|communications|systems)$/.test(p.k) && lex.pos.get(R[ri].w ?? '')?.includes('v')) return { ...a, form: '3sg' }
  const toks = R.map((t, j): Tok => (j === ri ? { ...a, comma: t.comma } : j === ri - 1 && t.form === 'pl' ? { ...t, form: undefined } : t))
  return verbSpot(toks, ri, lex) ? { ...a, form: '3sg' } : a
}
/** 이름말의 -s 차이인가 (is walking ↔ is walks 는 동사 꼴이 다른 것이다) */
const numDiff = (r: Tok, a: Tok) => !tensed(r) && !tensed(a) && (r.form === 'pl' || a.form === 'pl')
/** 지금 일의 -s 차이인가. 한쪽이라도 지난 일이나 -ing 꼴이면(went ↔ goes) 수가 아니라 때가 다른 것이다 (12/27) */
const agrDiff = (r: Tok, a: Tok) => !tensed(r) && !tensed(a) && (r.form === '3sg' || a.form === '3sg' || isAgrPair(r.k, a.k))

/** 부사로도 쓰여 전치사 표에는 없는 말 (centred around, along the river) */
const PREP_LIKE = /^(around|along|inside|outside|near|beside|past|within|upon|beyond|toward|towards|across|onto|beneath|underneath|throughout)$/

export interface ClassifyCtx {
  lex: Lexicon
  colloc?: boolean
  /** 듣고 쓰기: 들은 전치사를 그대로 써야 하니 뜻이 같은 전치사도 틀린 것으로 본다 */
  heard?: boolean
  /** 한국어 뜻 (「들」이 있으면 복수를 알려 준 것이다) */
  ko?: string
}

function classifySub(R: Tok[], A: Tok[], ri: number, ai: number, ctx: ClassifyCtx): Diff {
  const same = sameWord(R, ri, A[ai], ctx.lex.forms)
  const [r, a] = same ? [same[0], asVerb(R, ri, same[1], ctx.lex)] : [R[ri], A[ai]]
  const base = { ri, ai, want: r.t, got: a.t }
  const fine = ctx.heard ? null : sameHere(R, ri, A, ai, ctx.lex, ctx.ko)
  // 연어의 첫 동사(give a speech)는 아래의 동사 고르기가 본다
  if (fine && !(ctx.colloc && LIGHT_VERBS.has(r.lem ?? r.k) && LIGHT_VERBS.has(a.lem ?? a.k))) return { ...fine, hard: false, ...base }
  if (r.cls === 'art' && a.cls === 'art') {
    const an = (x: string) => x === 'a' || x === 'an'
    if (an(r.k) && an(a.k)) return { gp: 'art', sub: 'aan', hard: true, ...base }
    // the 만 되는 자리는 정답이 the 일 때만 (a world champion 의 world 는 꾸미는 말)
    const only = r.k === 'the' && theOnlyAt(R, ri)
    // the 자리에 a 를 쓴 것은 되지만, a equivalent 는 a/an 이 틀렸다
    if (!only && an(a.k) && A[ai + 1] && aOrAn(A[ai + 1].k) !== a.k) return { gp: 'art', sub: 'aan', hard: true, ...base }
    return { gp: 'art', sub: only ? 'theonly' : r.k === 'the' ? 'the' : 'a', hard: only, ...base }
  }
  if ((r.cls === 'prep' && (a.cls === 'prep' || PREP_LIKE.test(a.k))) || (a.cls === 'prep' && PREP_LIKE.test(r.k))) {
    const same = !ctx.heard && !isInfinitiveTo(R, ri, ctx.lex) && prepSame(R, ri, a.k, ctx.lex)
    return { gp: 'prep', sub: same ? 'either' : 'swap', hard: !same, ...(!same && isPlaceSpot(R, ri) ? { scene: true as const } : {}), ...base }
  }
  if (same) {
    if ((a.form !== 'ing' && baseSpot(R, ri, ctx.lex)) || (a.form && a.form !== 'pl' && causeVerb(R, ri, ctx.lex))) return { gp: 'form', sub: 'base', hard: true, ...base }
    // 방향: 정답이 여럿인데 -s 를 뺌 = pl, 정답이 하나인데 -s 를 붙임 = sg (옛 기록의 num.pl 은 둘이 섞여 있음)
    if (numDiff(r, a)) {
      if (a.form === 'pl' && uncount(r)) return { gp: 'num', sub: 'mass', hard: true, ...base }
      const Rn = r === R[ri] ? R : R.map((t, j) => (j === ri ? r : t))
      const same = !ctx.heard && numEither(Rn, ri, ctx.lex, ctx.ko)
      return { gp: 'num', sub: same ? 'either' : r.form === 'pl' ? 'pl' : 'sg', hard: !same, ...base }
    }
    if (agrDiff(r, a)) {
      const same = !ctx.heard && agrEither(R, ri)
      return { gp: 'agr', sub: same ? 'either' : 'agr', hard: !same, ...base }
    }
    if (r.form === 'comp' || a.form === 'comp') return { gp: 'word', sub: 'comp', hard: true, ...base }
    // heard the band play / playing
    if (!ctx.heard && ((r.form === 'ing' && !a.form) || (!r.form && a.form === 'ing')) && senseVerb(R, ri, ctx.lex)) return { gp: 'form', sub: 'either', hard: false, ...base }
    if (((r.form === 'ing') !== (a.form === 'ing') || (/^(being|having|doing)$/.test(r.k) && r.lem === a.k)) && (R[ri - 1]?.cls === 'prep' || A[ai - 1]?.cls === 'prep' || (r.form === 'ing' && ING_OBJ.test(R[ri - 1]?.lem ?? ''))))
      return { gp: 'form', sub: 'to', hard: true, ...base }
    return { gp: 'tense', sub: 'form', hard: true, ...base }
  }
  if (ctx.colloc && LIGHT_VERBS.has(r.lem ?? r.k) && LIGHT_VERBS.has(a.lem ?? a.k)) {
    const same = ri === 0 && verbEither(R, a.lem ?? a.k)
    return { gp: 'verb', sub: same ? 'either' : 'light', hard: !same, ...base }
  }
  const rel = relSwap(R, ri, a, ctx.lex)
  if (rel) return { gp: 'word', sub: rel.ok && !ctx.heard ? 'relok' : 'rel', hard: !rel.ok || !!ctx.heard, ...base }
  if (!ctx.heard && sameFunc(r, a, R[ri + 1])) return { gp: 'word', sub: 'syn', hard: false, ...base }
  const other = otherWord(r, a, ctx.lex)
  if (other) return { ...other, hard: true, ...base }
  // hardly 자리의 barely 처럼 뜻이 통하는 다른 말을 철자 실수보다 먼저 본다
  const syn = ctx.heard || synWrongHere(R, ri, a, ctx.lex) ? null : synonym(r, a, ctx.lex)
  if (syn) return syn.same ? { gp: 'word', sub: 'syn', hard: false, ...base } : numDiff(r, a) ? { gp: 'num', sub: r.form === 'pl' ? 'pl' : 'sg', hard: true, ...base } : { gp: 'tense', sub: 'form', hard: true, ...base }
  // their 자리의 there. 목표 단어는 아래에서 철자로 적는다
  if (!r.target && !/\d/.test(r.k + a.k) && sameSound(r.k, a.k)) return { gp: 'word', sub: 'sound', hard: true, ...base }
  if (closeSpelling(r.k, a.k)) {
    // 다른 낱말이 된 것(another 자리의 other, from 자리의 form)은 철자만 틀린 것으로 넘기지 않는다. 목표 단어는 오답노트가 철자로 적게 둔다
    if (!r.target && realWord(a, ctx.lex)) return { gp: 'word', sub: 'slip', hard: true, ...base }
    return { gp: 'spell', sub: 'spell', hard: !!r.target, spell: classifySpelling(a.k, r.k), ...base }
  }
  // be, have 와 다른 동사(is ↔ equals)는 시제가 아니라 다른 낱말이다
  if ((!r.cls || r.cls === 'aux') && (!a.cls || a.cls === 'aux') && !(r.cls && a.cls)) return { gp: 'word', sub: 'word', hard: true, ...base }
  if (r.cls === 'aux' || r.cls === 'modal' || a.cls === 'aux' || a.cls === 'modal') return { gp: 'tense', sub: 'form', hard: true, ...base }
  return { gp: 'etc', sub: 'etc', hard: true, ...base }
}

/** all (of) our books 의 of */
const ofFine = (T: Tok[], i: number, ctx: ClassifyCtx) =>
  !ctx.heard && T[i].k === 'of' && /^(all|both|half)$/.test(T[i - 1]?.k ?? '') && (T[i + 1]?.k === 'the' || /^(my|your|his|her|its|our|their|these|those)$/.test(T[i + 1]?.k ?? ''))

const isLyAdv = (lex: Lexicon) => (t: Tok) => /ly$/.test(t.k) && !t.cls && !/^(really|hardly|nearly|barely|only|early|likely|friendly|lovely|daily|weekly)$/.test(t.k) && (!t.w || !!lex.pos.get(t.w)?.includes('adv'))
const isVerbTok = (lex: Lexicon) => (t: Tok) => !t.cls && t.lem !== 'be' && (t.form === 'past' || t.form === '3sg' || (!t.form && !!lex.pos.get(t.w ?? '')?.includes('v')))
/** 순서를 바꿔도 되는 두 낱말인가: grew quickly ↔ quickly grew, not to ↔ to not */
function orderFine(R: Tok[], ri: number, lex: Lexicon): boolean {
  const [x, y, z] = [R[ri], R[ri + 1], R[ri + 2]]
  if (!y) return false
  if ((x.k === 'not' && y.k === 'to') || (x.k === 'to' && y.k === 'not')) return true
  const [ly, verb] = [isLyAdv(lex), isVerbTok(lex)]
  // only has basic features ↔ has only basic features
  if ((x.k === 'only' && (verb(y) || y.k === 'has' || y.k === 'have')) || (y.k === 'only' && (verb(x) || x.k === 'has' || x.k === 'have'))) return true
  // by carefully listening to ↔ by listening carefully to. extremely interesting 처럼 꾸미는 말의 정도를 말하는 것은 아니다
  const ing = (t: Tok) => t.form === 'ing' && !lex.pos.get(t.w ?? '')?.includes('adj')
  const how = (t: Tok) => ly(t) && !/^(extremely|highly|completely|totally|increasingly|fairly|particularly|especially|incredibly|absolutely|slightly)$/.test(t.k)
  if ((ing(x) && !x.comma && how(y)) || (how(x) && ing(y) && (!z || !!y.comma || z.cls === 'prep' || z.cls === 'conj'))) return true
  if (verb(x) && !x.comma && ly(y)) return true
  // quickly closed the door 는 목적어 앞에 부사를 끼울 수 없다
  return ly(x) && verb(y) && (!z || !!y.comma || z.cls === 'prep' || z.cls === 'conj')
}

/** welcomed her warmly ↔ warmly welcomed her: 절 끝의 -ly 말은 동사 바로 앞에도 온다 */
function lyFine(R: Tok[], ri: number, A: Tok[], ai: number, lex: Lexicon): boolean {
  const [ly, verb] = [isLyAdv(lex), isVerbTok(lex)]
  const last = (T: Tok[], i: number) => !T[i + 1] || !!T[i].comma || T[i + 1].cls === 'conj'
  const front = (T: Tok[], i: number) => !!T[i + 1] && verb(T[i + 1])
  return ly(R[ri]) && ((last(R, ri) && front(A, ai)) || (front(R, ri) && last(A, ai)))
}

function classifyDel(R: Tok[], ri: number, ctx: ClassifyCtx): Diff {
  const r = R[ri]
  const base = { ri, want: r.t }
  // (The) police arrested …
  if (r.k === 'the' && !ctx.heard && R[ri + 1]?.k === 'police' && !R[ri + 2]?.k.match(/^(officer|station|car|chief)s?$/)) return { gp: 'art', sub: 'police', hard: false, ...base }
  if (r.cls === 'art') return { gp: 'art', sub: 'drop', hard: true, ...base }
  // every (single) day
  if (r.k === 'single' && !ctx.heard && !r.target && R[ri - 1]?.k === 'every') return { gp: 'word', sub: 'syn', hard: false, ...base }
  if (r.k === 'to' && !ctx.heard && helpTo(R, ri, ctx.lex)) return { gp: 'form', sub: 'either', hard: false, ...base }
  if (r.k === 'to' && isInfinitiveTo(R, ri, ctx.lex)) return { gp: 'form', sub: 'to', hard: true, ...base }
  if (!ctx.heard && (r.k === 'that' ? thatFine(R, ri, ctx.lex) : whoFine(R, ri, ctx.lex))) return { gp: 'word', sub: 'that', hard: false, ...base }
  if (ofFine(R, ri, ctx)) return { gp: 'prep', sub: 'either', hard: false, ...base }
  // the people (who) live here: 주어 자리의 who 는 뺄 수 없다
  if (/^(who|which|that)$/.test(r.k) && ri > 0 && !R[ri - 1].cls && R[ri + 1] && (R[ri + 1].cls === 'aux' || R[ri + 1].cls === 'modal' || /^(past|3sg)$/.test(R[ri + 1].form ?? '') || (!R[ri + 1].cls && !R[ri + 1].form && (R[ri - 1].form === 'pl' || /^(people|those|children|men|women)$/.test(R[ri - 1].k)))))
    return { gp: 'word', sub: 'reldrop', hard: true, ...base }
  // Most shops close (on) Sunday
  // neither did the second (one)
  if (r.k === 'one' && !ctx.heard && /^(first|second|third|last|next|other|latter|former)$/.test(R[ri - 1]?.k ?? '')) return { gp: 'word', sub: 'syn', hard: false, ...base }
  // so thick (that) my spoon stood up
  if (r.k === 'that' && !ctx.heard && R[ri - 2]?.k === 'so' && !R[ri - 1].cls && /^(art|pron)$/.test(R[ri + 1]?.cls ?? '')) return { gp: 'word', sub: 'that', hard: false, ...base }
  if (r.k === 'on' && ri > 1 && !ctx.heard && WEEKDAY.test(R[ri + 1]?.k ?? '')) return { gp: 'prep', sub: 'either', hard: false, ...base }
  if (r.cls === 'prep') return { gp: 'prep', sub: 'drop', hard: true, ...base }
  if (ri === 0 && r.cls === 'pron') return { gp: 'subj', sub: 'drop', hard: true, ...base }
  // 문장 가운데의 주어 (He is young, plus has no experience)
  if (/^(i|he|she|we|they)$/.test(r.k) || (/^(it|you|there)$/.test(r.k) && !/^(prep|modal)$/.test(R[ri - 1]?.cls ?? '') && (R[ri + 1]?.cls === 'aux' || R[ri + 1]?.cls === 'modal' || R[ri + 1]?.form === '3sg'))) return { gp: 'subj', sub: 'drop', hard: true, ...base }
  // before (you) add the noodles
  if (/^(it|you|there)$/.test(r.k) && !!R[ri + 1] && !R[ri + 1].cls && (R[ri - 1]?.cls === 'conj' || /^(before|after|until|since)$/.test(R[ri - 1]?.k ?? ''))) return { gp: 'subj', sub: 'drop', hard: true, ...base }
  if (r.lem === 'be') return { gp: 'tense', sub: 'be', hard: true, ...base }
  if (r.cls === 'aux' || r.cls === 'modal') return { gp: 'tense', sub: 'form', hard: true, ...base }
  if (!r.cls) return { gp: 'word', sub: 'drop', hard: true, ...base }
  return { gp: 'etc', sub: 'etc', hard: true, ...base }
}

/** brk = 정답에서는 바로 앞에서 문장이나 절이 끊긴다 (Don't wake the baby. She just fell asleep) */
function classifyIns(A: Tok[], ai: number, ctx: ClassifyCtx, brk = false): Diff {
  const a = A[ai]
  const base = { ai, got: a.t }
  // 부탁하는 문장에 please 를 더한 것
  if (a.k === 'please' && !ctx.heard) return { gp: 'word', sub: 'please', hard: false, ...base }
  if (a.k === 'the' && !ctx.heard && A[ai + 1]?.k === 'police' && !A[ai + 2]?.k.match(/^(officer|station|car|chief)s?$/)) return { gp: 'art', sub: 'police', hard: false, ...base }
  if (a.cls === 'art') {
    // 지난 일을 말하는 문장의 복수 앞 the 는 틀린 것이 아니다 (12/27)
    const n = A.slice(ai + 1, ai + 4).findIndex((x) => x.form === 'pl')
    const fine = !ctx.heard && a.k === 'the' && n >= 0 && !A.slice(ai + 1, ai + 1 + n).some((x) => x.cls) && theFineAt(A, ai, ctx.lex)
    return { gp: 'art', sub: fine ? 'addthe' : 'add', hard: !fine, ...base }
  }
  // affect to sleep: 부록 B 동사 뒤에 그 동사가 끌어오는 전치사를 더한 것 (to 부정사보다 먼저 본다)
  const pv = A[ai - 1]
  if (a.cls === 'prep' && pv?.lem && DIRECT_VERBS[pv.lem]?.includes(a.k)) return { gp: 'prep', sub: 'direct', hard: true, ...base }
  if (a.k === 'to' && !ctx.heard && helpTo(A, ai, ctx.lex)) return { gp: 'form', sub: 'either', hard: false, ...base }
  // make me to laugh
  if (a.k === 'to' && A[ai + 1] && causeVerb([...A.slice(0, ai), ...A.slice(ai + 1)], ai, ctx.lex)) return { gp: 'form', sub: 'base', hard: true, ...base }
  if (a.k === 'to' && isInfinitiveTo(A, ai, ctx.lex)) return { gp: 'form', sub: 'to', hard: true, ...base }
  if (!ctx.heard && !brk && (a.k === 'that' ? A[ai - 1]?.k !== 'so' && thatFine(A, ai, ctx.lex) : whoFine(A, ai, ctx.lex))) return { gp: 'word', sub: 'that', hard: false, ...base }
  if (ofFine(A, ai, ctx)) return { gp: 'prep', sub: 'either', hard: false, ...base }
  if (a.cls === 'prep') {
    const prev = A[ai - 1]
    const lem = prev?.lem ?? prev?.k
    if (lem && DIRECT_VERBS[lem]) return { gp: 'prep', sub: 'direct', hard: true, ...base }
    return { gp: 'prep', sub: 'add', hard: true, ...base }
  }
  // more heavier
  // Although …, but … · Because …, so …
  if ((a.k === 'but' && A.slice(0, ai).some((t) => /^(although|though)$/.test(t.k))) || (a.k === 'so' && A.slice(0, ai).some((t) => /^(because|since|as)$/.test(t.k)))) return { gp: 'word', sub: 'conj', hard: true, ...base }
  if (/^(more|most)$/.test(a.k) && (A[ai + 1]?.form === 'comp' || /^(better|best|worse|worst|less|least)$/.test(A[ai + 1]?.k ?? ''))) return { gp: 'word', sub: 'comp', hard: true, ...base }
  // I am agree
  if (a.lem === 'be' && A[ai + 1] && !A[ai + 1].cls && (!A[ai + 1].form || A[ai + 1].form === '3sg') && !!ctx.lex.pos.get(A[ai + 1].w ?? '')?.includes('v')) return { gp: 'tense', sub: 'noBe', hard: true, ...base }
  if (a.cls === 'aux' || a.cls === 'modal') return { gp: 'tense', sub: 'form', hard: true, ...base }
  return { gp: 'etc', sub: 'etc', hard: true, ...base }
}

/** 정렬 결과 → 차이 목록. 붙어 있는 같은 시제 차이(has gone → went)와 to·-ing 짝은 하나로 합친다 */
export function diffsOf(R: Tok[], A: Tok[], ops: Op[], ctx: ClassifyCtx): Diff[] {
  const out: Diff[] = []
  const skip = new Set<Op>()
  if (!ctx.heard)
    for (const [x, o] of ops.entries()) {
      // It started to rain / raining: 빠지거나 더한 to 와 바로 뒤 동사 꼴을 하나로 보고, 둘 다 되는 동사 뒤면 받아 준다
      const n = ops[x + 1]
      if (n?.op !== 'sub' || (o.op !== 'del' && o.op !== 'ins')) continue
      const [r, a] = [R[n.ri], A[n.ai]]
      const [toK, base, ing, head] = o.op === 'del' ? [R[o.ri].k, r, a, R[o.ri - 1]] : [A[o.ai].k, a, r, R[n.ri - 1]]
      if (toK !== 'to' || base.form || ing.form !== 'ing' || base.lem !== ing.lem || !toIngBoth(head)) continue
      skip.add(o).add(n)
      out.push({ gp: 'form', sub: 'either', hard: false, ri: n.ri, ai: n.ai, want: o.op === 'del' ? `to ${r.t}` : r.t, got: o.op === 'ins' ? `to ${a.t}` : a.t })
    }
  // hot and dry ↔ dry and hot
  if (!ctx.heard)
    for (const [x, o] of ops.entries()) {
      const [m, n] = [ops[x + 1], ops[x + 2]]
      if (o.op !== 'sub' || m?.op !== 'same' || n?.op !== 'sub' || !/^(and|or)$/.test(R[o.ri + 1]?.k ?? '')) continue
      const [r1, r2] = [R[o.ri], R[n.ri]]
      if (r1.k !== A[n.ai].k || r2.k !== A[o.ai].k || ![r1, r2].every((t) => ctx.lex.pos.get(t.w ?? '')?.includes('adj'))) continue
      skip.add(o).add(n)
      out.push({ gp: 'order', sub: 'either', hard: false, ri: o.ri, ai: o.ai, want: `${r1.t} ${R[o.ri + 1].t} ${r2.t}`, got: `${A[o.ai].t} ${A[o.ai + 1].t} ${A[n.ai].t}` })
    }
  // more heavy (정답 heavier): 더한 more 와 바로 뒤 꼴 차이는 하나다
  for (const [x, o] of ops.entries()) {
    const n = ops[x + 1]
    if (o.op !== 'ins' || !/^(more|most)$/.test(A[o.ai].k) || n?.op !== 'sub' || R[n.ri].form !== 'comp' || R[n.ri].lem !== A[n.ai].lem) continue
    skip.add(o).add(n)
    out.push({ gp: 'word', sub: 'comp', hard: true, ri: n.ri, ai: n.ai, want: R[n.ri].t, got: `${A[o.ai].t} ${A[n.ai].t}` })
  }
  for (const o of ops) {
    // a huge 자리의 a enormous: 바꿔 쓴 말은 되지만 관사를 거기에 맞춰야 한다
    if (o.op === 'same' && /^an?$/.test(R[o.ri].k) && A[o.ai + 1] && aOrAn(A[o.ai + 1].k) !== A[o.ai].k) {
      const n = ops.find((x) => x.op === 'sub' && x.ri === o.ri + 1 && x.ai === o.ai + 1)
      if (n?.op === 'sub' && !classifySub(R, A, n.ri, n.ai, ctx).hard) out.push({ gp: 'art', sub: 'aan', hard: true, ri: o.ri, ai: o.ai, want: aOrAn(A[o.ai + 1].k), got: A[o.ai].t })
    }
    if (o.op === 'same' || skip.has(o)) continue
    // an odd ↔ a strange: 다른 말을 써서 관사도 거기에 맞춘 것은 따로 틀린 것이 아니다
    if (o.op === 'sub' && R[o.ri].cls === 'art' && A[o.ai].cls === 'art' && R[o.ri].k !== 'the' && A[o.ai].k !== 'the' && R[o.ri + 1]?.k !== A[o.ai + 1]?.k && A[o.ai + 1] && aOrAn(A[o.ai + 1].k) === A[o.ai].k) continue
    const free = o.op === 'move' && !ctx.heard && (o.near ? orderFine(R, o.ri, ctx.lex) : lyFine(R, o.ri, A, o.ai, ctx.lex))
    if (o.op === 'move' && o.near) out.push({ gp: 'order', sub: free ? 'either' : 'near', hard: !free, ri: o.ri, ai: o.ai, want: `${R[o.ri].t} ${R[o.ri + 1].t}`, got: `${A[o.ai - 1].t} ${A[o.ai].t}` })
    else if (o.op === 'move') out.push({ gp: 'order', sub: free ? 'either' : 'move', hard: !free, ri: o.ri, ai: o.ai, want: R[o.ri].t })
    else if (o.op === 'sub') out.push(classifySub(R, A, o.ri, o.ai, ctx))
    else if (o.op === 'del') out.push(classifyDel(R, o.ri, ctx))
    else {
      const p = ops[ops.indexOf(o) - 1]
      out.push(classifyIns(A, o.ai, ctx, !!p && 'ri' in p && (!!R[p.ri].comma || !!R[p.ri].end)))
    }
  }
  // 합치기: 붙은 자리의 tense·tense, form(to)·tense
  const merged: Diff[] = []
  const pos = (d: Diff) => d.ri ?? (d.ai ?? 0) - 0.5
  if (skip.size) out.sort((x, y) => pos(x) - pos(y))
  for (const d of out) {
    const p = merged.at(-1)
    if (p && Math.abs(pos(p) - pos(d)) <= 1.5 && ((p.gp === 'tense' && d.gp === 'tense') || (p.gp === 'form' && d.gp === 'tense') || (p.gp === 'tense' && d.gp === 'form'))) {
      const keep = p.gp === 'form' || d.gp === 'form' ? 'form' : 'tense'
      merged[merged.length - 1] = { ...p, gp: keep, sub: keep === 'form' ? (p.gp === 'form' ? p.sub : d.sub) : 'form', want: [p.want, d.want].filter(Boolean).join(' '), got: [p.got, d.got].filter(Boolean).join(' ') }
      continue
    }
    merged.push(d)
  }
  return ctx.heard ? merged : bothNumbers(R, A, merged, ctx)
}

const PLURAL_VERB = /^(are|were|have|do)$/
/**
 * 주어의 수와 동사를 함께 맞게 바꾼 것 (12/27): 「개가 짖고 있다」는 The dog is barking 도 The dogs are barking 도 된다.
 * 하나만 바꾸면(The dogs is) 그대로 틀린다
 */
function bothNumbers(R: Tok[], A: Tok[], diffs: Diff[], ctx: ClassifyCtx): Diff[] {
  for (const n of diffs) {
    if (n.gp !== 'num' || !/^(pl|sg|either)$/.test(n.sub) || n.ri === undefined || n.ai === undefined) continue
    const v = diffs.find((d) => d.gp === 'agr' && d.sub === 'agr' && d.ri !== undefined && d.ai !== undefined && d.ri > n.ri! && d.ri - n.ri! <= 6)
    if (!v || !numEither(R, n.ri, ctx.lex, ctx.ko, true)) continue
    // 사이에는 꾸미는 말만 (the dog in the park is)
    if (R.slice(n.ri + 1, v.ri).some((t) => t.comma || t.cls === 'conj' || t.cls === 'aux' || t.cls === 'modal' || t.form === 'past' || t.form === '3sg')) continue
    const a = A[v.ai!]
    const plural = PLURAL_VERB.test(a.k) || (!a.cls && !a.form)
    if (plural !== (A[n.ai].form === 'pl')) continue
    return diffs.flatMap((d) => (d === v ? [] : d === n ? [{ ...n, sub: 'either', hard: false }] : [d]))
  }
  return diffs
}

/**
 * 차이 → 결과. targetOk = 목표 단어가 맞음 (낱말·철자 차이가 목표 자리에 없음).
 * 옮김은 두 낱말 넘게 건너뛰었으면 굳은 차이 둘로 센다 (문서 고침: 동사를 문장 끝으로 보낸 SOV 어순이 near 가 되지 않게)
 */
export function resultOf(diffs: Diff[], targetOk: boolean): Res {
  const weight = (d: Diff) => (!d.hard ? 0 : d.gp === 'order' && d.sub !== 'near' && d.ri !== undefined && d.ai !== undefined && Math.abs(d.ri - d.ai) >= 2 ? 2 : 1)
  const hard = diffs.reduce((n, d) => n + weight(d), 0)
  if (!diffs.length) return 'ok'
  if (!hard) return 'soft'
  return hard === 1 && targetOk ? 'near' : 'miss'
}

function targetOkOf(R: Tok[], diffs: Diff[]): boolean {
  return !diffs.some((d) => d.hard && (d.gp === 'word' || d.gp === 'spell' || d.gp === 'etc') && d.ri !== undefined && R[d.ri]?.target)
}

/* ---------------- 조각 꼴 (L0~L3, 문서 4.1) ---------------- */

/** 놓은 조각(id 순서)을 채점. L1 은 놓여 있는 앞쪽(given)을 붙여 견준다 */
export function gradeChips(item: Item, placedIds: number[], lex: Lexicon): Graded {
  const byId = new Map(item.chips.map((c) => [c.id, c]))
  const A = [...item.ans.slice(0, item.given), ...placedIds.map((id) => byId.get(id)!.tok)]
  return gradeToks(item, A, lex)
}

/** 토큰 줄 채점 (조각 꼴과 직접 쓰기가 같이 쓴다) */
export function gradeToks(item: Pick<Item, 'ans' | 'alts' | 'colloc' | 'ko'>, A: Tok[], lex: Lexicon): Graded {
  const R = item.ans
  const keys = A.map((x) => x.k).join(' ')
  if (keys === R.map((x) => x.k).join(' ')) return { res: 'ok', diffs: [] }
  for (const alt of item.alts) if (alt.map((i) => R[i].k).join(' ') === keys) return { res: 'ok', diffs: [], alt: true }
  const ctx = { lex, colloc: !!item.colloc, ko: item.ko }
  const { ops } = align(R, A, lex)
  const diffs = diffsOf(R, A, ops, ctx)
  if (!diffs.length) return { res: 'ok', diffs }
  return { res: resultOf(diffs, targetOkOf(R, diffs)), diffs }
}

/* ---------------- 빈칸 여럿 (L4, 문서 4.2) ---------------- */

export interface SlotResult {
  id: number
  ok: boolean
  diff?: Diff
}

function gradeType(item: Item, s: Slot, typedRaw: string, lex: Lexicon): SlotResult {
  const want = s.answer
  const variants = [...(lex.alt.get(want.toLowerCase()) ?? [])]
  // 폰 키보드가 붙이는 마침표·쉼표 같은 앞뒤 문장부호는 뗀다 (Duet C1: 「decision.」 이 시제 틀림으로 채점되었다).
  // 답 자체에 문장부호가 있을 수 있어 그대로 한 번, 뗀 것으로 한 번 견준다
  const raw = typedRaw.trim()
  const typed = raw.replace(/^[^\p{L}\p{N}'’]+|[^\p{L}\p{N}'’]+$/gu, '')
  if (acceptTyped(raw, want, variants) || acceptTyped(typed, want, variants)) return { id: s.id, ok: true }
  const r = item.ans[s.at]
  const base = { ri: s.at, want, got: typed }
  if (!typed) return { id: s.id, ok: false, diff: { gp: 'word', sub: 'drop', hard: true, ...base } }
  if (s.len === 1) {
    // 한 낱말일 때만: apples are poisonous 라고 써도 첫 낱말만 보고 받아 줬다 (12/27 코덱스 검토)
    const ts = tokenize(typed, lex, r.w)
    const a = ts.length === 1 ? ts[0] : undefined
    const kin = a && sameWord(item.ans, s.at, a, lex.forms)
    if (kin) {
      const r = kin[0]
      const a = asVerb(item.ans, s.at, kin[1], lex)
      if (a.form !== 'ing' && baseSpot(item.ans, s.at, lex)) return { id: s.id, ok: false, diff: { gp: 'form', sub: 'base', hard: true, ...base } }
      // 표제어만 쓴 것(decision)은 틀린 낱말이 아니라 꼴 차이
      const gp: GP = numDiff(r, a) ? 'num' : agrDiff(r, a) ? 'agr' : 'tense'
      if (gp === 'num' && a.form === 'pl' && uncount(r)) return { id: s.id, ok: false, diff: { gp, sub: 'mass', hard: true, ...base } }
      const same = gp === 'num' && numEither(item.ans, s.at, lex, item.ko)
      return { id: s.id, ok: false, diff: { gp, sub: same ? 'either' : gp === 'num' ? (r.form === 'pl' ? 'pl' : 'sg') : gp === 'agr' ? 'agr' : 'form', hard: !same, ...base } }
    }
    const other = a && otherWord(r, a, lex)
    if (other) return { id: s.id, ok: false, diff: { ...other, hard: true, ...base } }
    if (a && synonym(r, a, lex)?.same) return { id: s.id, ok: false, diff: { gp: 'word', sub: 'syn', hard: false, ...base } }
  }
  const tk = typed.toLowerCase()
  const wk = want.toLowerCase()
  if (closeSpelling(tk.replace(/\s+/g, ''), wk.replace(/\s+/g, ''))) return { id: s.id, ok: false, diff: { gp: 'spell', sub: 'spell', hard: true, spell: classifySpelling(tk, wk), ...base } }
  return { id: s.id, ok: false, diff: { gp: 'word', sub: 'word', hard: true, ...base } }
}

export function gradePick(item: Pick<Item, 'ans'>, s: Pick<Slot, 'id' | 'at' | 'len' | 'gp' | 'answer'>, got: string): SlotResult {
  if (got === s.answer) return { id: s.id, ok: true }
  const base = { ri: s.len ? s.at : undefined, want: s.answer, got }
  const an = (x: string) => x === 'a' || x === 'an'
  if (s.gp === 'art') {
    if (s.answer === ZERO) return { id: s.id, ok: false, diff: { gp: 'art', sub: 'add', hard: true, ...base } }
    if (got === ZERO) return { id: s.id, ok: false, diff: { gp: 'art', sub: 'drop', hard: true, ...base } }
    if (an(s.answer) && an(got)) return { id: s.id, ok: false, diff: { gp: 'art', sub: 'aan', hard: true, ...base } }
    const only = s.answer === 'the' && theOnlyAt(item.ans, s.at)
    return { id: s.id, ok: false, diff: { gp: 'art', sub: only ? 'theonly' : s.answer === 'the' ? 'the' : 'a', hard: only, ...base } }
  }
  if (s.gp === 'prep') {
    if (s.answer === ZERO) {
      const prev = item.ans[s.at - 1]
      const direct = !!(prev?.lem && DIRECT_VERBS[prev.lem])
      return { id: s.id, ok: false, diff: { gp: 'prep', sub: direct ? 'direct' : 'add', hard: true, ...base } }
    }
    if (got === ZERO) return { id: s.id, ok: false, diff: { gp: 'prep', sub: 'drop', hard: true, ...base } }
    return { id: s.id, ok: false, diff: { gp: 'prep', sub: 'swap', hard: true, ...(isPlaceSpot(item.ans, s.at) ? { scene: true as const } : {}), ...base } }
  }
  return { id: s.id, ok: false, diff: { gp: s.gp, sub: s.gp === 'agr' ? 'agr' : 'form', hard: true, ...base } }
}

/** L4 채점: answers = 칸 id → 고른 것 · 쓴 것 */
export function gradeSlots(item: Item, answers: Record<number, string>, lex: Lexicon): Graded & { slots: SlotResult[] } {
  const slots = item.slots.map((s) => (s.kind === 'type' ? gradeType(item, s, answers[s.id] ?? '', lex) : gradePick(item, s, answers[s.id] ?? '')))
  const diffs = slots.flatMap((x) => (x.diff ? [x.diff] : []))
  const typed = item.slots.find((s) => s.kind === 'type')
  const typedDiff = slots.find((x) => x.id === typed?.id)?.diff
  const targetOk = !typedDiff || !(typedDiff.hard && (typedDiff.gp === 'word' || typedDiff.gp === 'spell'))
  return { res: resultOf(diffs, targetOk), diffs, slots }
}

/* ---------------- 직접 쓰기 (L5, 문서 4.3) ---------------- */

/** 정규화: 소문자, ’→', 문장부호 지움, 빈칸 하나로 */
export function normText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/(?<!\d)[.,]|[.,](?!\d)/g, ' ')
    .replace(/[!?;:"()“”]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const CONTRACT: [RegExp, string[]][] = [
  [/\bcan't\b/g, ['cannot']], [/\bwon't\b/g, ['will not']], [/\bshan't\b/g, ['shall not']], [/\b(\w+)n't\b/g, ['$1 not']],
  [/\blet's\b/g, ['let us']], [/\bi'm\b/g, ['i am']], [/\b(\w+)'re\b/g, ['$1 are']], [/\b(\w+)'ve\b/g, ['$1 have']], [/\b(\w+)'ll\b/g, ['$1 will']],
  [/\b(it|he|she|that|there|what|who|where|here)'s\b/g, ['$1 is', '$1 has']], [/\b(\w+)'d\b/g, ['$1 would', '$1 had']],
]

/** 줄임말 풀기: it's, he's 는 is, has, 'd 는 would, had 두 가지로 (최대 4가지) */
export function expandContractions(s: string): string[] {
  let outs = [s.replace(/[’‘]/g, "'")]
  for (const [re, tos] of CONTRACT) {
    const next: string[] = []
    for (const o of outs) {
      re.lastIndex = 0
      if (!re.test(o)) {
        next.push(o)
        continue
      }
      for (const to of tos) next.push(o.replace(re, (...m) => to.replace('$1', m[1] ?? '').replace(/\$1/g, m[1] ?? '')))
    }
    outs = [...new Set(next)].slice(0, 4)
  }
  return outs
}

/** 줄임말 꼴 (소유격 child's 는 아니다) */
const SHORT = /^(\w+'(re|ve|ll|m|d)|\w+n't|(it|he|she|that|there|what|who|where|here|let)'s)$/

/**
 * 작은따옴표를 빠뜨린 줄임말. well, were, ill, its 처럼 다른 말이 되는 것은 넣지 않는다:
 * 그런 말은 정답에 그 줄임말(we'll, we're)이 있을 때만 아래에서 알아본다
 */
const NO_APOS: Record<string, string> = Object.fromEntries(
  ("isn't aren't wasn't weren't don't doesn't didn't haven't hasn't hadn't can't couldn't won't wouldn't shouldn't mustn't " +
    "i'm i've you're you've they're they've we've that's what's there's he's she's let's o'clock").split(' ').map((w) => [w.replace("'", ''), w]),
)

/** L5 채점: 정답 집합(정답 + 다른 어순, 줄임말 풀어 둔 꼴)과 견준다. heard = 듣고 쓰기 (들은 전치사를 그대로 써야 한다) */
const OWN: [string, string, string][] = [['its', "it's", 'it is'], ['your', "you're", 'you are'], ['their', "they're", 'they are'], ['whose', "who's", 'who is']]
/**
 * its 자리의 it's, you're 자리의 your (12/27). 풀어서 견주면 it 이 남고 is 가 its 의 철자 실수라고 했다.
 * 정답의 꼴로 바꿔 채점하고, 이 차이 하나만 따로 알려 준다
 */
function swapOwn(typed: string, want: string): { text: string; diffs: Diff[] } {
  const count = (s: string, w: string) => s.split(' ').filter((x) => x === w).length
  const diffs: Diff[] = []
  let words = typed.split(' ')
  for (const [own, short, long] of OWN) {
    const shorts = count(want, short) + (` ${want} `.includes(` ${long} `) ? 1 : 0)
    for (const [got, to] of [[short, own], [own, short]] as const) {
      const room = to === own ? count(want, own) - count(typed, own) : shorts - count(typed, short) - (` ${typed} `.includes(` ${long} `) ? 1 : 0)
      const extra = got === own ? count(typed, own) - count(want, own) : count(typed, short) - shorts
      if (room <= 0 || extra <= 0) continue
      const at = words.indexOf(got)
      words = words.map((w, i) => (i === at ? to : w))
      diffs.push({ gp: 'word', sub: 'its', hard: true, got, want: to })
    }
  }
  return { text: words.join(' '), diffs }
}

export function gradeWrite(item: Item, text: string, lex: Lexicon, srcEnRaw: string, heard = false): Graded {
  const want = normText(srcEnRaw.replace(/[[\]]/g, ''))
  // isnt 를 is not 자리의 오류 둘로 세지 않고, 따옴표 하나만 알려 준다 (12/27)
  const missed: Diff[] = []
  const typed = normText(text).replace(/(?<![\w'])[a-z]+(?![\w'])/g, (w) => {
    if (` ${want} `.includes(` ${w} `)) return w
    const to = want.split(' ').find((t) => SHORT.test(t) && t.replace("'", '') === w) ?? (Object.hasOwn(NO_APOS, w) ? NO_APOS[w] : undefined)
    if (!to) return w
    missed.push({ gp: 'spell', sub: 'apos', hard: false, got: w, want: to })
    return to
  })
  // 덩어리째 바꿔 쓴 말(a lot of ↔ many)은 정답의 말로 바꿔 채점하고 무른 차이로 알려 준다. 그대로 채점한 것이 더 나으면 그쪽을 쓴다
  if (!heard) {
    const ph = swapPhrases(typed, want, [...srcEnRaw.toLowerCase().matchAll(/\[([^\]]+)\]/g)].flatMap((m) => m[1].split(' ')))
    if (ph.swaps.length) {
      const soft: Diff[] = [...ph.swaps.map((x): Diff => {
        // 정답의 말이 하나면(many) 정답 문장에서 그 자리에도 색을 깐다
        const ri = item.ans.findIndex((t) => t.k === x.want)
        return { gp: 'word', sub: 'syn', hard: false, ...(ri >= 0 ? { ri } : {}), ...x }
      }), ...missed]
      const own = swapOwn(ph.text, want)
      const g = gradeWritten(item, matchNumbers(own.text, want), lex, srcEnRaw, heard)
      const diffs = [...g.diffs, ...own.diffs, ...soft]
      const plain = gradeWritten(item, matchNumbers(typed, want), lex, srcEnRaw, heard)
      if (plain.res !== 'ok' && plain.res !== 'soft') return { res: own.diffs.length ? resultOf(diffs, g.res !== 'miss') : g.res === 'ok' ? 'soft' : g.res, diffs }
    }
  }
  const own = swapOwn(typed, want)
  const g = gradeWritten(item, matchNumbers(own.text, want), lex, srcEnRaw, heard)
  if (own.diffs.length) {
    const diffs = [...g.diffs, ...own.diffs, ...missed]
    return { res: resultOf(diffs, g.res !== 'miss'), diffs }
  }
  return missed.length ? { ...g, res: g.res === 'ok' ? 'soft' : g.res, diffs: [...g.diffs, ...missed] } : g
}

function gradeWritten(item: Item, text: string, lex: Lexicon, srcEnRaw: string, heard: boolean): Graded {
  // 굽은 따옴표 줄임말(I’ll)도 곧은 따옴표로 (12/20 K4: 아래 /'/ 검사를 지나쳐 풀린 꼴을 버려 원문 그대로 써도 miss 였다)
  const srcEn = srcEnRaw.replace(/[’‘]/g, "'")
  const mine = expandContractions(normText(text))
  if (!mine[0]) return { res: 'miss', diffs: [{ gp: 'word', sub: 'drop', hard: true }] }
  // 정답 쪽: 대괄호를 둔 채 줄임말을 풀어 토큰으로
  // 둥근 따옴표(’)도 줄임말이다 (Duet C2: I’ll 이 든 문장을 그대로 써도 miss 였다).
  // 줄임말이 실제로 풀렸을 때만 새로 토큰으로 (12/20 K4 뒤: 소유격 child’s 처럼 ' 만 있고 풀 것이 없으면 item.ans·다른 어순 정답을 그대로 쓴다)
  const ex = expandContractions(srcEn.toLowerCase())
  const plain = ex.length === 1 && ex[0] === srcEn.toLowerCase()
  const answers: { R: Tok[]; alts: number[][] }[] = ex.map((en, i) => {
    const R = i === 0 && (plain || !/['’]/.test(srcEn)) ? item.ans : tokenize(en, lex, item.wordId)
    return { R, alts: i === 0 && R === item.ans ? item.alts : [] }
  })
  const compact = (xs: Tok[] | string) => plainLetters(typeof xs === 'string' ? xs : xs.map((x) => x.k).join(' ')).replace(/[\s\-‐–]/g, '')
  let best: { g: Graded; cost: number } | null = null
  for (const m of mine) {
    const A = tokenize(m, lex, item.wordId)
    for (const { R, alts } of answers) {
      const orders = [R, ...alts.map((ix) => ix.map((i) => R[i]))]
      for (const [oi, O] of orders.entries()) {
        if (O.length === A.length && O.every((t, i) => sameTok(t.k, A[i].k, lex.alt))) return oi ? { res: 'ok', diffs: [], alt: true } : { res: 'ok', diffs: [] }
        if (compact(O) === compact(m)) return { res: 'ok', diffs: [] }
      }
      const { ops, cost } = align(R, A, lex)
      if (!best || cost < best.cost) {
        const diffs = diffsOf(R, A, ops, { lex, colloc: !!item.colloc, heard, ko: item.ko })
        best = { g: { res: diffs.length ? resultOf(diffs, targetOkOf(R, diffs)) : 'ok', diffs }, cost }
      }
    }
  }
  return best!.g
}

/* ---------------- 틀린 곳 고치기 (12/12, docs/handoff/sentence-plus.md 4장) ---------------- */

/**
 * 고치기 채점. located = 틀린 자리를 바로 짚었는가, answer = 고른 보기(없음은 ∅)나 쓴 꼴.
 * - 짚고 고침 = ok · 짚고 무른 차이(a 자리에 the) = soft
 * - 못 짚었지만 고침 = near (못 알아본 것도 그 지점의 틀림으로 센다)
 * - 못 고침 = miss
 */
export function gradeFix(item: Pick<Item, 'ans' | 'fix'>, located: boolean, answer: string, lex?: Lexicon): Graded {
  const f = item.fix!
  const missed: Diff = { gp: f.gp, sub: f.sub, hard: true, want: f.right, got: f.wrong }
  // 끼운 말(discuss about)은 정답 문장에 자리가 없어 색칠하지 않는다
  if (f.right !== ZERO) missed.ri = f.at
  let d: Diff | undefined
  if (f.how === 'pick') d = gradePick(item, { id: 0, at: f.at, len: f.right === ZERO ? 0 : 1, gp: f.gp, answer: f.right }, answer).diff
  else {
    const typed = keyOf(answer.trim())
    const want = item.ans[f.at].k
    if (!sameTok(typed, want, lex?.alt)) d = typed && closeSpelling(typed, want) && typed !== keyOf(f.wrong) ? { gp: 'spell', sub: 'spell', hard: true, ri: f.at, want: f.right, got: answer.trim(), spell: classifySpelling(typed, want) } : { ...missed, got: answer.trim() || f.wrong }
  }
  if (!d) return located ? { res: 'ok', diffs: [] } : { res: 'near', diffs: [missed] }
  if (!d.hard) return located ? { res: 'soft', diffs: [d] } : { res: 'near', diffs: [missed] }
  return { res: 'miss', diffs: [d] }
}
