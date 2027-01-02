import type { SessionStats } from './scoreFx'
import pseudowords from '@/data/pseudowords.json'
import { allWords, db, getKV, setKV } from '@/db/db'
import { LEVELS, type CardRow, type FilterBatch, type Level, type PlacementResult, type Settings, type Word } from '@/data/types'
import { FAST_MAX_MISS, FAST_MORE, FAST_SAMPLE, fastVerdict } from '@/srs/scoreLevel'
import { shuffle } from '@/lib/utils'
import { getSettings, newCardRows } from '@/srs/session'
import { schedulerPromise } from '@/srs/scheduler'
import { knowProb, learnerModel, wordDifficulty, type LearnerModel } from '@/srs/model'
import type { MeaningCheckResult } from './MeaningCheck'

/*
 * 단어 체크: 가짜 단어를 섞은 Yes/No 어휘 시험 (Meara 방식).
 * 가짜 단어에 "안다"고 답한 비율(오경보율 f)로 실제 단어 정답률 h 를 보정한다.
 *   보정 정답률 = (h - f) / (1 - f)
 * DET Read and Select 와 같은 형식(한 단어씩 5초)이라 실전 연습도 된다.
 */

export interface YesNoItem {
  text: string
  real: boolean
  word?: Word
  /** 빈도 띠 (12/12): 그 수준에서 흔한 절반 hi · 드문 절반 lo */
  band?: FastBand
  /** 빠른 거르기에서 수준은 통과 못 했고 흔한 절반만 따로 더 물은 문항 (수준 판정에는 안 넣는다) */
  salvage?: boolean
}

/* ---------- 빈도 띠 (12/12) ----------
 * 한 수준 안에서도 흔한 단어와 드문 단어는 아는 정도가 다르다. 수준마다 난이도(수준 + 길이 − 빈도, srs/model.ts wordDifficulty)의
 * 가운데값으로 둘로 나눈다: 쉬운(흔한) 절반 hi · 어려운(드문) 절반 lo. 내 기록과 상관없이 단어 자료만으로 정해지니 언제 재도 같다.
 * - 어휘량 재기 · 빠른 거르기 표본을 두 띠에서 반반 뽑는다 (무작위로만 뽑으면 한쪽으로 쏠릴 수 있다)
 * - 빠른 거르기: 수준이 통과 못 해도 흔한 절반이 통과하면 그 절반만 한꺼번에 뺀다
 */
export type FastBand = 'hi' | 'lo'
type BandWord = Pick<Word, 'level' | 'lemma' | 'fz'>

/** 수준마다 난이도의 가운데값 (앱에 들어 있는 단어 전체로 — 직접 넣은 단어는 뺀다) */
export function levelCuts(words: BandWord[]): Partial<Record<Level, number>> {
  const out: Partial<Record<Level, number>> = {}
  for (const lv of LEVELS) {
    const xs = words.filter((w) => w.level === lv).map((w) => wordDifficulty(w)).sort((a, b) => a - b)
    if (xs.length) out[lv] = xs[Math.floor((xs.length - 1) / 2)]
  }
  return out
}

export function bandOf(w: BandWord, cuts: Partial<Record<Level, number>>): FastBand {
  const cut = w.level ? cuts[w.level] : undefined
  return cut !== undefined && wordDifficulty(w) > cut ? 'lo' : 'hi'
}

async function loadCuts(): Promise<Partial<Record<Level, number>>> {
  return levelCuts(await db.words.where('source').anyOf('seed', 'oxford').toArray())
}

/** 두 띠에서 반반 n개 (한쪽이 모자라면 다른 쪽에서 채운다) */
function stratified(pool: Word[], n: number, cuts: Partial<Record<Level, number>>): Word[] {
  const hi = shuffle(pool.filter((w) => bandOf(w, cuts) === 'hi'))
  const lo = shuffle(pool.filter((w) => bandOf(w, cuts) === 'lo'))
  const nHi = Math.min(hi.length, Math.max(Math.ceil(n / 2), n - lo.length))
  return [...hi.slice(0, nHi), ...lo.slice(0, n - nHi)]
}

export interface YesNoAnswer {
  item: YesNoItem
  yes: boolean
  ms: number
}

export const TIME_LIMIT_MS = 5_000

/**
 * X_Lex 와 같은 채점 (12/7): 아는 비율 − 가짜에 안다고 한 비율. Milton 등급 경계(2750·3250·3750·4500)가
 * 이 척도(5000·(h−f))로 만들어져서, 등급·DET 쪽 숫자는 이걸로 센다
 */
export function xlexRate(hit: number, falseAlarm: number): number {
  return Math.max(0, Math.min(1, hit - falseAlarm))
}

export function correctedRate(hit: number, falseAlarm: number): number {
  if (falseAlarm >= 1) return 0
  return Math.max(0, Math.min(1, (hit - falseAlarm) / (1 - falseAlarm)))
}

function pickPseudo(n: number): YesNoItem[] {
  return shuffle(pseudowords as string[])
    .slice(0, n)
    .map((text) => ({ text, real: false }))
}

export function falseAlarmRate(answers: YesNoAnswer[]): number {
  const fake = answers.filter((a) => !a.item.real)
  return fake.length ? fake.filter((a) => a.yes).length / fake.length : 0
}

/* ---------- 어휘량 재기 (수준별 표본) ---------- */

const PER_LEVEL = 12

