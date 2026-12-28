import { db, getKV, setKV } from '@/db/db'
import type { CardRow, Level, Word } from '@/data/types'
import { dayKey } from '@/srs/streak'
import { recallAt, reviveCard, schedulerFor } from '@/srs/scheduler'
import { getSettings } from '@/srs/session'
import { knowProb, learnerModel } from '@/srs/model'
import { RECENT_KEY as TRANSLATE_RECENT_KEY, RECENT_MAX as TRANSLATE_RECENT_MAX, sentenceKey } from '@/features/translate/round'
import { buildLexicon, tokenize, type GP, type Lexicon } from './tokens'
import { makeItem, type Item, type Lv, type Mode, type Need, type Rng, type Src } from './items'
import type { Diff, Res } from './grade'
import {
  dueBoxes, finishRound, freshState, pushOutcome, roundMinutes, sampleNeed, updateBox, updateGp, type ComposeState,
} from './skill'
import { dictBand, fastBand, finishPractice, recordPractice, selectDict, selectFast, selectFix } from './practice'
import * as T from './tuning'

/*
 * 문장 만들기 한 판 고르기와 저장 (12/11, 문서 7장·9장).
 * - selectRound 는 DB 를 읽지 않는 순수 함수 (시험은 여기에): 후보 → 점수 → 한 판 8문항
 * - buildComposeRound 가 DB 에서 재료를 모아 넘기고, recordAnswer·finishComposeRound 가 KV 두 칸에 쓴다
 * - 카드·답 기록(db.logs)·복습 날짜는 읽기만 한다 (1단계 약속, 문서 8.1)
 */

export const STATE_KEY = 'composeState'
export const LOG_KEY = 'composeLog'

/** KV 'composeLog' 한 줄 = 문항 하나 (문서 9장) */
export interface ComposeLogRow {
  at: number
  d: string
  key: string
  lv: number
  res: Res | 'self'
  ms: number
  stake: GP[]
  /** 차이: [지점, 갈래 키] — 무른 차이는 셋째 칸 0 (문서 9장에 더함: 통계가 굳은 차이만 틀림으로 센다) */
  diffs?: ([GP, string] | [GP, string, 0])[]
  hint?: true
  retry?: true
  /** 그 판 끝의 한 번 더 (12/28 부터, 약점을 다시 셀 때 뺀다) */
  again?: true
  typed?: string
  /** 연습 꼴 (12/12): 듣고 쓰기 · 고치기. 없으면 만들기 — 만들기 통계는 이 칸이 있는 줄을 뺀다 */
  m?: Mode
  /** 듣고 쓰기: 들은 횟수 */
  plays?: number
  /** 빠르게 다시: 맞혔지만 시간 한도를 넘김 */
  over?: true
}

export type ItemKind = 'new' | 'retry' | 'again'
export interface RoundItem extends Item {
  /** new = 처음 · retry = 상자에서 다시 · again = 그 판 끝에 바로 한 번 더 */
  kind: ItemKind
  /** 연습 꼴 문항 (12/12) · 듣고 쓰기의 문장 길이 띠(빠르게 다시는 빠르기 단) */
  mode?: Mode
  band?: number
  /** 빠르게 다시: 시간 한도 · 지난번 이 문장을 빠르게 놓았을 때 걸린 시간 (ms) */
  limitMs?: number
  prevMs?: number
}

export interface LearnedInfo {
  w: Word
  /** 목표 단어를 지금 꺼내기 좋은가 (0~1, 문서 7.3 dueFit) */
  fit: number
}

export interface SelectInput {
  learned: LearnedInfo[]
  lex: Lexicon
  /** 이 단어를 알 확률 (배운 단어는 1) */
  know: (id: string) => number
  state: ComposeState
  need: Need
  lv: Lv
  /** 해석 연습에서 최근에 본 문장 (L4·L5 에서 뺀다) */
  translateRecent: Set<string>
  goalLevels: Level[]
  today: string
  rng: Rng
}

export interface ComposeRound {
  items: RoundItem[]
  lv: Lv
  /** 이번 판이 겨누는 곳 (시작 창 한 줄) */
  focus?: GP
}

export interface Cand {
  src: Src
  w: Word
  len: number
  unknown: number
  learnedIn: number
}

