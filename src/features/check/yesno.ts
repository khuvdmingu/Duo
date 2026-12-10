import type { SessionStats } from './scoreFx'
import pseudowords from '@/data/pseudowords.json'
import { db, getKV, setKV } from '@/db/db'
import { LEVELS, type CardRow, type FilterBatch, type Level, type PlacementResult, type Settings, type Word } from '@/data/types'
import { FAST_SAMPLE, fastVerdict } from '@/srs/scoreLevel'
import { shuffle } from '@/lib/utils'
import { getSettings, newCardRows } from '@/srs/session'
import { schedulerPromise } from '@/srs/scheduler'
import { knowProb, learnerModel, type LearnerModel } from '@/srs/model'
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
  for (const lv of LEVELS) {
    const pool = all.filter((w) => w.level === lv)
    items.push(...shuffle(pool).slice(0, PER_LEVEL).map((w) => ({ text: w.lemma, real: true, word: w })))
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
  for (const lv of LEVELS) {
    const real = answers.filter((a) => a.item.real && a.item.word?.level === lv)
    if (!real.length) continue
    // 알아보기(안다) 비율에 뜻 확인 비율을 곱한다 — 「본 적은 있는데 뜻은 모름」을 빼려고
    levels[lv] = xlexRate(real.filter((a) => a.yes).length / real.length, f) * (checks.length >= MEANING_CHECK_MIN ? meaningRate(checks) : 1)
  }
  const present = LEVELS.filter((l) => levels[l] !== undefined)
  const smooth = monotoneLevels(present.map((l) => levels[l] ?? 0))
  const startLevel = present.find((_, i) => smooth[i] < 0.85) ?? present[present.length - 1] ?? 'B2'

  // 어휘량 추정은 Oxford 목록이 들어온 뒤에만 의미가 있다. ± 범위: 수준마다 표본 n개의 이항 표준오차 × 그 수준 단어 수 (95%)
  const oxford = await db.words.where('source').equals('oxford').toArray()
  let estimatedWords: number | null = null
  let estimatedRange: number | undefined
  if (oxford.length >= 1000) {
    const size = (l: Level) => oxford.filter((w) => w.level === l).length
    estimatedWords = Math.round(present.reduce((sum, l) => sum + (levels[l] ?? 0) * size(l), 0))
    const v = present.reduce((sum, l) => {
      const n = answers.filter((a) => a.item.real && a.item.word?.level === l).length
      const p = Math.min(1, Math.max(0, levels[l] ?? 0))
      return sum + (n ? (size(l) ** 2 * p * (1 - p)) / n : 0)
    }, 0)
    estimatedRange = Math.round((1.96 * Math.sqrt(v)) / 10) * 10
  }
  const result: PlacementResult = {
    at: Date.now(),
    levels,
    falseAlarm: f,
    startLevel,
    estimatedWords,
    ...(estimatedRange !== undefined ? { estimatedRange } : {}),
    ...(checks.length >= MEANING_CHECK_MIN ? { meaningCheck: { asked: checks.length, correct: checks.filter((c) => c.ok).length } } : {}),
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
export function screeningOrder(pool: Word[], m: Pick<LearnerModel, 'ready' | 'theta' | 'delta'> | null, goal: Level[]): Word[] {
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
  const pool = (await db.words.where('status').equals('new').toArray()).filter((w) => screenable(w) && !!w.level && s.goalLevels.includes(w.level))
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
}

/** 빠른 거르기 근거: 어휘량 재기(그 시각·수준별 정답률) 또는 예전 시험 점수 */
export interface FastSource {
  kind: 'placement' | 'scores'
  label: string
  at?: number
  rates?: Partial<Record<Level, number>>
}

/** 어휘량을 다시 재서 정답률이 이 아래로 내려가면, 그 수준을 한꺼번에 뺀 기록을 되돌린다 (권할 때 85% 와 사이를 둠) */
export const REVERT_BELOW = 0.75

/** 수준마다 아직 안 거른 단어 수 */
export async function screenableByLevel(): Promise<Partial<Record<Level, number>>> {
  const out: Partial<Record<Level, number>> = {}
  for (const w of (await db.words.where('status').equals('new').toArray()).filter(screenable)) if (w.level) out[w.level] = (out[w.level] ?? 0) + 1
  return out
}

/** 수준마다 안 거른 단어에서 n개씩 무작위로 (exclude: 이번 판에 이미 낸 단어) */
export async function buildFastScreening(levels: Level[], n = FAST_SAMPLE, exclude: Set<string> = new Set()): Promise<YesNoItem[]> {
  const pool = (await db.words.where('status').equals('new').toArray()).filter((w) => screenable(w) && !exclude.has(w.id))
  const items: YesNoItem[] = []
  for (const lv of levels) items.push(...shuffle(pool.filter((w) => w.level === lv)).slice(0, n).map((w) => ({ text: w.lemma, real: true, word: w })))
  return shuffle(items)
}

/** 이 수준 표본을 10개 더 물어야 하나 (이번 판 답으로) */
export function fastNeedsMore(answers: YesNoAnswer[], lv: Level): boolean {
  const mine = answers.filter((a) => a.item.word?.level === lv)
  return fastVerdict(mine.length, mine.filter((a) => a.yes).length, mine.length > FAST_SAMPLE) === 'more'
}

/** 한꺼번에 뺀 단어 중 뜻 확인 카드를 만드는 비율(5개에 하나)과 날짜(7~30일에 흩어서) — 12/9 C3: 예전 7개에 하나 · 7~60일 */
export const BULK_CHECK_EVERY = 5
export const bulkCheckDays = (i: number): number => 7 + (Math.floor(i / BULK_CHECK_EVERY) % 24)

/**
 * 표본 결과로 수준마다 판단 (fastVerdict: 20개 다 맞음, 또는 30개 중 28개): 통과하면 그 수준 나머지를 한꺼번에 아는 단어로.
 * 확인 카드가 한꺼번에 몰리지 않게 5개에 하나꼴만 뜻 확인 카드를 7~30일에 흩어 만들고, 나머지는 카드 없이 「아는 단어」로 둔다.
 * (확인에서 틀리면 그 단어는 다시 배울 단어로 돌아가고, 어휘 위치는 그 수준 확인 통과율로 다시 센다)
 * 10개를 더 물어야 하는데 못 물었으면(중간에 나감) 통과로 치지 않는다.
 */
export async function applyFastBulk(answers: YesNoAnswer[], levels: Level[], src?: FastSource): Promise<FastLevelResult[]> {
  const answered = new Set(answers.map((a) => a.item.word?.id).filter(Boolean))
  const now = Date.now()
  const out: FastLevelResult[] = []
  for (const lv of levels) {
    const mine = answers.filter((a) => a.item.word?.level === lv)
    const ok = mine.filter((a) => a.yes).length
    // 남은 단어 (표본을 빼고) — 20개를 못 채운 표본은 남은 게 없을 때만 통과 (3차 B2)
    const rest = (await db.words.where('status').equals('new').toArray()).filter((w) => w.level === lv && screenable(w) && !answered.has(w.id))
    const passed = fastVerdict(mine.length, ok, mine.length > FAST_SAMPLE, mine.length + rest.length) === 'pass'
    const batchId = `fb-${now}-${lv}`
    // 12/10 F4: 단어·카드·기록을 한 트랜잭션으로 (예전엔 단어마다 따로 쓰고 기록은 맨 뒤라, 중간에 꺼지면 되돌릴 수 없는 단어가 남았다)
    const wordsOut: Word[] = []
    const cardsOut: CardRow[] = []
    if (passed) {
      const sched = await schedulerPromise
      rest.forEach((w, i) => {
        const { introducedAt: _i, ...base } = w
        wordsOut.push({ ...base, status: 'known', decision: { kind: 'known', at: now, via: 'check' }, screened: { at: now, ok: true, bulk: batchId } })
        // 5개에 하나는 뜻 확인 카드 (7~30일에 흩어서)
        if (i % BULK_CHECK_EVERY === 0) cardsOut.push(...newCardRows(w.id, sched, new Date(now), now + bulkCheckDays(i) * 86_400_000))
      })
    }
    const bulk = wordsOut.length
    await db.transaction('rw', db.words, db.cards, db.batches, async () => {
      if (wordsOut.length) await db.words.bulkPut(wordsOut)
      if (cardsOut.length) await db.cards.bulkPut(cardsOut)
      // 기록 남기기 (통과 못 한 수준도 남겨서 언제 해 봤는지 보이게)
      await db.batches.put({
        id: batchId,
        at: now,
        level: lv,
        source: src?.kind ?? 'scores',
        sourceLabel: src?.label ?? '시험 점수',
        ...(src?.at ? { sourceAt: src.at } : {}),
        ...(src?.rates?.[lv] !== undefined ? { sourceRate: src.rates[lv] } : {}),
        asked: mine.length,
        ok,
        passed,
        words: bulk,
        state: passed ? 'applied' : 'failed',
      })
    })
    out.push({ level: lv, asked: mine.length, ok, passed, bulk, batchId })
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
  await db.batches.update(id, { state: 'reverted', revertedAt: Date.now(), revertReason: reason, revertedWords: n })
  return n
}

/** 조건에 맞는(한꺼번에 뺐고 확인 전인) 아는 단어를 거르기 전으로. 아직 안 본 확인 카드는 지운다 */
async function revertWords(match: (w: Word) => boolean): Promise<number> {
  const ws = (await db.words.where('status').equals('known').toArray()).filter((w) => match(w) && !w.decision?.check)
  await db.transaction('rw', db.words, db.cards, async () => {
    for (const w of ws) {
      const cards = await db.cards.where('wordId').equals(w.id).toArray()
      const fresh = cards.filter((c) => !c.fsrs.reps)
      if (fresh.length) await db.cards.bulkDelete(fresh.map((c) => c.id))
      await db.words.update(w.id, { status: 'new', decision: undefined, screened: undefined, introducedAt: undefined })
    }
  })
  return ws.length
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
  const ws = await db.words.where('status').equals('known').toArray()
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
  await db.words.each((w) => {
    if (!w.screened?.bulk || !w.level) return
    const x = by.get(w.level) ?? { level: w.level, checked: 0, ok: 0, left: 0 }
    const c = w.decision?.check
    if (c) {
      x.checked++
      if (c.ok) x.ok++
    } else if (w.status === 'known') x.left++
    by.set(w.level, x)
  })
  return [...by.values()].filter((x) => x.checked >= WATCH_MIN_CHECKS && x.ok / x.checked < WATCH_PASS && x.left > 0)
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
  const all = await db.words.toArray()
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