export async function buildPlacement(): Promise<YesNoItem[]> {
  const all = await db.words.where('source').anyOf('seed', 'oxford').toArray()
  const items: YesNoItem[] = []
  // 12/12: 수준마다 흔한 절반 6개 · 드문 절반 6개 (무작위 12개는 한쪽으로 쏠리면 그 수준값이 흔들린다)
  const cuts = levelCuts(all)
  for (const lv of LEVELS) {
    const pool = all.filter((w) => w.level === lv)
    items.push(...stratified(pool, PER_LEVEL, cuts).map((w) => ({ text: w.lemma, real: true, word: w, band: bandOf(w, cuts) })))
  }
  // 가짜 단어 30개 (12/7: 18개 → 30개, LexTALE 처럼 셋 중 하나 꼴). 적으면 오경보율이 한두 개에 크게 흔들린다
  return shuffle([...items, ...pickPseudo(Math.max(30, Math.round(items.length * 0.5)))])
}

/** 뜻 확인이 이보다 적으면 뜻 보정을 하지 않는다 (12/10 F7: 한 문제만 풀고 저장하면 모든 수준이 0.45배가 되던 것) */
export const MEANING_CHECK_MIN = 5

/**
 * 뜻 확인 비율: 안다고 한 단어 중 뜻까지 맞힌 비율 — 전체 10개로 한 번만 낸다 (12/10 결정 ⑤: 예전엔 수준마다 2~3개라
 * 한 문제 틀리면 그 수준만 0.625 배가 되어 빠른 거르기가 되돌려지곤 했다). 조금 누그러뜨린다 ((맞힘+1)/(물음+1.2))
 */
function meaningRate(checks: MeaningCheckResult[]): number {
  return checks.length ? Math.min(1, (checks.filter((c) => c.ok).length + 1) / (checks.length + 1.2)) : 1
}

/*
 * 「본 적만 있는 단어」 거르기 (12/12). 「안다」고 한 답을 둘로 나눈다:
 *   위험한 답 = 오래 망설였거나 어려운(드문 · 높은 수준) 단어 — 「어디서 본 것 같다」가 여기 몰린다
 *   또렷한 답 = 바로 답한 쉬운 단어
 * 뜻 확인 10개 중 6개를 위험한 답에서, 4개를 또렷한 답에서 묻고 통과율을 따로 센다. 수준값에는 그 수준의 「안다」가
 * 위험한 답 몇 개 · 또렷한 답 몇 개였는지에 맞춰 곱한다 → 망설인 답이 많은 어려운 수준이 더 깎이고 쉬운 수준은 덜 깎인다.
 * (예전엔 무작위 10개의 통과율 하나를 모든 수준에 똑같이 곱했다)
 */
const realYes = (answers: YesNoAnswer[]) => answers.filter((a) => a.item.real && a.yes && a.item.word)

/** 「안다」고 한 답 중 위험한 절반의 단어 id: 걸린 시간 순위 + 난이도 순위가 높은 쪽 */
export function riskyYes(answers: YesNoAnswer[]): Set<string> {
  const yes = realYes(answers)
  if (yes.length < 2) return new Set()
  const rankOf = (key: (a: YesNoAnswer) => number) => {
    const order = yes.map((a, i) => ({ i, k: key(a) })).sort((x, y) => x.k - y.k || x.i - y.i)
    const r: number[] = []
    order.forEach((o, pos) => (r[o.i] = pos))
    return r
  }
  const byMs = rankOf((a) => a.ms)
  const byHard = rankOf((a) => wordDifficulty(a.item.word!))
  return new Set(
    yes
      .map((a, i) => ({ id: a.item.word!.id, score: byMs[i] + byHard[i], i }))
      .sort((x, y) => y.score - x.score || y.i - x.i)
      .slice(0, Math.floor(yes.length / 2))
      .map((x) => x.id),
  )
}

/** 뜻 확인에 낼 단어: 위험한 답에서 6할, 또렷한 답에서 4할 (띠 안에서는 무작위 — 통과율을 띠마다 따로 세려고) */
export function pickRiskyForCheck(answers: YesNoAnswer[], n = 10): Word[] {
  const yes = realYes(answers).map((a) => a.item.word!).filter((w) => w.ko)
  const risky = riskyYes(answers)
  const r = shuffle(yes.filter((w) => risky.has(w.id)))
  const c = shuffle(yes.filter((w) => !risky.has(w.id)))
  const nR = Math.min(r.length, Math.max(Math.round(n * 0.6), n - c.length))
  return shuffle([...r.slice(0, nR), ...c.slice(0, n - nR)])
}

/** 띠 통과율: 문제 수가 적으니 전체 통과율 쪽으로 조금 당긴다 (전체 통과율 2문제 몫) */
const MEANING_PULL = 2
function meaningByLevel(answers: YesNoAnswer[], checks: MeaningCheckResult[]): { of: (lv: Level) => number; risky: [number, number]; clear: [number, number] } {
  const all = meaningRate(checks)
  const risky = riskyYes(answers)
  const split = (on: boolean) => {
    const cs = checks.filter((c) => risky.has(c.wordId) === on)
    const ok = cs.filter((c) => c.ok).length
    return { n: cs.length, ok, rate: Math.min(1, (ok + MEANING_PULL * all) / (cs.length + MEANING_PULL)) }
  }
  const r = split(true)
  const c = split(false)
  // 또렷한 답이 위험한 답보다 더 많이 틀린 것으로 나오면(문제가 4~6개뿐이라 생기는 우연) 나누지 않고 전체 통과율 하나로 —
  // 쉬운 수준이 한두 문제로 크게 깎이지 않게 (12/10 결정 ⑤ 와 같은 까닭)
  if (c.rate < r.rate) r.rate = c.rate = all
  const yes = realYes(answers)
  return {
    of: (lv) => {
      const mine = yes.filter((a) => a.item.word!.level === lv)
      if (!mine.length) return all
      const nR = mine.filter((a) => risky.has(a.item.word!.id)).length
      return (nR * r.rate + (mine.length - nR) * c.rate) / mine.length
    },
    risky: [r.n, r.ok],
    clear: [c.n, c.ok],
  }
}