/** 단어 하나의 문장 후보 (해석 있고 [대괄호] 있는 예문 · 연어). Word.quiz 는 쓰지 않는다 */
export function candidatesOf(w: Word, lex: Lexicon, learnedIds: Set<string>, know: (id: string) => number, colloc: boolean): Cand[] {
  const list = colloc ? (w.collocations ?? []).map((c) => ({ en: c.en, ko: c.ko })) : w.examples.filter((e) => e.ko && /\[[^\]]+\]/.test(e.en))
  return list.map((e) => {
    const toks = tokenize(e.en, lex, w.id)
    let unknown = 0
    const others = new Set<string>()
    for (const t of toks) {
      if (t.target || t.cls || /^\d/.test(t.k) || /^[A-Z]/.test(t.t)) continue
      const es = lex.forms.get(t.k) ?? (t.w ? [{ id: t.w }] : [])
      const learnedHit = es.find((x) => learnedIds.has(x.id))
      if (learnedHit) {
        if (learnedHit.id !== w.id) others.add(learnedHit.id)
        continue
      }
      if (!es.length || es.every((x) => know(x.id) < T.KNOW_MIN)) unknown++
    }
    const src: Src = { key: sentenceKey(w.id, e.en), wordId: w.id, en: e.en, ko: e.ko! }
    if (colloc) src.colloc = true
    return { src, w, len: toks.length, unknown, learnedIn: others.size }
  })
}

function scoreItem(it: Item, c: Cand, fit: number, need: Need, goalLevels: Level[], rng: Rng): number {
  const stake = it.stake.length ? it.stake : (['order'] as GP[])
  const ns = stake.map((g) => need[g] ?? 1 / 3)
  const needMax = Math.max(...ns)
  const needMean = ns.reduce((a, b) => a + b, 0) / ns.length
  return (
    T.W_NEED_MAX * needMax +
    T.W_NEED_MEAN * needMean +
    T.W_DUE_FIT * fit +
    T.W_LEARNED_IN * Math.min(c.learnedIn, 3) / 3 +
    T.W_GOAL_WORD * (c.w.level && goalLevels.includes(c.w.level) ? 1 : 0) -
    T.W_UNKNOWN * c.unknown +
    rng() * T.W_JITTER
  )
}

/** 이 문항이 가장 세게 겨누는 지점 (어순은 다른 지점이 없을 때만) */
export function primaryGp(it: Item, need: Need): GP {
  const xs = it.stake.filter((g) => g !== 'order' && g !== 'word' && g !== 'spell')
  if (!xs.length) return it.stake.includes('word') ? 'word' : 'order'
  return xs.reduce((a, b) => ((need[b] ?? 0) > (need[a] ?? 0) ? b : a))
}

/** 같은 지점을 겨눈 문항이 붙지 않게 섞는다 (욕심쟁이: 앞 문항과 다른 지점 중 맨 앞 것) */
function spread(items: RoundItem[], need: Need): RoundItem[] {
  const left = [...items]
  const out: RoundItem[] = []
  while (left.length) {
    const prev = out.at(-1)
    const i = prev ? left.findIndex((x) => primaryGp(x, need) !== primaryGp(prev, need)) : 0
    out.push(...left.splice(i < 0 ? 0 : i, 1))
  }
  return out
}

