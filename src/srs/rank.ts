import { allWords, db, getKV, setKV } from '@/db/db'
import { DEFAULT_SETTINGS, KNOWN_STABILITY_DAYS, type Level, type PlacementResult, type Settings, type Word } from '@/data/types'
import { knowProb, learnerModel } from './model'
import { levelRatesOf, scoreEstimate } from './scoreLevel'
import { recallAt, schedulerPromise, type SchedCard } from './scheduler'
import { dayKey } from './streak'
import { gradeMidWords, gradeOf } from './grades'

/*
 * 내 어휘 위치 (게임처럼 보는 등급과 상위 %)
 *
 * 근거
 * - 수준별 어휘량: Milton & Alexiou (2009), X_Lex — 가장 많이 쓰는 5,000 lemma 중 아는 수
 *   A1 <1500 · A2 1500–2500 · B1 2750–3250 · B2 3250–3750 · C1 3750–4500 · C2 4500–5000
 *   (DET 기술 문서도 Yes/No 어휘 과제의 수준 해석에 Milton 2010 을 인용)
 * - DET 응시자 분포: DET Technical Manual Table 17 (2023년 5–12월, n = 99,415), 점수 이하 누적 비율
 * - DET ↔ CEFR: B1 60–95 · B2 100–125 · C1 130–150 · C2 155–160
 *
 * 계산 (12/7 고도화 — IRT 기대 점수 τ(θ)=ΣP_i(θ) 와 같은 생각)
 * 1. 추정 어휘량 = 단어마다 「지금 알 확률」 p_i 의 합, 5,000 기준으로 맞춤
 *    - 뜻 카드를 복습한 적 있음 → FSRS-7 기억 곡선의 지금 떠올릴 확률 (스케줄러와 같은 식)
 *      × min(1, 안정도 ÷ 7일) — 배우는 단어만 (12/22 사용자 결정, Duet T5: 오늘 막 배운 단어가 곧바로 한 개로 세어졌다)
 *    - 「알아요」로 뺐고 아직 확인 전 → 그 수준에서 확인을 통과한 비율 (맞힘+9)/(물음+10), 확인 전엔 90%
 *    - 「외울게요」로 골랐는데 아직 복습 전 · 거르기에서 「모름」 → 낮게 (0.08)
 *    - 근거가 없는 단어 → 실력 모델(θ, 기록 30개 넘으면)의 알 확률, 아니면 어휘량 재기의 수준별 비율
 *    → 복습하면 오르고, 거르면 조금씩 내려간다. 거르기로 단어를 훑을수록 추정이 아니라 셈이 된다
 * 2. 범위: 분산 ≈ Σp(1−p) + (근거 없는 단어 수 × 비율의 표준오차)² → 95% 범위, 다음 등급일 확률 Φ((N−경계)/SD)
 * 3. Milton 구간으로 등급(CEFR)
 * 4. 구간 경계를 이은 선으로 「비슷한 DET 점수」를 잡고, Table 17 로 상위 % 를 구한다
 *    → 어휘만 본 추정이다. 실제 DET 점수는 읽기·듣기·쓰기·말하기를 모두 본다.
 */

export interface Tier {
  key: 'sprout' | 'bronze' | 'silver' | 'gold' | 'diamond'
  name: string
  cefr: string
  emoji: string
  /** 이 등급이 시작하는 추정 어휘량 (5,000 기준) */
  from: number
}

export const TIERS: Tier[] = [
  { key: 'sprout', name: '새싹', cefr: 'A1–A2', emoji: 'seedling', from: 0 },
  { key: 'bronze', name: '브론즈', cefr: 'B1', emoji: '3rd-place-medal', from: 2750 },
  { key: 'silver', name: '실버', cefr: 'B2', emoji: '2nd-place-medal', from: 3250 },
  { key: 'gold', name: '골드', cefr: 'C1', emoji: '1st-place-medal', from: 3750 },
  { key: 'diamond', name: '다이아', cefr: 'C2', emoji: 'gem-stone', from: 4500 },
]

/** 어휘 등급 10단계 이름 (Milton 구간을 잘게 나눔: 입문·A1·A2·A2+·B1·B1+·B2·B2+·C1·C2) */
export function cefrOf(words: number): string {
  return gradeOf(words).label
}

/** 어휘량 → 비슷한 DET 점수 (CEFR 구간 경계를 이은 근사) */
const VOCAB_TO_DET: [number, number][] = [
  [2750, 60],
  [3250, 97.5],
  [3750, 127.5],
  [4500, 152.5],
  [5000, 160],
]