/** 수준값을 쉬운 수준부터 내려가게(단조) 다듬는다 — 시작 수준을 정할 때만 (12/10 R5: A1 0.80 · A2 0.95 면 둘을 평균해 0.875) */
export function monotoneLevels(xs: number[]): number[] {
  // 위반 이웃 묶기 (pool adjacent violators), 쉬운 쪽이 더 높거나 같아야 한다
  const blocks: { sum: number; n: number }[] = []
  for (const x of xs) {
    blocks.push({ sum: x, n: 1 })
    while (blocks.length > 1 && blocks[blocks.length - 2].sum / blocks[blocks.length - 2].n < blocks[blocks.length - 1].sum / blocks[blocks.length - 1].n) {
      const b = blocks.pop()!
      blocks[blocks.length - 1].sum += b.sum
      blocks[blocks.length - 1].n += b.n
    }
  }
  return blocks.flatMap((b) => Array(b.n).fill(b.sum / b.n))
}

/** partial: 중간에 저장하고 나간 재기 — 표본이 적어 흔들리니 지난 빠른 거르기를 저절로 되돌리지 않는다 (12/10 F7) */
export async function scorePlacement(answers: YesNoAnswer[], checks: MeaningCheckResult[] = [], opts: { partial?: boolean } = {}): Promise<PlacementResult> {
  const f = falseAlarmRate(answers)
  const levels: Partial<Record<Level, number>> = {}
  const meaning = checks.length >= MEANING_CHECK_MIN ? meaningByLevel(answers, checks) : null
  for (const lv of LEVELS) {
    const real = answers.filter((a) => a.item.real && a.item.word?.level === lv)
    if (!real.length) continue
    // 알아보기(안다) 비율에 뜻 확인 비율을 곱한다 — 「본 적은 있는데 뜻은 모름」을 빼려고 (12/12: 수준마다 위험한 답 몫에 맞춰)
    levels[lv] = xlexRate(real.filter((a) => a.yes).length / real.length, f) * (meaning ? meaning.of(lv) : 1)
  }
  const present = LEVELS.filter((l) => levels[l] !== undefined)
  const smooth = monotoneLevels(present.map((l) => levels[l] ?? 0))
  const startLevel = present.find((_, i) => smooth[i] < 0.85) ?? present[present.length - 1] ?? 'B2'

  // 어휘량 추정은 Oxford 목록이 들어온 뒤에만 의미가 있다. ± 범위(95%): 이항 표준오차 셋을 더한다 (3차 B6: 앞의 것만 넣어 15~20% 좁았다)
  // 수준마다 표본 n개의 「안다」 비율 + 가짜 단어 비율(모든 수준에 같이 걸림) + 뜻 확인 통과율(모든 수준에 같이 걸림)
  const oxford = await db.words.where('source').equals('oxford').toArray()
  let estimatedWords: number | null = null
  let estimatedRange: number | undefined
  if (oxford.length >= 1000) {
    const size = (l: Level) => oxford.filter((w) => w.level === l).length
    estimatedWords = Math.round(present.reduce((sum, l) => sum + (levels[l] ?? 0) * size(l), 0))
    const binom = (p: number, n: number) => (n ? (p * (1 - p)) / n : 0)
    let v = 0
    let perFake = 0
    let perMeaning = 0
    for (const l of present) {
      const real = answers.filter((a) => a.item.real && a.item.word?.level === l)
      const hit = real.filter((a) => a.yes).length / real.length
      const m = meaning ? meaning.of(l) : 1
      v += (size(l) * m) ** 2 * binom(hit, real.length)
      if (hit > f) perFake += size(l) * m
      perMeaning += size(l) * xlexRate(hit, f)
    }
    v += perFake ** 2 * binom(f, answers.filter((a) => !a.item.real).length)
    if (meaning) v += perMeaning ** 2 * binom(meaningRate(checks), checks.length)
    estimatedRange = Math.round((1.96 * Math.sqrt(v)) / 10) * 10
  }
  const result: PlacementResult = {
    at: Date.now(),
    levels,
    falseAlarm: f,
    startLevel,
    estimatedWords,
    ...(estimatedRange !== undefined ? { estimatedRange } : {}),
    ...(meaning ? { meaningCheck: { asked: checks.length, correct: checks.filter((c) => c.ok).length, risky: meaning.risky, clear: meaning.clear } } : {}),
    ...(opts.partial ? { partial: true } : {}),
    // 문항별 답 (12/10 R5): [단어 id(가짜 단어는 글자), 안다, 걸린 ms] — 빈도로 난이도를 맞출 때 가장 깨끗한 자료
    items: answers.map((a) => [a.item.word?.id ?? `~${a.item.text}`, a.yes ? 1 : 0, Math.round(a.ms)] as [string, 0 | 1, number]),
  }
  // 지난 빠른 거르기와 견주기: 이번에 수준이 낮아졌으면 그때 한꺼번에 뺀(아직 확인 안 한) 단어를 다시 거를지 묻는다
  // (12/10 결정 ⑤: 예전엔 저절로 되돌렸다 — 다 아는 수준도 재기 한 번에 열에 하나꼴로 75% 밑으로 나온다). 결과 화면이 revertLow 로 되돌린다
  if (!opts.partial) {
    const low = await lowBatches(result)
    if (low.length) result.lowBatches = low
  }
  const history = await getKV<PlacementResult[]>('placements', [])
  await setKV('placements', [...history, result])
  return result
}

/* ---------- 빠른 거르기 (목표 단어 하나하나) ---------- */

export const SCREEN_BATCH = 50 // 한 판: 뜻을 떠올리고 뒤집어 스스로 채점 (한 장 5~8초)

