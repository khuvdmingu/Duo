/*
 * 시험 점수로 어휘 출발점 잡기 (12/7)
 * - DET → 어휘량: rank.ts 의 「어휘량 → 비슷한 DET 점수」(CEFR 경계를 이은 선)를 거꾸로
 *   DET ↔ CEFR: B1 60–95 · B2 100–125 · C1 130–150 · C2 155–160 (DET 공식 대응)
 * - TOEIC L&R → CEFR (ETS 대응표 최소 점수): A1 120 · A2 225 · B1 550 · B2 785 · C1 945
 *   → 그 구간 안 위치로 Milton & Alexiou 수준별 어휘량(B1 2750–3250, B2 3250–3750, C1 3750–4500)에 맞춘다
 * - 오래된 점수일수록 덜 믿는다: 무게 = 1 / (1 + 지난 해)
 * - 점수만으로 단어를 바로 빼지 않는다. 「거의 다 알 수준」을 골라 빠른 거르기(표본 확인)에 쓴다
 */
import type { Level, Settings } from '@/data/types'

export type TestScores = NonNullable<Settings['testScores']>

const DET_TO_VOCAB: [number, number][] = [
  [10, 1000],
  [60, 2750],
  [97.5, 3250],
  [127.5, 3750],
  [152.5, 4500],
  [160, 5000],
]
const TOEIC_TO_VOCAB: [number, number][] = [
  [120, 1000],
  [225, 1500],
  [550, 2750],
  [785, 3250],
  [945, 3750],
  [990, 4100],
]

function lerp(points: [number, number][], x: number): number {
  if (x <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]
    const [x1, y1] = points[i]
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)
  }
  return points[points.length - 1][1]
}

/** 'YYYY-MM' → 지금까지 지난 해 (없으면 1년으로 본다) */
function yearsAgo(ym?: string, now = new Date()): number {
  if (!ym) return 1
  const [y, m] = ym.split('-').map(Number)
  if (!y) return 1
  return Math.max(0, (now.getFullYear() - y) + (now.getMonth() + 1 - (m || 1)) / 12)
}

export interface ScoreEstimate {
  /** 5,000 기준 어휘량 */
  words: number
  /** 믿는 정도 0~1 (점수가 오래될수록 작다) */
  weight: number
  /** 어디서 왔나 (화면 설명용) */
  from: string[]
}

export function scoreEstimate(t: TestScores | undefined, now = new Date()): ScoreEstimate | null {
  if (!t) return null
  const parts: { v: number; w: number; label: string }[] = []
  // DET: 평소 점수와 최고 점수가 둘 다 있으면 가운데 (유형 공부로 오른 몫은 어휘가 아닐 수 있다)
  const dets = [t.det, t.detBest].filter((x): x is number => typeof x === 'number' && x >= 10 && x <= 160)
  if (dets.length) {
    const d = dets.reduce((a, b) => a + b, 0) / dets.length
    parts.push({ v: lerp(DET_TO_VOCAB, d), w: 1 / (1 + yearsAgo(t.detAt, now)), label: `DET ${dets.join(', ')}` })
  }
  if (typeof t.toeic === 'number' && t.toeic >= 10 && t.toeic <= 990) parts.push({ v: lerp(TOEIC_TO_VOCAB, t.toeic), w: 0.8 / (1 + yearsAgo(t.toeicAt, now)), label: `TOEIC ${t.toeic}` })
  if (!parts.length) return null
  const wsum = parts.reduce((s, p) => s + p.w, 0)
  return { words: Math.round(parts.reduce((s, p) => s + p.v * p.w, 0) / wsum), weight: Math.min(1, wsum), from: parts.map((p) => p.label) }
}

/** Oxford 수준별 단어 수 (A1 부터 차례로 채워 간다고 본다) */
const LEVEL_SIZE: [Level, number][] = [
  ['A1', 902],
  ['A2', 871],
  ['B1', 808],
  ['B2', 1428],
  ['C1', 1313],
]

/**
 * 어휘량 → 수준별 아는 비율. 쉬운 수준부터 차례로 채운다고 보고, 경계는 조금 무르게
 * (실력 모델 출발값·어휘 위치에서 근거 없는 단어의 비율로 쓴다)
 */
export function levelRatesOf(words: number): Partial<Record<Level, number>> {
  const total = LEVEL_SIZE.reduce((s, [, n]) => s + n, 0)
  let left = (words * total) / 5000
  const out: Partial<Record<Level, number>> = {}
  for (const [lv, n] of LEVEL_SIZE) {
    const r = Math.max(0, Math.min(1, left / n))
    out[lv] = 0.05 + 0.9 * r
    left -= n
  }
  return out
}