/** 한 판 고르기 (순수 함수). 배운 단어가 30개 밑이면 빈 판 */
export function selectRound(inp: SelectInput): ComposeRound {
  const { learned, lex, know, state, need, lv, goalLevels, rng } = inp
  if (learned.length < T.MIN_LEARNED) return { items: [], lv }
  const learnedIds = new Set(learned.map((x) => x.w.id))
  const fitOf = new Map(learned.map((x) => [x.w.id, x.fit]))
  // 연습 꼴(듣고 쓰기 · 고치기)에서 최근 낸 문장도 건너뛴다
  const seen = new Set([...state.seen, ...(state.pseen ?? [])])
  const usedWords = new Set<string>()
  const semCount = new Map<number, number>()
  const take = (it: Item, w: Word) => {
    usedWords.add(w.id)
    if (w.sem !== undefined) semCount.set(w.sem, (semCount.get(w.sem) ?? 0) + 1)
    return it
  }
  const semOk = (w: Word) => w.sem === undefined || (semCount.get(w.sem) ?? 0) < T.SAME_SEM_MAX

  // 다시 내기: 상자에서 오늘 낼 것 (같은 단으로, 함정·칸은 새로)
  const allCands = new Map<string, Cand>()
  for (const { w } of learned) for (const c of candidatesOf(w, lex, learnedIds, know, false)) allCands.set(c.src.key, c)
  const retries: RoundItem[] = []
  // 밀린 상자를 다 보고 낼 수 있는 것부터 둘까지 (12/20 D3: 앞의 두 상자가 낼 수 없는 문장이면 다시 내기가 영영 0개였다).
  // 낼 수 없는 상자를 지우거나 미루는 것은 연어 상자 처리와 함께 사용자 결정 뒤에 (검토 노트 D3 재검증)
  for (const [key, b] of dueBoxes(state.box, inp.today, Infinity)) {
    if (retries.length >= T.ROUND_RETRY_MAX) break
    const c = allCands.get(key)
    if (!c || usedWords.has(c.w.id)) continue
    // 상자에서 다시 낼 때: 틀린 단 그대로, 다만 직접 쓰기(L5)는 이번 판이 L5 일 때만
    const it = makeItem(c.src, Math.min(b.lv, lv === 5 ? 5 : 4) as Lv, lex, need, rng)
    if (it) retries.push({ ...take(it, c.w), kind: 'retry' })
  }

  /** 한 단의 문항 n 개: 단어마다 점수 가장 높은 문장 하나 → 점수 순으로 */
  const pick = (level: Lv, n: number, colloc: boolean): { items: RoundItem[]; rest: { it: Item; w: Word; s: number }[] } => {
    if (n <= 0) return { items: [], rest: [] }
    const band = T.LEN_BAND[level]
    const cands = colloc
      ? learned.flatMap(({ w }) => candidatesOf(w, lex, learnedIds, know, true))
      : [...allCands.values()]
    const base = cands.filter((c) => !seen.has(c.src.key) && !usedWords.has(c.w.id) && c.unknown <= T.UNKNOWN_MAX[level] && !(level >= 4 && inp.translateRecent.has(c.src.key)))
    let lo = band?.[0] ?? 0
    let hi = band?.[1] ?? 99
    let pool = colloc ? base : base.filter((c) => c.len >= lo && c.len <= hi)
    for (let k = 0; !colloc && pool.length < T.LEN_WIDEN_BELOW && k < 3; k++) {
      lo -= T.LEN_WIDEN
      hi += T.LEN_WIDEN
      pool = base.filter((c) => c.len >= lo && c.len <= hi)
    }
    const best = new Map<string, { it: Item; w: Word; s: number }>()
    for (const c of pool) {
      const it = makeItem(c.src, level, lex, need, rng)
      if (!it) continue
      const s = scoreItem(it, c, fitOf.get(c.w.id) ?? T.DUE_FIT_NONE, need, goalLevels, rng)
      const cur = best.get(c.w.id)
      if (!cur || s > cur.s) best.set(c.w.id, { it, w: c.w, s })
    }
    const sorted = [...best.values()].sort((a, b) => b.s - a.s)
    const items: RoundItem[] = []
    const rest: { it: Item; w: Word; s: number }[] = []
    for (const x of sorted) {
      if (items.length < n && !usedWords.has(x.w.id) && semOk(x.w)) items.push({ ...take(x.it, x.w), kind: 'new' })
      else if (!usedWords.has(x.w.id)) rest.push(x)
    }
    return { items, rest }
  }

  const coll = pick(0, T.ROUND_COLLOC, true).items
  const nMain = T.ROUND_SIZE - coll.length
  const down = state.justUp && lv > 0 ? Math.min(T.ROUND_STEP_DOWN, nMain - retries.length) : 0
  const lower = pick((lv - 1) as Lv, down, false).items
  const mainN = nMain - retries.length - lower.length
  const main = pick(lv, mainN, false)
  let body = [...retries, ...lower, ...main.items]

  // 가장 약한 지점을 겨눈 문항이 둘 넘게 (모아서 보되 섞어서 낸다)
  const askable = new Set(body.flatMap((x) => x.stake).concat(main.rest.flatMap((x) => x.it.stake)))
  const focusPool = [...askable].filter((g) => g !== 'order' && g !== 'word' && g !== 'spell')
  const focus = (focusPool.length ? focusPool : [...askable]).reduce<GP | undefined>((a, b) => (a === undefined || (need[b] ?? 0) > (need[a] ?? 0) ? b : a), undefined)
  if (focus) {
    const has = () => body.filter((x) => x.stake.includes(focus)).length
    const extra = main.rest.filter((x) => x.it.stake.includes(focus))
    while (has() < 3 && extra.length) {
      const swapAt = [...body.keys()].reverse().find((i) => body[i].kind === 'new' && body[i].lv === lv && !body[i].stake.includes(focus))
      if (swapAt === undefined) break
      const x = extra.shift()!
      if (!semOk(x.w)) continue
      usedWords.delete(body[swapAt].wordId)
      body[swapAt] = { ...take(x.it, x.w), kind: 'new' }
    }
  }
  body = spread(body, need)
  return { items: [...coll, ...body], lv, focus }
}

/* ---------------- DB 쪽 ---------------- */