/**
 * 거르기 = 5천 개 1차 분류 (12/7): 목표 수준만이 아니라 전체 단어를, 아직 거르지 않은 것만 쉬운 수준(A1)부터.
 * 맞았어요 → 아는 단어로 빼고, 틀렸어요·모름 → 「먼저 외울 단어」로 표시 (Word.screened).
 * 뜻을 뒤집어 직접 채점하니 가짜 단어는 섞지 않는다. 직접 넣은 단어는 외우려고 넣은 것이니 거르지 않는다
 */
export function screenable(w: Word): boolean {
  return w.status === 'new' && !!w.ko && !w.screened && w.source !== 'user'
}

/**
 * 거르기 한 판 개수 「자동」: 지난 거르기에서 잰 한 장 평균 시간(screenPace)으로 5분쯤 걸리는 만큼, 30~100개 (10개 단위).
 * 아직 재 본 적이 없으면 50개
 */
export function autoScreenBatch(paceMs: number): number {
  if (!paceMs) return SCREEN_BATCH
  return Math.max(30, Math.min(100, Math.round(300_000 / paceMs / 10) * 10))
}

/** 이번 판 한 장 평균 시간을 지난 기록과 섞어 저장 (오래 멈춘 장은 30초로 자른다) */
export async function recordScreenPace(msList: number[]): Promise<void> {
  if (msList.length < 5) return
  const avg = msList.reduce((s, m) => s + Math.min(m, 30_000), 0) / msList.length
  const old = await getKV<number>('screenPace', 0)
  await setKV('screenPace', old ? old * 0.6 + avg * 0.4 : avg)
}

export async function buildScreening(n = SCREEN_BATCH): Promise<YesNoItem[]> {
  const pool = (await db.words.where('status').equals('new').toArray()).filter(screenable)
  const s = await getSettings()
  const m = s.adaptive !== false ? await learnerModel(s) : null
  return shuffle(screeningOrder(pool, m, s.goalLevels).slice(0, n).map((w) => ({ text: w.lemma, real: true, word: w })))
}

/** 하나씩 거르기에 낼 알 확률 범위 (12/9 C2): 이 밖은 거르지 않는다 */
export const SCREEN_P_MIN = 0.3
export const SCREEN_P_MAX = 0.95

/**
 * 하나씩 거르기 순서 (12/9 C2). 실력 모델이 준비됐으면(기록이 충분) 알 확률 p 로 나눈다:
 * - p ≥ 0.95: 거의 확실히 안다 → 하나씩 거르기에 안 낸다 (빠른 거르기 표본 대상, 학습 중엔 「알아요」로 빠르게)
 * - 0.3 ≤ p < 0.95: 하나씩 거르기. 목표 수준 먼저, 그 안에서 p 가 0.5 에 가까운 단어부터 (답 하나가 주는 정보가 가장 큼)
 * - p < 0.3: 거의 확실히 모른다 → 거르지 않고 새 단어로 바로 배운다
 * 3차 A1 (사용자 결정 ①): 목표 수준은 위 문턱(0.95) 없이 내고 알 확률 **높은 것부터** — 같은 시간에 「아는 단어」가 가장 많이 나오는 순서.
 *   (0.5 에 가까운 것부터는 모델을 빨리 맞추는 순서라 목표 밖 수준에만 남긴다. 예전엔 「아마 아는 목표 단어」가 어디에서도 안 나와
 *   새 단어로 남은 채 목표 숫자에서 빠졌다)
 * 모델이 준비 안 됐으면 예전처럼 쉬운 수준(A1)부터.
 */
export function screeningOrder(pool: Word[], m: Pick<LearnerModel, 'ready' | 'theta' | 'delta' | 'freqCoef'> | null, goal: Level[]): Word[] {
  const lv = (w: Word) => (w.level ? LEVELS.indexOf(w.level) : 99)
  if (!m?.ready) return [...pool].sort((a, b) => lv(a) - lv(b) || a.priority - b.priority)
  const p = new Map(pool.map((w) => [w.id, knowProb(m, w)]))
  const isGoal = (w: Word) => !!w.level && goal.includes(w.level)
  const goalWords = pool.filter((w) => isGoal(w) && p.get(w.id)! >= SCREEN_P_MIN).sort((a, b) => p.get(b.id)! - p.get(a.id)! || a.priority - b.priority)
  const rest = pool
    .filter((w) => !isGoal(w) && p.get(w.id)! >= SCREEN_P_MIN && p.get(w.id)! < SCREEN_P_MAX)
    .sort((a, b) => Math.abs(p.get(a.id)! - 0.5) - Math.abs(p.get(b.id)! - 0.5) || a.priority - b.priority)
  return [...goalWords, ...rest]
}

/**
 * 아직 안 거른 목표 단어와 그 알 확률 (3차 A1): 실력 모델이 준비됐으면 모델의 알 확률, 아니면 마지막 어휘량 재기의 수준 비율.
 * 하나씩 거르기에 나오는 단어(알 확률 0.3 이상)만 — 그 밑은 거르지 않고 바로 배운다
 */
export async function unscreenedGoal(s: Settings): Promise<{ word: Word; p: number }[]> {
  const pool = (await allWords()).filter((w) => w.status === 'new' && screenable(w) && !!w.level && s.goalLevels.includes(w.level))
  const m = s.adaptive !== false ? await learnerModel(s) : null
  const last = (await getKV<PlacementResult[]>('placements', [])).at(-1)
  const pOf = (w: Word) => (m?.ready ? knowProb(m, w) : (last?.levels[w.level as Level] ?? 0))
  return pool.map((word) => ({ word, p: pOf(word) })).filter((x) => x.p >= SCREEN_P_MIN)
}

/* ---------- 빠른 거르기 (12/7): 시험 점수로 거의 다 알 수준을 표본 확인 → 한꺼번에 ---------- */