/** DET 점수 → 그 점수 이하 응시자 비율(%) — Technical Manual Table 17 (155·160 은 끝을 이은 값) */
const DET_CUM: [number, number][] = [
  [60, 1.6],
  [90, 13.2],
  [95, 18.8],
  [100, 26.3],
  [105, 35.3],
  [110, 45.6],
  [115, 56.2],
  [120, 66.3],
  [125, 75.2],
  [130, 82.8],
  [135, 88.8],
  [140, 93.3],
  [150, 98.5],
  [155, 99.5],
  [160, 99.9],
]
/** DET 기술 매뉴얼 2025-07 (2024.7–2025.6 응시자) 평균 */
export const DET_MEAN = 110.59
/**
 * 정기 점검(어휘량 재기)을 권할 때 (12/8): 지난 점검 뒤 새로 배운 단어가 CHECK_NEW_WORDS 개를 넘거나
 * CHECK_MAX_DAYS 일이 지나면 (둘 중 먼저). 단 CHECK_MIN_DAYS 일 안에는 다시 권하지 않는다
 * (재기 한 번의 잡음이 커서 너무 자주 재면 점수가 괜히 오르내리고, 빠른 거르기가 잡음으로 되돌려질 수 있다)
 */
export const CHECK_NEW_WORDS = 100
export const CHECK_MIN_DAYS = 7
export const CHECK_MAX_DAYS = 30
/** 예전 이름 (7일) — 다른 곳에서 쓰면 CHECK_MIN_DAYS */
export const CHECK_EVERY_DAYS = CHECK_MIN_DAYS

/** 「외울게요」로 고르고 아직 복습 전인 단어, 거르기에서 「모름」 한 단어의 알 확률 */
const UNKNOWN_P = 0.08
/** 하루 기록(rankHistory)이 어느 셈법인지. 2 = 배우는 단어를 안정도만큼만 센 값 (12/22) */
const RANK_FORMULA = 2
interface RankDay {
  day: string
  words: number
  top: number | null
  f?: number
  /** 셈법을 맞추기 전의 값 (예전 기록 그대로) */
  was?: [words: number, top: number | null]
}

/** 어휘량 재기 한 수준의 진짜 단어 수 (yesno.ts PER_LEVEL) — 비율의 표준오차에 쓴다 */
const PLACEMENT_ITEMS = 12

/**
 * FSRS-7 기억 곡선 (스케줄러와 같은 식, 빠른·느린 기억을 섞는다).
 * 12/7 전에는 FSRS-4.5 곡선을 손으로 적어 써서 30일 뒤 기억을 낮게 잡았다
 */
export async function recallNow(): Promise<(c: SchedCard) => number> {
  const s = await schedulerPromise
  return (c) => recallAt(s, c)
}

/** 표준정규 누적분포 Φ (Abramowitz–Stegun 근사) */
function phi(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z))
  const d = 0.3989423 * Math.exp((-z * z) / 2)
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
  return z > 0 ? 1 - p : p
}

function lerp(points: [number, number][], x: number): number {
  if (x <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]
    const [x1, y1] = points[i]
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)
  }
  return points[points.length - 1][1]
}

/** DET 점수 → 상위 % (작을수록 잘함) */
export function topPercentOfScore(score: number): number {
  return Math.max(0.1, 100 - lerp(DET_CUM, score))
}

/** 추정 어휘량 → 비슷한 DET 점수와 상위 % (소수 한 자리). B1 아래면 null */
function placeOf(words: number): { det: number | null; topExact: number | null; top: number | null } {
  if (words < 2750) return { det: null, topExact: null, top: null }
  const det = lerp(VOCAB_TO_DET, words)
  const topExact = Math.round(topPercentOfScore(det) * 10) / 10
  // 0.5 밑이면 「상위 0%」로 보였다 (Duet T12) → 가장 작게 1
  return { det: Math.round(det), topExact, top: Math.max(1, Math.round(topExact)) }
}

/**
 * 예전 셈법으로 남긴 하루 기록을 새 셈법에 맞춰 옮긴다 (12/22): 바뀐 날의 두 값 차이만큼 통째로 옮겨서
 * 「지난주보다 −N단어」·추세·그래프가 셈법 때문에 뚝 떨어져 보이지 않게. 원래 값은 was 에 남긴다. 몇 번 불러도 결과가 같다
 */
