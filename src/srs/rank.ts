import { db, getKV, setKV } from '@/db/db'
import { LEVELS, type Level, type PlacementResult } from '@/data/types'
import { KNOWN_STABILITY_DAYS } from '@/data/types'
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
 * 계산
 * 1. 추정 어휘량 = Σ수준 [ 원래 알던 양 + 새로 배운 양 ], 5,000 기준으로 맞춤
 *    - 원래 알던 양 = max(어휘량 재기의 보정 정답률 × 그 수준 단어 수, 「알아요」로 확인한 단어 수)
 *    - 새로 배운 양 = 「외울게요」 단어마다 min(1, 뜻 카드 기억 안정도 ÷ 7일) × 지금 떠올릴 확률(FSRS 기억 곡선)
 *      → 복습하면 오르고, 복습을 거르면 조금씩 내려간다
 *    - 정기 점검(어휘량 재기, 7일마다 권함)이 「원래 알던 양」을 새로 정한다 → 결과대로 오르거나 내려간다
 * 2. Milton 구간으로 등급(CEFR)
 * 3. 구간 경계를 이은 선으로 「비슷한 DET 점수」를 잡고, Table 17 로 상위 % 를 구한다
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
export const DET_MEAN = 108.65
/** 정기 점검 주기(일) */
export const CHECK_EVERY_DAYS = 7

/** FSRS 기억 곡선: 마지막 복습 뒤 t일, 안정도 S일일 때 지금 떠올릴 확률 (t = S 이면 90%) */
function retrievability(tDays: number, s: number): number {
  if (s <= 0) return 0
  return Math.pow(1 + (19 / 81) * (Math.max(0, tDays) / s), -0.5)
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

export interface Rank {
  /** 5,000 기준 추정 어휘량 */
  words: number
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
  /** 지난번(7일쯤 전) 기록 */
  before?: { day: string; words: number; top: number | null }
}

export async function computeRank(): Promise<Rank> {
  const placements = await getKV<PlacementResult[]>('placements', [])
  const last = placements.at(-1)
  const words = (await db.words.where('source').equals('oxford').toArray()).filter((w) => w.level)
  const meaning = new Map((await db.cards.where('skill').equals('meaning').toArray()).map((c) => [c.wordId, c] as const))
  let est = 0
  for (const lv of LEVELS) {
    const ws = words.filter((w) => w.level === lv)
    let knewBefore = 0
    let learned = 0
    for (const w of ws) {
      const learnt = w.decision?.kind === 'learn' || (w.status === 'learning' && !w.decision)
      if (learnt) {
        const f = meaning.get(w.id)?.fsrs
        const st = f?.stability ?? 0
        const last = f?.lastReviewAt ? new Date(f.lastReviewAt).getTime() : Date.now()
        learned += Math.min(1, st / KNOWN_STABILITY_DAYS) * retrievability((Date.now() - last) / 86_400_000, st)
      } else if (w.status === 'known') knewBefore++
    }
    const base = Math.max((last?.levels[lv as Level] ?? 0) * ws.length, knewBefore)
    est += Math.min(ws.length, base + learned)
  }
  let exact = (est * 5000) / Math.max(5000, words.length)
  // 직접 정한 수준: 어휘량 재기 대신 그 등급 가운데를 바탕으로 (배워서 더 많이 알게 되면 그만큼 오른다)
  const myGrade = (await getKV<{ myGrade?: string }>('settings', {})).myGrade
  const mid = myGrade ? gradeMidWords(myGrade) : null
  if (mid !== null) {
    let learnedOnly = 0
    for (const w of words) {
      if (!(w.decision?.kind === 'learn' || (w.status === 'learning' && !w.decision))) continue
      const f = meaning.get(w.id)?.fsrs
      const st = f?.stability ?? 0
      const lr = f?.lastReviewAt ? new Date(f.lastReviewAt).getTime() : Date.now()
      learnedOnly += Math.min(1, st / KNOWN_STABILITY_DAYS) * retrievability((Date.now() - lr) / 86_400_000, st)
    }
    exact = Math.max(mid, mid + (learnedOnly * 5000) / Math.max(5000, words.length) * 0.5)
  }
  const scaled = Math.round(exact)
  const tierIdx = TIERS.findLastIndex((t) => scaled >= t.from)
  const tier = TIERS[tierIdx]
  const next = TIERS[tierIdx + 1] ?? null
  const detExact = exact >= 2750 ? lerp(VOCAB_TO_DET, exact) : null
  const det = detExact === null ? null : Math.round(detExact)
  const topExact = detExact === null ? null : Math.round(topPercentOfScore(detExact) * 10) / 10
  const top = topExact === null ? null : Math.round(topExact)
  const rank: Rank = {
    words: scaled,
    cefr: cefrOf(scaled),
    tier,
    next,
    toNext: next ? next.from - scaled : 0,
    inTier: next ? (scaled - tier.from) / (next.from - tier.from) : 1,
    det,
    top,
    topExact,
    place: topExact === null ? null : Math.max(1, Math.round(topExact * 10)),
    measured: !!last || mid !== null,
    manual: mid !== null ? myGrade : undefined,
    sinceCheck: last ? Math.floor((Date.now() - last.at) / 86_400_000) : null,
    checkDue: !!last && Date.now() - last.at >= CHECK_EVERY_DAYS * 86_400_000,
  }

  // 하루 한 번 기록해 두고, 7일쯤 전 기록과 비교한다
  const hist = await getKV<{ day: string; words: number; top: number | null }[]>('rankHistory', [])
  const today = dayKey()
  const kept = [...hist.filter((h) => h.day !== today), { day: today, words: scaled, top }].slice(-120)
  await setKV('rankHistory', kept)
  const weekAgo = dayKey(new Date(Date.now() - 7 * 86_400_000))
  rank.before = [...kept].reverse().find((h) => h.day <= weekAgo) ?? (kept.length > 1 ? kept[0] : undefined)
  return rank
}