export interface FastLevelResult {
  level: Level
  asked: number
  ok: number
  passed: boolean
  /** 한꺼번에 아는 단어로 뺀 수 */
  bulk: number
  /** 저장한 기록 id (db.batches) */
  batchId?: string
  /** 12/12: 수준은 통과 못 했지만 흔한 절반만 통과해 뺀 것 (확인한 수 · 맞힌 수 · 뺀 수) */
  band?: { asked: number; ok: number; bulk: number; batchId: string }
}

/** 빠른 거르기 근거: 어휘량 재기(그 시각·수준별 정답률) 또는 예전 시험 점수 */
export interface FastSource {
  kind: 'placement' | 'scores'
  label: string
  at?: number
  rates?: Partial<Record<Level, number>>
}

/**
 * 어휘량을 다시 재서 정답률이 이 아래로 내려가면, 그 수준을 한꺼번에 뺀 기록을 되돌릴지 묻는다.
 * 12/19 사용자 결정(QA N3): 75% → 65%. 넣는 문턱(PLACEMENT_FAST_HALF 75%)과 같으면 재기(수준마다 12개, ±10%p 흔들림)마다
 * 실력이 그대로여도 넣었다 뺐다 했다. 10%p 틈을 둔다 (12/12 전 85%/75% 때와 같은 틈)
 */
export const REVERT_BELOW = 0.65

/** 수준마다 아직 안 거른 단어 수 */
export async function screenableByLevel(): Promise<Partial<Record<Level, number>>> {
  const out: Partial<Record<Level, number>> = {}
  for (const w of (await db.words.where('status').equals('new').toArray()).filter(screenable)) if (w.level) out[w.level] = (out[w.level] ?? 0) + 1
  return out
}

/**
 * 수준마다 안 거른 단어에서 n개씩 — 흔한 절반 · 드문 절반에서 반반 (exclude: 이번 판에 이미 낸 단어).
 * only: 그 띠에서만 (수준은 통과 못 했고 흔한 절반만 따로 더 물을 때)
 */
export async function buildFastScreening(levels: Level[], n = FAST_SAMPLE, exclude: Set<string> = new Set(), only?: FastBand): Promise<YesNoItem[]> {
  const cuts = await loadCuts()
  const pool = (await db.words.where('status').equals('new').toArray()).filter((w) => screenable(w) && !exclude.has(w.id))
  const items: YesNoItem[] = []
  for (const lv of levels) {
    const mine = pool.filter((w) => w.level === lv)
    const picked = only ? shuffle(mine.filter((w) => bandOf(w, cuts) === only)).slice(0, n) : stratified(mine, n, cuts)
    items.push(...picked.map((w) => ({ text: w.lemma, real: true, word: w, band: bandOf(w, cuts), ...(only ? { salvage: true } : {}) })))
  }
  return shuffle(items)
}

const ofLevel = (answers: YesNoAnswer[], lv: Level) => answers.filter((a) => a.item.word?.level === lv)

/** 이 수준 표본을 10개 더 물어야 하나 (이번 판 답으로) */
export function fastNeedsMore(answers: YesNoAnswer[], lv: Level): boolean {
  const mine = ofLevel(answers, lv).filter((a) => !a.item.salvage)
  return fastVerdict(mine.length, mine.filter((a) => a.yes).length, mine.length > FAST_SAMPLE) === 'more'
}

/**
 * 흔한 절반만의 통과: 20개를 다 맞혀야 한다 (하나 틀리면 10개 더 묻는 길은 없다).
 * 수준이 통과 못 한 뒤에 한 번 더 보는 것이라, 기준을 수준과 같게 두면 「다시 해 보기」처럼 통과 확률이 쌓인다
 * (모의 실험 scripts/sim-screen.mjs: 83% 아는 수준이 잘못 빠지는 판이 4.5% → 12.8%. 다 맞혀야 통과로 하면 7%대)
 */
export function bandPassed(asked: number, miss: number): boolean {
  return miss === 0 && asked >= FAST_SAMPLE
}

/**
 * 이 수준에 더 물을 것 (12/12). 없으면 null.
 * - 수준 표본에서 하나 틀림 → 수준 전체에서 10개 더 (예전 그대로)
 * - 수준이 통과 못 함(둘 넘게 틀림)인데 흔한 절반에서는 하나도 안 틀림 → 흔한 절반만 20개를 채울 만큼 더
 */
export function fastMore(answers: YesNoAnswer[], lv: Level): { n: number; band?: FastBand } | null {
  const mine = ofLevel(answers, lv)
  const base = mine.filter((a) => !a.item.salvage)
  const miss = base.filter((a) => !a.yes).length
  const v = fastVerdict(base.length, base.length - miss, base.length > FAST_SAMPLE)
  if (v === 'more') return { n: FAST_MORE }
  if (v === 'pass' || miss <= FAST_MAX_MISS) return null
  const hi = mine.filter((a) => a.item.band === 'hi')
  const hiMiss = hi.filter((a) => !a.yes).length
  if (!hi.length || hiMiss > 0) return null
  return hi.length < FAST_SAMPLE ? { n: FAST_SAMPLE - hi.length, band: 'hi' } : null
}

/** 한꺼번에 뺀 단어 중 뜻 확인 카드를 만드는 비율(5개에 하나)과 날짜(7~30일에 흩어서) — 12/9 C3: 예전 7개에 하나 · 7~60일 */
export const BULK_CHECK_EVERY = 5
export const bulkCheckDays = (i: number): number => 7 + (Math.floor(i / BULK_CHECK_EVERY) % 24)