export function alignHistory(hist: RankDay[], shift: number): RankDay[] {
  return hist.map((h) => {
    if (h.f === RANK_FORMULA) return h
    const words = Math.max(0, Math.round(h.words + shift))
    return { ...h, words, top: placeOf(words).top, f: RANK_FORMULA, was: [h.words, h.top] }
  })
}

export interface Rank {
  /** 5,000 기준 추정 어휘량 */
  words: number
  /** 95% 범위 (5,000 기준) */
  low: number
  high: number
  /** 다음 등급(이상)일 확률 0~1 (다음 등급이 없으면 null) */
  nextProb: number | null
  cefr: string
  tier: Tier
  next: Tier | null
  /** 다음 등급까지 남은 단어 */
  toNext: number
  /** 이 등급 안에서 얼마나 왔나 0~1 */
  inTier: number
  /** 비슷한 DET 점수 (B1 아래면 null) */
  det: number | null
  /** 상위 % (B1 아래면 null) — 화면용 정수 */
  top: number | null
  /** 상위 % 소수 한 자리 (결과 화면에서 변화를 보여 줄 때) */
  topExact: number | null
  /** DET 응시자 1,000명을 줄 세웠을 때 내 등수 */
  place: number | null
  /** 어휘량 재기를 한 적이 있나 (없으면 아는 단어만으로 센 값) */
  measured: boolean
  /** 직접 정한 수준(등급 이름). 있으면 어휘량 재기 대신 이걸 바탕으로 셈 */
  manual?: string
  /** 마지막 점검 뒤 지난 날 */
  sinceCheck: number | null
  /** 정기 점검할 때가 됐나 */
  checkDue: boolean
  /** 지난 점검 뒤 새로 배운 단어 수 */
  newSinceCheck: number | null
  /** 지난번(7일쯤 전) 기록 */
  before?: { day: string; words: number; top: number | null }
}