let lexCache: { n: number; v: string; lex: Lexicon } | null = null
/** 꼴 표 (단어 수·단어 파일 판이 같으면 다시 안 만든다) */
async function lexiconOf(words: Word[]): Promise<Lexicon> {
  const v = await getKV<string>('oxfordVersion', '')
  if (lexCache && lexCache.n === words.length && lexCache.v === v) return lexCache.lex
  lexCache = { n: words.length, v, lex: buildLexicon(words) }
  return lexCache.lex
}

export async function loadComposeState(): Promise<ComposeState> {
  return { ...freshState(), ...(await getKV<Partial<ComposeState>>(STATE_KEY, {})) } as ComposeState
}

/**
 * 문장 만들기 후보 단어 (문서 7.1): 배우는 중·아는 단어, 뺀 단어·당분간 안 보기 아님,
 * 뜻 카드가 열려 있고 안정도 4일 이상 — 「알아요」로 뺀 단어는 확인을 통과했으면.
 */
export function isComposeWord(w: Word, meaning: CardRow | undefined, now: number): boolean {
  if (w.status !== 'learning' && w.status !== 'known') return false
  if (w.snoozeUntil && w.snoozeUntil > now) return false
  if (meaning?.unlocked === 1 && (meaning.fsrs?.stability ?? 0) >= T.MIN_STABILITY) return true
  return w.decision?.kind === 'known' && w.decision.check?.ok === true
}

/** 문장을 만들 만큼 배웠나 (홈과 「다음 판 고르기」가 권하기 전에 본다, 12/28) */
export async function composeReady(now = Date.now()): Promise<boolean> {
  const [words, cards] = await Promise.all([db.words.where('status').anyOf('learning', 'known').toArray(), db.cards.where('skill').equals('meaning').toArray()])
  const by = new Map(cards.map((c) => [c.wordId, c]))
  let n = 0
  for (const w of words) if (isComposeWord(w, by.get(w.id), now) && ++n >= T.MIN_LEARNED) return true
  return false
}

export interface BuildResult extends ComposeRound {
  /** 배운 단어가 모자라 판을 안 만듦 */
  blocked?: { learned: number; need: number }
  state: ComposeState
  /** 채점에 쓰는 꼴 표 (화면이 받아 쓴다) */
  lex?: Lexicon
  /** 연습 꼴 판 (12/12) · 듣고 쓰기의 이번 판 길이 띠 */
  mode?: Mode
  band?: number
  /** 빠르게 다시: 맞힌 문장이 모자라 판을 안 만듦 */
  fastShort?: { have: number; need: number }
}

/**
 * 이번 판 단 (문서 6.2 · 10장): 직접 쓰기(L5)는 저절로 안 오르고 시작 창에서 켠다.
 * 켜 두면 판은 L5, 「한 단 쉽게」는 L4. 끄면 지금 단 ± shift (L0~L4).
 */
export function roundLv(state: Pick<ComposeState, 'lv' | 'l5'>, shift: -1 | 0 | 1): Lv {
  if (state.l5) return (shift < 0 ? 4 : 5) as Lv
  return Math.max(0, Math.min(4, state.lv + shift)) as Lv
}

/** 한 판 걸릴 어림(분) — 홈 줄과 시작 창이 같은 숫자를 내게 이 함수 하나로 (단은 roundLv 로 정한다) */
export const composeMinutes = (state: ComposeState, shift: -1 | 0 | 1 = 0): number => roundMinutes(state, roundLv(state, shift))

/** 직접 쓰기 켜기 단추를 시작 창에 보일까: L4 에 닿았거나, 한 번 물었거나, 이미 켰으면 */
export const canWrite = (s: Pick<ComposeState, 'lv' | 'l5' | 'askL5'>): boolean => s.l5 || s.lv >= 4 || !!s.askL5

interface Pool {
  settings: Awaited<ReturnType<typeof getSettings>>
  state: ComposeState
  learned: LearnedInfo[]
  lex: Lexicon
  know: (id: string) => number
  translateRecent: Set<string>
}