/**
 * 표본 결과로 수준마다 판단 (fastVerdict: 20개 다 맞음, 또는 30개 중 28개): 통과하면 그 수준 나머지를 한꺼번에 아는 단어로.
 * 확인 카드가 한꺼번에 몰리지 않게 5개에 하나꼴만 뜻 확인 카드를 7~30일에 흩어 만들고, 나머지는 카드 없이 「아는 단어」로 둔다.
 * (확인에서 틀리면 그 단어는 다시 배울 단어로 돌아가고, 어휘 위치는 그 수준 확인 통과율로 다시 센다)
 * 10개를 더 물어야 하는데 못 물었으면(중간에 나감) 통과로 치지 않는다.
 * 12/12: 수준이 통과 못 해도 흔한 절반(빈도 띠 hi) 20개를 다 맞혔으면 그 절반의 나머지만 뺀다. 수준 기록은 「통과 못 함」으로 남고
 * (같은 근거로 드문 절반을 다시 시도하지 못하게), 뺀 단어는 따로 「흔한 절반」 기록에 묶인다.
 */
export async function applyFastBulk(answers: YesNoAnswer[], levels: Level[], src?: FastSource): Promise<FastLevelResult[]> {
  const answered = new Set(answers.map((a) => a.item.word?.id).filter(Boolean))
  const now = Date.now()
  const cuts = await loadCuts()
  const out: FastLevelResult[] = []
  for (const lv of levels) {
    const mineAll = ofLevel(answers, lv)
    // 수준 판정에는 흔한 절반만 따로 더 물은 문항을 넣지 않는다
    const mine = mineAll.filter((a) => !a.item.salvage)
    const ok = mine.filter((a) => a.yes).length
    // 남은 단어 (표본을 빼고) — 20개를 못 채운 표본은 남은 게 없을 때만 통과 (3차 B2)
    const rest = (await db.words.where('status').equals('new').toArray()).filter((w) => w.level === lv && screenable(w) && !answered.has(w.id))
    const passed = fastVerdict(mine.length, ok, mine.length > FAST_SAMPLE, mine.length + rest.length) === 'pass'
    // 12/12: 수준은 통과 못 했어도(둘 넘게 틀림) 흔한 절반이 통과했으면 그 절반만 뺀다
    const hi = mineAll.filter((a) => (a.item.band ?? bandOf(a.item.word!, cuts)) === 'hi')
    const hiOk = hi.filter((a) => a.yes).length
    const hiOnly = !passed && mine.length - ok > FAST_MAX_MISS && bandPassed(hi.length, hi.length - hiOk)
    const levelId = `fb-${now}-${lv}`
    const bulkId = hiOnly ? `${levelId}-hi` : levelId
    // 12/10 F4: 단어·카드·기록을 한 트랜잭션으로 (예전엔 단어마다 따로 쓰고 기록은 맨 뒤라, 중간에 꺼지면 되돌릴 수 없는 단어가 남았다)
    const wordsOut: Word[] = []
    const cardsOut: CardRow[] = []
    if (passed || hiOnly) {
      const sched = await schedulerPromise
      // 쉬운 단어부터 줄 세워 5개에 하나씩 확인 카드 (12/12): 쉬운 단어 · 어려운 단어가 고르게 확인에 들어간다
      const target = (hiOnly ? rest.filter((w) => bandOf(w, cuts) === 'hi') : rest).sort((a, b) => wordDifficulty(a) - wordDifficulty(b) || (a.id < b.id ? -1 : 1))
      target.forEach((w, i) => {
        const { introducedAt: _i, ...base } = w
        wordsOut.push({ ...base, status: 'known', decision: { kind: 'known', at: now, via: 'check' }, screened: { at: now, ok: true, bulk: bulkId } })
        // 5개에 하나는 뜻 확인 카드 (7~30일에 흩어서)
        if (i % BULK_CHECK_EVERY === 0) cardsOut.push(...newCardRows(w.id, sched, new Date(now), now + bulkCheckDays(i) * 86_400_000))
      })
    }
    const bulk = wordsOut.length
    const record = {
      at: now,
      level: lv,
      source: src?.kind ?? ('scores' as const),
      sourceLabel: src?.label ?? '시험 점수',
      ...(src?.at ? { sourceAt: src.at } : {}),
      ...(src?.rates?.[lv] !== undefined ? { sourceRate: src.rates[lv] } : {}),
    }
    await db.transaction('rw', db.words, db.cards, db.batches, async () => {
      if (wordsOut.length) await db.words.bulkPut(wordsOut)
      if (cardsOut.length) await db.cards.bulkPut(cardsOut)
      // 기록 남기기 (통과 못 한 수준도 남겨서 언제 해 봤는지 보이게 — 그리고 같은 근거로 다시 못 하게, fastAllowed)
      // 하나도 안 틀렸는데 중간에 멈춰서 못 채운 수준은 남기지 않는다: 남기면 다음 재기까지 빠른 거르기가 막혔다 (12/28)
      if (passed || ok < mine.length) await db.batches.put({ ...record, id: levelId, asked: mine.length, ok, passed, words: passed ? bulk : 0, state: passed ? 'applied' : 'failed' })
      // 흔한 절반만 뺀 기록은 따로 (되돌릴 때 이 id 로 찾는다)
      if (hiOnly && bulk) await db.batches.put({ ...record, id: bulkId, band: 'hi', asked: hi.length, ok: hiOk, passed: true, words: bulk, state: 'applied' })
    })
    if (mineAll.length) out.push({ level: lv, asked: mine.length, ok, passed, bulk: passed ? bulk : 0, batchId: levelId, ...(hiOnly ? { band: { asked: hi.length, ok: hiOk, bulk, batchId: bulkId } } : {}) })
  }
  return out
}

/** 빠른 거르기 기록 (최근 것부터) */
export function listBatches(): Promise<FilterBatch[]> {
  return db.batches.orderBy('at').reverse().toArray()
}