/** 빠른 거르기 대상: 어휘량으로 보면 거의 다 알 수준 (쉬운 쪽부터 꽉 찬 수준) */
export function fastScreenLevels(words: number): Level[] {
  const total = LEVEL_SIZE.reduce((s, [, n]) => s + n, 0)
  let left = (words * total) / 5000
  const out: Level[] = []
  for (const [lv, n] of LEVEL_SIZE) {
    if (left >= n) out.push(lv)
    left -= n
  }
  return out
}

/**
 * 어휘량 재기 결과로 빠른 거르기 대상 (12/8, 말해보카처럼 첫 테스트 → 거르기): A1 부터 차례로
 * 보정 정답률이 85% 이상인 수준까지. 중간에 낮은 수준이 나오면 거기서 멈춘다 (쉬운 수준부터 채운다고 보고)
 */
export const PLACEMENT_FAST = 0.85
/**
 * 12/12: 85% 에 못 미친 첫 수준도 75% 이상이면 하나 더 넣는다 — 재기는 수준마다 12개라 ±10%p 쯤 흔들려서 실제로는 90% 일 수 있고,
 * 수준 전체는 통과 못 해도 흔한 절반은 통과할 수 있다 (빠른 거르기가 수준이 통과 못 하면 흔한 절반만 따로 본다, yesno.ts fastMore).
 * 표본으로 답한 단어는 어차피 하나씩 거른 것으로 남는다. 75% 밑은 흔한 절반도 통과할 가망이 없어 넣지 않는다 (scripts/sim-screen.mjs)
 */
export const PLACEMENT_FAST_HALF = 0.75
export function placementFastLevels(levels: Partial<Record<Level, number>>): Level[] {
  const out: Level[] = []
  for (const [lv] of LEVEL_SIZE) {
    const r = levels[lv] ?? 0
    if (r < PLACEMENT_FAST) {
      if (r >= PLACEMENT_FAST_HALF) out.push(lv)
      break
    }
    out.push(lv)
  }
  return out
}

/**
 * 표본 확인 규칙 (12/9 C3, 순차): 수준마다 20개. 다 맞으면 그 수준 나머지를 한꺼번에 아는 단어로.
 * 12/10 사용자 결정 ④: 하나 틀리면 10개를 더 물어 30개 중 29개(틀린 게 하나까지)여야 통과, 둘 넘게 틀리면 통과 못 함.
 * 통과 확률 — 실제 90% 아는 수준: 12/9 규칙 42% → 약 20%, 80%: 4.8% → 1.6%. 통과 못 한 수준은 다음 어휘량 재기 전까지 다시 못 한다(fastAllowed).
 */
export const FAST_SAMPLE = 20
export const FAST_MORE = 10
export const FAST_MAX_MISS = 1
/** 예전 규칙의 정답률 (화면 글에서만 쓰던 값, 남겨 둠) */
export const FAST_PASS = 0.9

/** 표본 판단: pass = 통과 · more = 10개 더 · fail = 통과 못 함. extended = 이미 더 물어봤나 */
/**
 * available: 이번에 거르기 시작할 때 그 수준에 남아 있던 단어 수 (표본 + 나머지). 20개를 못 채운 표본은
 * 남은 단어가 20개 밑이라 더 낼 게 없을 때만 인정한다 (3차 B2: 15~19개만 다 맞히고 나가도 통과되던 것)
 */
export function fastVerdict(asked: number, ok: number, extended: boolean, available = Infinity): 'pass' | 'more' | 'fail' {
  const miss = asked - ok
  if (asked < 15 || miss > FAST_MAX_MISS) return 'fail'
  if (asked < FAST_SAMPLE && available > asked) return 'fail'
  // 더 물었으면 10개를 다 답해야 통과 (12/10 F2: 하나만 더 답하고 나가면 통과되던 것)
  if (extended) return asked >= FAST_SAMPLE + FAST_MORE ? 'pass' : 'fail'
  return miss === 0 ? 'pass' : 'more'
}

/** 빠른 거르기는 목표 수준에 쓰지 않는다 (12/9 결정 ③): 1월 목표 진도가 확인 안 된 단어로 채워지지 않게 */
export function withoutGoal(levels: Level[], goal: Level[]): Level[] {
  return levels.filter((l) => !goal.includes(l))
}