/** DB 에서 재료 모으기: 배운 단어 · 꼴 표 · 꺼내기 좋은 정도 · 알 확률. 배운 단어가 모자라면 수만 돌려준다 */
async function loadPool(now: number): Promise<Pool | { state: ComposeState; short: number }> {
  const settings = await getSettings()
  const [words, cards, state, recent] = await Promise.all([
    db.words.toArray(),
    db.cards.where('skill').anyOf(['meaning', 'spelling']).toArray(),
    loadComposeState(),
    getKV<string[]>(TRANSLATE_RECENT_KEY, []),
  ])
  const meaning = new Map<string, CardRow>()
  const spelling = new Map<string, CardRow>()
  for (const c of cards) (c.skill === 'meaning' ? meaning : spelling).set(c.wordId, c)
  const learnedWords = words.filter((w) => isComposeWord(w, meaning.get(w.id), now))
  if (learnedWords.length < T.MIN_LEARNED) return { state, short: learnedWords.length }

  const [spSched, mSched, model, lex] = await Promise.all([schedulerFor('spelling'), schedulerFor('meaning'), learnerModel(settings), lexiconOf(words)])
  const fit = (w: Word) => {
    const sp = spelling.get(w.id)
    const m = meaning.get(w.id)
    const c = sp?.unlocked === 1 && sp.fsrs.reps > 0 ? { s: spSched, c: sp } : m?.unlocked === 1 && m.fsrs.reps > 0 ? { s: mSched, c: m } : null
    if (!c) return T.DUE_FIT_NONE
    const r = recallAt(c.s, reviveCard(c.c.fsrs), now)
    return Math.max(0, 1 - Math.abs(r - T.DUE_FIT_R) / T.DUE_FIT_R)
  }
  const byId = new Map(words.map((w) => [w.id, w]))
  const learnedIds = new Set(learnedWords.map((w) => w.id))
  const know = (id: string) => {
    if (learnedIds.has(id)) return 1
    const w = byId.get(id)
    if (!w) return 0
    if (w.status === 'known') return 1
    if (!model.ready) return w.level === 'A1' || w.level === 'A2' ? 1 : 0
    return knowProb(model, w)
  }
  return { settings, state, learned: learnedWords.map((w) => ({ w, fit: fit(w) })), lex, know, translateRecent: new Set(recent) }
}

/** 최근 문장을 이만큼까지 줄여 가며 판을 채운다. 마지막 값은 바로 앞 판의 문장(8개)은 다시 나오지 않을 만큼 */
const KEEP_RECENT = [40, 20, 10]

/**
 * 판이 모자라면 오래전에 낸 문장부터 다시 낸다 (12/28).
 * 예전엔 최근 문장(seen 80 + pseen 120)을 모두 빼기만 해서, 배운 단어가 120개여도 대여섯 판 뒤엔 새 단어를 배울 때까지 「낼 문장이 없어요」였다.
 * 상자에서 기다리는 문장은 제 날짜에 다시 나오니 새 문항으로는 내지 않는다
 */
export function fillRound<R extends { items: unknown[] }>(state: ComposeState, size: number, run: (st: ComposeState, keep: number) => R): R {
  let best = run(state, Infinity)
  for (const keep of KEEP_RECENT) {
    if (best.items.length >= size) break
    const r = run({ ...state, seen: [...Object.keys(state.box), ...state.seen.slice(-keep)], pseen: (state.pseen ?? []).slice(-keep) }, keep)
    if (r.items.length > best.items.length) best = r
  }
  // 그래도 절반이 안 되면 방금 낸 문장까지 (배운 단어가 서른 남짓일 때)
  if (best.items.length < size / 2) {
    const r = run({ ...state, seen: Object.keys(state.box), pseen: [] }, 0)
    if (r.items.length > best.items.length) best = r
  }
  return best
}

/** 한 판 만들기. shift = 시작 창의 「한 단 쉽게 / 어렵게」 (그 판에만, 단은 안 바꿈) */
export async function buildComposeRound(shift: -1 | 0 | 1 = 0, now = Date.now()): Promise<BuildResult> {
  const p = await loadPool(now)
  const lv = roundLv(p.state, shift)
  if ('short' in p) return { items: [], lv, state: p.state, blocked: { learned: p.short, need: T.MIN_LEARNED } }
  const need = sampleNeed(p.state.gp, now)
  const translated = [...p.translateRecent]
  const round = fillRound(p.state, T.ROUND_SIZE, (state, keep) =>
    selectRound({
      learned: p.learned,
      lex: p.lex, know: p.know, state, need, lv,
      translateRecent: keep === Infinity ? p.translateRecent : new Set(keep ? translated.slice(-keep) : []),
      goalLevels: p.settings.goalLevels,
      today: dayKey(new Date(now)),
      rng: Math.random,
    }),
  )
  return { ...round, state: p.state, lex: p.lex }
}

/**
 * 연습 꼴 한 판 (12/12): 듣고 쓰기 · 틀린 곳 고치기. shift = 듣고 쓰기의 「짧게 / 길게」 (그 판에만).
 * 문항 고르기는 practice.ts 의 순수 함수 — 여기서는 재료만 모아 넘긴다.
 */