/** 기록 하나로 뺀 단어 중 아직 확인하지 않은 것을 거르기 전으로 되돌린다. 되돌린 수 */
export async function revertBatch(id: string, reason: 'placement' | 'checks' | 'manual'): Promise<number> {
  const b = await db.batches.get(id)
  if (!b || b.state !== 'applied') return 0
  const n = await revertWords((w) => w.screened?.bulk === id)
  // 「다시 걸러 볼까요?」를 넘긴 기록도 지운다: 다시 거르면 확인 수를 0부터 센다
  const { [b.level]: _, ...dismissed } = await getKV<Record<string, number>>('bulkWatchDismiss', {})
  await setKV('bulkWatchDismiss', dismissed)
  await db.batches.update(id, { state: 'reverted', revertedAt: Date.now(), revertReason: reason, revertedWords: n })
  return n
}

/** 조건에 맞는(한꺼번에 뺐고 확인 전인) 아는 단어를 거르기 전으로. 아직 안 본 확인 카드는 지운다 */
async function revertWords(match: (w: Word) => boolean): Promise<number> {
  const ws = (await db.words.where('status').equals('known').toArray()).filter((w) => match(w) && !w.decision?.check)
  let n = 0
  await db.transaction('rw', db.words, db.cards, async () => {
    for (const w of ws) {
      const cards = await db.cards.where('wordId').equals(w.id).toArray()
      // 그 뒤에 직접 복습한 단어는 그대로 둔다 (12/28: 새 단어로 돌리면 다시 외울 때 쌓인 기억이 지워졌다)
      // 「다른 뜻」 카드만 본 것이면 대표 뜻은 확인한 적이 없으니 되돌리고, 그 카드는 남긴다
      if (cards.some((c) => c.skill !== 'sense' && c.fsrs.reps > 0)) continue
      await db.cards.bulkDelete(cards.filter((c) => !c.fsrs.reps).map((c) => c.id))
      n++
      await db.words.update(w.id, { status: 'new', decision: undefined, screened: undefined, introducedAt: undefined })
    }
  })
  return n
}

/**
 * 어휘량 재기마다: 적용 중인 기록의 수준이 이번 재기에서 REVERT_BELOW 아래로 내려갔으면 그 기록을 되돌린다.
 * (확인 카드로 이미 맞힌 단어는 그대로 아는 단어)
 */
export async function reconcileBatches(p: PlacementResult, only?: Level[]): Promise<{ level: Level; words: number; rate: number }[]> {
  const applied = await db.batches.where('state').equals('applied').toArray()
  const out: { level: Level; words: number; rate: number }[] = []
  for (const b of applied) {
    const rate = p.levels[b.level]
    if (rate === undefined || rate >= REVERT_BELOW || (only && !only.includes(b.level))) continue
    const n = await revertBatch(b.id, 'placement')
    const prev = out.find((x) => x.level === b.level)
    if (prev) prev.words += n
    else out.push({ level: b.level, words: n, rate })
  }
  // 12/8 전 기록(표시만 true)도 그 수준이면 같이
  for (const lv of LEVELS) {
    const rate = p.levels[lv]
    if (rate === undefined || rate >= REVERT_BELOW || (only && !only.includes(lv))) continue
    const n = await revertWords((w) => w.level === lv && w.screened?.bulk === true)
    if (!n) continue
    const prev = out.find((x) => x.level === lv)
    if (prev) prev.words += n
    else out.push({ level: lv, words: n, rate })
  }
  return out
}

/**
 * 이번 재기에서 낮게 나온 수준의 적용 중인 빠른 거르기 (되돌리지 않고 센다, 12/10 결정 ⑤): 수준 · 아직 확인 안 한 단어 수 · 이번 재기 값
 */
export async function lowBatches(p: PlacementResult): Promise<{ level: Level; words: number; rate: number }[]> {
  const out: { level: Level; words: number; rate: number }[] = []
  const applied = await db.batches.where('state').equals('applied').toArray()
  const lowLv = LEVELS.filter((lv) => p.levels[lv] !== undefined && p.levels[lv]! < REVERT_BELOW)
  if (!lowLv.length) return out
  const ids = new Set(applied.filter((b) => lowLv.includes(b.level)).map((b) => b.id))
  const ws = (await allWords()).filter((w) => w.status === 'known')
  for (const lv of lowLv) {
    const n = ws.filter((w) => w.level === lv && !w.decision?.check && (w.screened?.bulk === true || (typeof w.screened?.bulk === 'string' && ids.has(w.screened.bulk)))).length
    if (n) out.push({ level: lv, words: n, rate: p.levels[lv]! })
  }
  return out
}

/** 결과 화면에서 「다시 거르기」를 눌렀을 때: 고른 수준만 되돌리고 남긴 재기 기록에도 적는다 (12/10 결정 ⑤) */
export async function revertLow(p: PlacementResult, levels: Level[]): Promise<{ level: Level; words: number; rate: number }[]> {
  const reverted = await reconcileBatches(p, levels)
  const history = await getKV<PlacementResult[]>('placements', [])
  const i = history.findIndex((x) => x.at === p.at)
  if (i >= 0) {
    history[i] = { ...history[i], reverted: [...(history[i].reverted ?? []), ...reverted], lowBatches: (history[i].lowBatches ?? []).filter((x) => !levels.includes(x.level)) }
    await setKV('placements', history)
  }
  return reverted
}

/**
 * 이 수준에 빠른 거르기를 권해도 되나: 되돌린 기록이 있으면, 그 뒤에 잰 어휘량 재기로만 다시 권한다
 * (같은 근거로 같은 일을 되풀이하지 않게)
 */
