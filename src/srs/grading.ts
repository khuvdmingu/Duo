import { Rating, type Grade } from './scheduler'
import type { LogRow, Skill } from '@/data/types'

/**
 * 자동 채점: 정답 여부 + 걸린 시간.
 * DET는 시간 제한이 있어서, 맞혀도 느리면 덜 익은 단어로 본다.
 */
const THRESHOLDS: Record<Exclude<Skill, 'meaning' | 'sense'>, { fast: number; slow: number }> = {
  spelling: { fast: 4_000, slow: 12_000 }, // Fill in the Blanks 제한 20초
  listening: { fast: 6_000, slow: 15_000 },
}

export function gradeTyped(skill: Exclude<Skill, 'meaning' | 'sense'>, correct: boolean, ms: number): Grade {
  if (!correct) return Rating.Again
  const t = THRESHOLDS[skill]
  if (ms <= t.fast) return Rating.Easy
  if (ms > t.slow) return Rating.Hard
  return Rating.Good
}

export type SelfAnswer = 'again' | 'hard' | 'good'

/**
 * 뜻 카드: 스스로 채점. 뜻 보기까지 2.5초 안이고 "알았음"이면 Easy.
 * strict (12/9 C5, 내 기록에서 Easy 뒤 다음 복습 정답률이 목표보다 눈에 띄게 낮을 때만 켜짐 — easyCheck):
 * 첫 두 번의 답(reps 0·1)은 빨라도 Good, 그 뒤로는 1.5초 안일 때만 Easy. 넘기기에 익숙해지면 2.5초는 쉽게 나오고,
 * Easy 는 간격을 크게 늘려 섣불리 붙으면 다음 복습에서 잊는다.
 */
export function gradeSelf(answer: SelfAnswer, revealMs: number, strict?: { reps: number }): Grade {
  if (answer === 'again') return Rating.Again
  if (answer === 'hard') return Rating.Hard
  if (strict) return strict.reps >= 2 && revealMs <= 1_500 ? Rating.Easy : Rating.Good
  return revealMs <= 2_500 ? Rating.Easy : Rating.Good
}

export interface FollowUp {
  n: number
  acc: number
}

/** Easy 판정을 조일지: Easy 뒤 다음 복습을 30번 넘게 봤고 정답률이 85% 밑 (목표 90%) */
export const EASY_MIN_N = 30
export const EASY_MIN_ACC = 0.85

/**
 * 뜻 카드의 「바로 앎(Easy)」·「알았음(Good)」 뒤 다음 복습 정답률 (12/9 C5).
 * 같은 카드의 다음 답 중 12시간 넘게 뒤의 것(같은 판 다시 보기 말고 진짜 다음 복습)만 센다.
 */
export function easyCheck(logs: Pick<LogRow, 'cardId' | 'skill' | 'at' | 'rating' | 'correct'>[]): { easy: FollowUp; good: FollowUp; strict: boolean } {
  const by = new Map<string, typeof logs>()
  for (const l of logs) if (l.skill === 'meaning') (by.get(l.cardId) ?? by.set(l.cardId, []).get(l.cardId)!).push(l)
  const tally = { [Rating.Easy]: { n: 0, ok: 0 }, [Rating.Good]: { n: 0, ok: 0 } } as Record<number, { n: number; ok: number }>
  for (const ls of by.values()) {
    ls.sort((a, b) => a.at - b.at)
    for (let i = 0; i < ls.length - 1; i++) {
      const t = tally[ls[i].rating]
      if (!t) continue
      const next = ls.slice(i + 1).find((x) => x.at - ls[i].at >= 12 * 3_600_000)
      if (!next) continue
      t.n++
      if (next.correct) t.ok++
    }
  }
  const f = (t: { n: number; ok: number }): FollowUp => ({ n: t.n, acc: t.n ? t.ok / t.n : 0 })
  const easy = f(tally[Rating.Easy])
  return { easy, good: f(tally[Rating.Good]), strict: easy.n >= EASY_MIN_N && easy.acc < EASY_MIN_ACC }
}

/** 예측 기억률 구간 */
export const RECALL_BANDS: { label: string; lo: number; hi: number }[] = [
  { label: '0.8 밑', lo: 0, hi: 0.8 },
  { label: '0.8~0.9', lo: 0.8, hi: 0.9 },
  { label: '0.9 위', lo: 0.9, hi: Infinity },
]

/**
 * 예측 기억률 대 실제 (12/10 M2): 답하기 직전 예측(r)이 있는 답 중 같은 카드의 앞 답에서 12시간 넘게 지난 것만, 힌트 없이.
 * 같은 판에서 몇 분 뒤 다시 본 답은 예측도 실제도 100% 가까이라 섞이면 둘 다 그쪽으로 끌린다.
 * all 은 앞 답을 찾을 전체 기록 (recent 보다 넓어도 된다).
 */
export function recallCalibration(
  recent: Pick<LogRow, 'cardId' | 'skill' | 'at' | 'correct' | 'r' | 'hint'>[],
  all: Pick<LogRow, 'cardId' | 'at'>[] = recent,
): { answers: typeof recent; bands: { label: string; n: number; pred: number; actual: number }[] } {
  const times = new Map<string, number[]>()
  for (const l of all) (times.get(l.cardId) ?? times.set(l.cardId, []).get(l.cardId)!).push(l.at)
  for (const t of times.values()) t.sort((a, b) => a - b)
  const prevAt = (l: { cardId: string; at: number }) => {
    let p = -Infinity
    for (const x of times.get(l.cardId) ?? []) {
      if (x >= l.at) break
      p = x
    }
    return p
  }
  const answers = recent.filter((l) => typeof l.r === 'number' && !l.hint && l.at - prevAt(l) > 12 * 3_600_000)
  const bands = RECALL_BANDS.map(({ label, lo, hi }) => {
    const xs = answers.filter((l) => l.r! >= lo && l.r! < hi)
    return { label, n: xs.length, pred: xs.length ? xs.reduce((a, l) => a + l.r!, 0) / xs.length : 0, actual: xs.length ? xs.filter((l) => l.correct).length / xs.length : 0 }
  })
  return { answers, bands }
}

/**
 * 슬라이더 채점: 0~100 "얼마나 잘 떠올렸나". FSRS 는 4단계만 받으므로 구간으로 나눈다.
 * 0~24 몰랐음(Again) · 25~54 겨우(Hard) · 55~84 알았음(Good) · 85~100 바로(Easy)
 */
export const SLIDER_ZONES = [
  { min: 0, label: '몰랐음', tone: 'var(--danger)' },
  { min: 25, label: '겨우 떠올림', tone: 'var(--warning)' },
  { min: 55, label: '알았음', tone: 'var(--success)' },
  { min: 85, label: '바로 앎', tone: 'var(--primary)' },
] as const

export function sliderZone(v: number): number {
  return v >= 85 ? 3 : v >= 55 ? 2 : v >= 25 ? 1 : 0
}

export function gradeSlider(v: number): Grade {
  return [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy][sliderZone(v)] as Grade
}

/** 철자 비교: 대소문자·앞뒤 공백 무시, 영국식/미국식은 단어 데이터의 forms 로 허용 */
export function normalize(s: string): string {
  return s.trim().toLowerCase().replace(/[’']/g, "'")
}