export async function buildPracticeRound(mode: Mode, shift: -1 | 0 | 1 = 0, now = Date.now(), focus?: GP): Promise<BuildResult> {
  const p = await loadPool(now)
  const band = mode === 'fast' ? fastBand(p.state) : dictBand(p.state, mode === 'dict' ? shift : 0)
  const lv = (mode === 'dict' ? 5 : mode === 'fast' ? 2 : 3) as Lv
  if ('short' in p) return { items: [], lv, mode, band, state: p.state, blocked: { learned: p.short, need: T.MIN_LEARNED } }
  const learnedIds = new Set(p.learned.map((x) => x.w.id))
  const fitOf = new Map(p.learned.map((x) => [x.w.id, x.fit]))
  const inp = {
    cands: p.learned.flatMap(({ w }) => candidatesOf(w, p.lex, learnedIds, p.know, false)),
    fit: (id: string) => fitOf.get(id) ?? T.DUE_FIT_NONE,
    lex: p.lex, state: p.state, goalLevels: p.settings.goalLevels, rng: Math.random,
  }
  if (mode === 'fast') {
    const fast = selectFast({ log: await getKV<ComposeLogRow[]>(LOG_KEY, []), cands: inp.cands, lex: p.lex, band, now, rng: Math.random })
    return { items: fast.items, lv, mode, band, state: p.state, lex: p.lex, ...(fast.items.length ? {} : { fastShort: { have: fast.have, need: T.FAST_MIN } }) }
  }
  const need = sampleNeed(mode === 'dict' ? (p.state.px?.dict?.gp ?? {}) : p.state.gp, now)
  const { items } = fillRound(p.state, mode === 'dict' ? T.DICT_SIZE : T.FIX_SIZE, (state) => ({
    items: mode === 'dict' ? selectDict({ ...inp, state, need }, band) : selectFix({ ...inp, state, need }, focus),
  }))
  // focus = 고치기를 한 지점에 모아 냈음 (시작 창 한 줄)
  return { items, lv, mode, band, state: p.state, lex: p.lex, ...(mode === 'fix' && focus ? { focus } : {}) }
}

export interface AnswerInput {
  item: RoundItem
  res: Res | 'self'
  diffs: Diff[]
  ms: number
  hint?: boolean
  /** L4 쓰는 칸 · L5 쓴 문장 (틀렸거나 self 일 때만 남긴다) */
  typed?: string
  /** 듣고 쓰기: 들은 횟수 */
  plays?: number
  /** 빠르게 다시: 시간 한도를 넘김 */
  over?: boolean
}

// 빠르게 연달아 풀어도 기록이 섞이지 않게 차례로 쓴다 (해석 연습과 같은 방식)
let saving: Promise<unknown> = Promise.resolve()

/**
 * 화면의 「다음」 단추용 자물쇠 (12/12 QA N1): 기록(recordAnswer)을 기다리는 사이 단추를 또 누르면 같은 문항이 두 번 남았다.
 * 잠긴 동안 들어온 부름은 버린다. 풀기는 부른 쪽 몫 — 화면은 다음 문항이 그려진 뒤에 푼다. fn 이 실패하면 다시 누를 수 있게 바로 푼다
 */
export async function lockedRun(lock: { current: boolean }, fn: () => Promise<void>): Promise<void> {
  if (lock.current) return
  lock.current = true
  try {
    await fn()
  } catch (e) {
    lock.current = false
    throw e
  }
}

/** 조각 수 · 칸 수 (느림 기준) */
export const partsOf = (it: Item): number => (it.lv <= 3 ? it.chips.length : it.lv === 4 ? it.slots.length : it.ans.length)