export async function fastAllowed(level: Level, src: FastSource): Promise<boolean> {
  // 12/10 결정 ④: 통과 못 한 기록(failed)도 되돌린 기록처럼 막는다 — 다시 해 보기를 거듭하면 통과 확률이 쌓였다 (90% 아는 수준 세 번 안에 80%)
  const reverted = (await db.batches.where('level').equals(level).toArray())
    .filter((b) => b.state === 'reverted' || b.state === 'failed')
    .map((b) => (b.state === 'failed' ? { ...b, revertedAt: b.at } : b))
  const legacy = (await getKV<(Level | { level: Level; at: number })[]>('fastReopened', [])).map((x) => (typeof x === 'string' ? { level: x, at: 0 } : x)).filter((x) => x.level === level)
  const last = Math.max(0, ...reverted.map((b) => b.revertedAt ?? 0), ...legacy.map((x) => x.at))
  if (!reverted.length && !legacy.length) return true
  return src.kind === 'placement' && (src.at ?? 0) > last
}

/* ---------- 빠른 거르기 감시 (12/7): 한꺼번에 뺀 단어의 확인 결과가 나쁘면 다시 거르기로 ---------- */

/** 확인을 이만큼 넘게 했는데 통과율이 이 아래면 그 수준을 다시 하나씩 거르자고 묻는다 */
export const WATCH_MIN_CHECKS = 8
export const WATCH_PASS = 0.85
/**
 * 제대로 아는 수준(90%)에서도 우연히 이만큼 틀릴 확률이 5% 밑일 때만 묻는다 (2027-01-02, 3차 B7).
 * 통과율만 보면 확인 여덟 번에 두 번 틀려도 물어, 멀쩡한 수준 다섯에 하나꼴로 「다시 걸러 볼까요?」가 떴다
 */
export function watchSure(ok: number, n: number, p = 0.9): boolean {
  let term = (1 - p) ** n
  let tail = term
  for (let k = 1; k <= ok; k++) tail += term *= ((n - k + 1) / k) * (p / (1 - p))
  return tail < 0.05
}

export interface BulkWatch {
  level: Level
  checked: number
  ok: number
  /** 아직 확인하지 않은, 한꺼번에 뺀 단어 수 (되돌릴 대상) */
  left: number
}

/** 수준별 한꺼번에 뺀 단어의 확인 결과. 확인이 충분하고 통과율이 낮은 수준만 */
export async function bulkWatch(): Promise<BulkWatch[]> {
  const by = new Map<Level, BulkWatch>()
  // 이미 되돌린 거르기의 확인 결과는 세지 않는다 (12/28: 다시 거른 수준에 옛 결과로 또 「다시 걸러 볼까요?」가 떴다)
  const live = new Set(await db.batches.where('state').equals('applied').primaryKeys())
  for (const w of await allWords()) {
    if (!w.screened?.bulk || !w.level) continue
    if (typeof w.screened.bulk === 'string' && !live.has(w.screened.bulk)) continue
    const x = by.get(w.level) ?? { level: w.level, checked: 0, ok: 0, left: 0 }
    const c = w.decision?.check
    if (c) {
      x.checked++
      // 확인은 맞혔어도 한 달 뒤 재확인에서 틀렸으면 아는 단어가 아니었다 (3차 B7, 실력 모델과 어휘 위치는 이미 이렇게 센다)
      if (c.ok && w.decision?.recheck?.ok !== false) x.ok++
    } else if (w.status === 'known') x.left++
    by.set(w.level, x)
  }
  return [...by.values()].filter((x) => x.checked >= WATCH_MIN_CHECKS && x.ok / x.checked < WATCH_PASS && watchSure(x.ok, x.checked) && x.left > 0)
}

/**
 * 그 수준에서 한꺼번에 뺐고 아직 확인하지 않은 단어를 거르기 전으로 되돌린다 (다시 하나씩 거르기).
 * 아직 한 번도 안 본 확인 카드는 지운다. 이미 확인한 단어는 결과대로 둔다
 */
export async function reopenBulkLevel(level: Level, reason: 'checks' | 'manual' = 'checks'): Promise<number> {
  // 그 수준의 적용 중 기록을 모두 되돌리고, 12/8 전 표시(true)만 있는 단어도 같이
  let n = 0
  for (const b of (await db.batches.where('level').equals(level).toArray()).filter((x) => x.state === 'applied')) n += await revertBatch(b.id, reason)
  n += await revertWords((w) => w.level === level && w.screened?.bulk === true)
  // 되돌린 때를 남긴다: 그 뒤의 어휘량 재기로만 다시 권한다 (fastAllowed)
  const reopened = (await getKV<(Level | { level: Level; at: number })[]>('fastReopened', [])).map((x) => (typeof x === 'string' ? { level: x, at: 0 } : x))
  await setKV('fastReopened', [...reopened.filter((x) => x.level !== level), { level, at: Date.now() }])
  return n
}

/** 1차 분류가: 거른 수 / 거를 수 있는 전체, 먼저 외울 단어(아직 안 배움) 수 */
export async function screeningProgress(): Promise<{ done: number; left: number; toLearn: number }> {
  const all = await allWords()
  const left = all.filter(screenable).length
  const done = all.filter((w) => w.screened).length
  const toLearn = all.filter((w) => w.screened && !w.screened.ok && w.status === 'new').length
  return { done, left, toLearn }
}

export interface ScreeningResult {
  known: number
  unknown: number
  falseAlarm: number
  checkInDays: number
  /** 뜻 확인에서 틀려 바로 배울 단어로 돌린 수 / 물어본 수 */
  missed?: number
  asked?: number
  /** 5천 개 1차 분류 진행 (거르기) */
  progress?: { done: number; left: number; toLearn: number }
  /** 빠른 거르기 결과 (수준별) */
  fast?: FastLevelResult[]
  /** 이번 판 수준별 결과·평균 시간 (12/9 결과 화면 「숫자로 보기」) */
  session?: SessionStats
}