export async function computeRank(): Promise<Rank> {
  const placements = await getKV<PlacementResult[]>('placements', [])
  const last = placements.at(-1)
  const words = (await allWords()).filter((w) => w.source === 'oxford' && w.level)
  const meaning = new Map((await db.cards.where('skill').equals('meaning').toArray()).map((c) => [c.wordId, c] as const))
  const raw = await getKV<Partial<Settings>>('settings', {})
  const model = await learnerModel({ ...DEFAULT_SETTINGS, ...raw } as Settings)
  const recall = await recallNow()
  // 예전 시험 점수로 본 수준별 아는 비율 (어휘량 재기·실력 모델이 없을 때의 출발값)
  const scoreEst = scoreEstimate((raw as Settings).testScores)
  const scoreRates = scoreEst ? levelRatesOf(scoreEst.words) : null

  // 「알아요」 단어의 확인 통과율: 수준마다 3개 넘게 확인했으면 그 수준, 아니면 전체
  const pass = new Map<string, [number, number]>()
  for (const w of words) {
    if (!w.decision?.check) continue
    for (const k of [w.level!, 'all']) {
      const x = pass.get(k) ?? [0, 0]
      x[1]++
      if (w.decision.check.ok && w.decision.recheck?.ok !== false) x[0]++
      pass.set(k, x)
    }
  }
  const passRate = (lv: Level) => {
    const [ok, n] = (pass.get(lv)?.[1] ?? 0) >= 3 ? pass.get(lv)! : pass.get('all') ?? [0, 0]
    // 확인 전 기본값 90% (베타 사전 9:1) — 확인이 쌓이면 실제 통과율로 (12/7: 빠른 거르기로 한꺼번에 뺀 단어가 50%로 깎이던 문제)
    return (ok + 9) / (n + 10)
  }

  // 근거 없을 때의 값: 실력 모델 → 어휘량 재기 → 예전 시험 점수 → 0
  const prior = (w: Word) => (model.ready ? knowProb(model, w) : (last?.levels[w.level as Level] ?? scoreRates?.[w.level as Level] ?? 0))
  const learnt = (w: Word) => w.decision?.kind === 'learn' || (w.status === 'learning' && !w.decision)
  let est = 0
  let varSum = 0
  let learnedOnly = 0
  // 예전 셈법과의 차이 (하루 기록을 맞출 때만 쓴다)
  let cut = 0
  let learnedCut = 0
  const noEv = new Map<Level, { n: number; p: number }>()
  for (const w of words) {
    const c = meaning.get(w.id)
    let p: number | null = null
    if (c && c.fsrs.reps > 0) {
      const r = recall(c.fsrs)
      // 배우는 단어는 기억이 일주일 갈 만큼 단단해질 때까지 그만큼만. 「원래 앎」(확인을 맞힘)은 배운 게 아니라 그대로
      p = w.status === 'known' ? r : Math.min(1, c.fsrs.stability / KNOWN_STABILITY_DAYS) * r
      cut += r - p
      if (learnt(w)) {
        learnedOnly += p
        learnedCut += r - p
      }
    } else if (w.status === 'known') {
      // 확인 전 「알아요」: 「안다」는 답은 아는 쪽 증거라 안 건드렸을 때보다 내려가면 안 된다 (12/10 M4).
      // 통과율은 「알아요」 단어 전체 평균이라 쉬운 단어(A1 0.97)를 0.9 로 깎았다
      p = Math.max(prior(w), passRate(w.level!))
    }
    else if (learnt(w) || w.screened?.ok === false) p = UNKNOWN_P
    if (p === null) {
      // 근거 없는 단어: 실력 모델 → 어휘량 재기 → 0 (아는 단어만 센다)
      p = prior(w)
      const x = noEv.get(w.level!) ?? { n: 0, p: 0 }
      x.n++
      x.p += p
      noEv.set(w.level!, x)
    }
    est += p
    varSum += p * (1 - p)
  }
  // 추정 자체의 흔들림: 근거 없는 단어 수 × 그 수준 비율의 표준오차 (표본 = 어휘량 재기 12개, 모델이면 기록 수만큼 더)
  for (const { n, p } of noEv.values()) {
    if (!n) continue
    const pm = p / n
    const k = PLACEMENT_ITEMS + (model.ready ? model.n / 5 : 0)
    varSum += (n * Math.sqrt((pm * (1 - pm)) / k)) ** 2
  }
  const scale = 5000 / Math.max(5000, words.length)
  let exact = est * scale
  let oldExact = (est + cut) * scale
  let sd = Math.sqrt(varSum) * scale
  // 직접 정한 수준: 어휘량 재기 대신 그 등급 가운데를 바탕으로 (배워서 더 많이 알게 되면 그만큼 오른다)
  const myGrade = raw.myGrade
  const mid = myGrade ? gradeMidWords(myGrade) : null
  if (mid !== null) {
    exact = Math.max(mid, mid + learnedOnly * scale * 0.5)
    oldExact = Math.max(mid, mid + (learnedOnly + learnedCut) * scale * 0.5)
    sd = Math.max(sd, 150)
  }
  const scaled = Math.round(exact)
  const tierIdx = TIERS.findLastIndex((t) => scaled >= t.from)
  const tier = TIERS[tierIdx]
  const next = TIERS[tierIdx + 1] ?? null
  const { det, topExact, top } = placeOf(exact)
  const clamp = (x: number) => Math.max(0, Math.min(5000, Math.round(x / 10) * 10))
  const sinceCheck = last ? Math.floor((Date.now() - last.at) / 86_400_000) : null
  const newSinceCheck = last ? await db.words.where('introducedAt').aboveOrEqual(last.at).count() : null
  const rank: Rank = {
    words: scaled,
    low: clamp(exact - 1.96 * sd),
    high: clamp(exact + 1.96 * sd),
    nextProb: next && sd > 0 ? Math.round(phi((exact - next.from) / sd) * 100) / 100 : null,
    cefr: cefrOf(scaled),
    tier,
    next,
    toNext: next ? next.from - scaled : 0,
    inTier: next ? (scaled - tier.from) / (next.from - tier.from) : 1,
    det,
    top,
    topExact,
    place: topExact === null ? null : Math.max(1, Math.round(topExact * 10)),
    measured: !!last || model.ready || mid !== null || !!scoreEst,
    manual: mid !== null ? myGrade : undefined,
    sinceCheck,
    checkDue: sinceCheck !== null && sinceCheck >= CHECK_MIN_DAYS && ((newSinceCheck ?? 0) >= CHECK_NEW_WORDS || sinceCheck >= CHECK_MAX_DAYS),
    newSinceCheck,
  }

  // 하루 한 번 기록해 두고, 7일쯤 전 기록과 비교한다
  const hist = alignHistory(await getKV<RankDay[]>('rankHistory', []), exact - oldExact)
  const today = dayKey()
  const kept = [...hist.filter((h) => h.day !== today), { day: today, words: scaled, top, f: RANK_FORMULA }].slice(-120)
  await setKV('rankHistory', kept)
  const weekAgo = dayKey(new Date(Date.now() - 7 * 86_400_000))
  rank.before = [...kept].reverse().find((h) => h.day <= weekAgo) ?? (kept.length > 1 ? kept[0] : undefined)
  return rank
}