/** 문항 하나 기록: 약점 수 · 단 · 상자 · 최근 문장 + 기록 한 줄. 돌려준 값 = 고친 상태 */
export function recordAnswer(a: AnswerInput, now = Date.now()): Promise<ComposeState> {
  // 상태·기록·해석 최근 목록을 한 트랜잭션으로 (Duet C9: 사이에 앱이 꺼지면 약점 수만 바뀌고 기록 줄이 없어 나중 다시 셈과 어긋났다)
  const run = saving.then(() => db.transaction('rw', db.kv, async () => {
    const today = dayKey(new Date(now))
    let st = await loadComposeState()
    const { item } = a
    // 연습 꼴: 단 · 상자 · 최근 문장(seen)은 그대로 두고 따로 둔 칸에만 쓴다
    if (item.mode) {
      // 그 판 끝에 한 번 더 낸 문항(again)은 기록 줄만 남기고 셈에는 안 넣는다 (만들기와 같음)
      if (item.kind !== 'again') {
        st = recordPractice(st, item, item.mode, { res: a.res, diffs: a.diffs, ms: a.ms, hint: a.hint, over: a.over }, now, today)
        await setKV(STATE_KEY, st)
      }
      const row: ComposeLogRow = { at: now, d: today, key: item.key, lv: item.lv, res: a.res, ms: Math.round(a.ms), stake: item.stake, m: item.mode }
      if (a.diffs.length) row.diffs = a.diffs.map((d): [GP, string] | [GP, string, 0] => (d.hard ? [d.gp, d.sub] : [d.gp, d.sub, 0]))
      if (a.hint) row.hint = true
      if (item.kind === 'again') row.retry = true
      if (a.typed && a.res !== 'ok') row.typed = a.typed
      if (a.plays) row.plays = a.plays
      if (a.over) row.over = true
      const log = await getKV<ComposeLogRow[]>(LOG_KEY, [])
      log.push(row)
      await setKV(LOG_KEY, log.slice(-T.LOG_MAX))
      const tr = (await getKV<string[]>(TRANSLATE_RECENT_KEY, [])).filter((k) => k !== item.key)
      tr.push(item.key)
      await setKV(TRANSLATE_RECENT_KEY, tr.slice(-TRANSLATE_RECENT_MAX))
      return st
    }
    // 약점 수: 힌트·self·바로 한 번 더(again)는 안 센다. 상자에서 다시 낸 문항은 절반 무게
    if (!a.hint && a.res !== 'self' && item.kind !== 'again') st = { ...st, gp: updateGp(st.gp, item.stake, a.diffs, now, item.kind === 'retry' ? T.RETRY_WEIGHT : 1) }
    st = pushOutcome(st, { lv: item.lv, res: a.res, ms: a.ms, parts: partsOf(item), hint: a.hint, retry: item.kind !== 'new' })
    st.box = updateBox(st.box, item.key, a.res, item.lv, today, item.kind)
    if (item.kind === 'new') st.seen = [...st.seen.filter((k) => k !== item.key), item.key].slice(-T.SEEN_MAX)
    st.items = (st.items ?? 0) + 1
    await setKV(STATE_KEY, st)
    const row: ComposeLogRow = { at: now, d: today, key: item.key, lv: item.lv, res: a.res, ms: Math.round(a.ms), stake: item.stake }
    if (a.diffs.length) row.diffs = a.diffs.map((d): [GP, string] | [GP, string, 0] => (d.hard ? [d.gp, d.sub] : [d.gp, d.sub, 0]))
    if (a.hint) row.hint = true
    if (item.kind !== 'new') row.retry = true
    if (item.kind === 'again') row.again = true
    if (a.typed && a.res !== 'ok') row.typed = a.typed
    const log = await getKV<ComposeLogRow[]>(LOG_KEY, [])
    log.push(row)
    await setKV(LOG_KEY, log.slice(-T.LOG_MAX))
    // 해석 연습 최근 목록에도 (방금 만든 문장을 바로 해석하라고 내지 않게, 문서 8.4)
    if (!item.colloc) {
      const tr = (await getKV<string[]>(TRANSLATE_RECENT_KEY, [])).filter((k) => k !== item.key)
      tr.push(item.key)
      await setKV(TRANSLATE_RECENT_KEY, tr.slice(-TRANSLATE_RECENT_MAX))
    }
    return st
  }))
  saving = run.catch(() => {})
  return run
}

/** 한 판 끝 (scores = 처음 낸 문항들의 점수) */
export function finishComposeRound(scores: number[], wasJustUp: boolean, now = Date.now()): Promise<ComposeState> {
  const run = saving.then(async () => {
    const st = finishRound(await loadComposeState(), scores, dayKey(new Date(now)), wasJustUp)
    await setKV(STATE_KEY, st)
    return st
  })
  saving = run.catch(() => {})
  return run
}

/** 연습 꼴 한 판 끝: 판 수만 올린다 (하루 판 수 · 첫 판 뛰어오르기와 상관없다) */
export function finishPracticeRound(mode: Mode, now = Date.now()): Promise<ComposeState> {
  const run = saving.then(async () => {
    const st = finishPractice(await loadComposeState(), mode, dayKey(new Date(now)))
    await setKV(STATE_KEY, st)
    return st
  })
  saving = run.catch(() => {})
  return run
}

/* ---------------- 공부 기록 되돌리기 (srs/reset.ts 가 부른다, 12/12 QA N2) ---------------- */

/** 기록 줄이 그 날짜들(from~to, 둘 다 포함)에 드는가 */
const inDays = (d: string | undefined, from: string, to: string) => d !== undefined && d >= from && d <= to

/** 그 날짜들의 기록 줄 수 (되돌리기 전에 보여 줄 숫자) */
export async function countComposeLog(from: string, to: string): Promise<number> {
  return (await getKV<ComposeLogRow[]>(LOG_KEY, [])).filter((r) => inDays(r.d, from, to)).length
}

/**
 * 기록 줄로 약점 수를 처음부터 다시 계산한다 — recordAnswer · recordPractice 와 같은 규칙:
 * 힌트 · self · 그 판 끝의 한 번 더(again)는 빼고, 상자에서 다시 낸 문항과 고치기는 절반 무게, 듣고 쓰기는 따로(dict).
 * 만들기 줄의 retry 표시는 「상자에서 다시」와 「한 번 더」를 가르지 않는다 → 같은 날 같은 문장이 앞에 있으면 한 번 더로 본다
 * (상자 문장은 빨라도 다음 날 다시 나온다). 자정을 넘긴 판은 날이 달라 12/28 부터 again 을 따로 적는다
 */
export function replayGp(log: ComposeLogRow[]): { gp: ComposeState['gp']; dict: ComposeState['gp'] } {
  let gp: ComposeState['gp'] = {}
  let dict: ComposeState['gp'] = {}
  const made = new Set<string>()
  for (const r of log) {
    const diffs = (r.diffs ?? []).map((d) => ({ gp: d[0], hard: d.length === 2 }))
    const counted = !r.hint && r.res !== 'self'
    if (r.m) {
      if (r.retry || !counted) continue
      if (r.m === 'fix') gp = updateGp(gp, r.stake, diffs, r.at, T.FIX_WEIGHT)
      else if (r.m === 'dict') dict = updateGp(dict, r.stake, diffs, r.at)
      continue
    }
    const again = r.again || (!!r.retry && made.has(`${r.d}|${r.key}`))
    made.add(`${r.d}|${r.key}`)
    if (again || !counted) continue
    gp = updateGp(gp, r.stake, diffs, r.at, r.retry ? T.RETRY_WEIGHT : 1)
  }
  return { gp, dict }
}

/**
 * 그 날짜들의 문장 만들기를 없던 일로: 기록 줄을 지우고, 약점 수는 남은 줄로 다시 계산하고,
 * 그 날짜의 하루 판 수와 연습 꼴의 「오늘 했어요」 표시를 지운다. 지운 줄 수를 돌려준다.
 * 단 · 틀린 문장 상자 · 최근 문장 · 푼 문항 수 · 판 수는 그대로 둔다 (기록 줄만으로는 그 전 값을 알 수 없다).
 * 되돌리기(srs/reset.ts)의 거래 안에서 부르므로 줄(saving)을 서지 않는다: 그 줄이 같은 표를 기다리면 서로 멈춘다
 */
export async function dropComposeDays(from: string, to: string): Promise<number> {
  const log = await getKV<ComposeLogRow[]>(LOG_KEY, [])
  const left = log.filter((r) => !inDays(r.d, from, to))
  const st = await loadComposeState()
  const modes = (['dict', 'fix', 'fast'] as Mode[]).filter((m) => inDays(st.px?.[m]?.d, from, to))
  const dropped = log.length - left.length
  // 건드릴 것이 없으면 쓰지 않는다 (문장 만들기를 안 해 본 사람에게 빈 상태를 만들지 않는다)
  if (!dropped && !modes.length && !inDays(st.day?.d, from, to)) return 0
  const next: ComposeState = { ...st }
  if (inDays(st.day?.d, from, to)) delete next.day
  if (st.px) {
    next.px = { ...st.px }
    for (const m of modes) {
      const { d: _d, ...rec } = st.px[m]!
      next.px[m] = rec
    }
  }
  if (dropped) {
    // 기록 줄은 최근 LOG_MAX 개만 남지만, 그보다 오래된 줄은 반감기 30일로 이미 거의 0 이다
    const { gp, dict } = replayGp(left)
    next.gp = gp
    if (next.px?.dict) next.px.dict = { ...next.px.dict, gp: dict }
    await setKV(LOG_KEY, left)
  }
  await setKV(STATE_KEY, next)
  return dropped
}

/** 시작 창 설정 고치기 (직접 쓰기 켜기, L5 물음 표시) */
export function patchComposeState(p: Partial<ComposeState>): Promise<ComposeState> {
  const run = saving.then(async () => {
    const st = { ...(await loadComposeState()), ...p }
    await setKV(STATE_KEY, st)
    return st
  })
  saving = run.catch(() => {})
  return run
}
