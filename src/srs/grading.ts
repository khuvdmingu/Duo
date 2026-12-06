import { Rating, type Grade } from './scheduler'
import type { Skill } from '@/data/types'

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

/** 뜻 카드: 스스로 채점. 뜻 보기까지 2.5초 안이고 "알았음"이면 Easy */
export function gradeSelf(answer: SelfAnswer, revealMs: number): Grade {
  if (answer === 'again') return Rating.Again
  if (answer === 'hard') return Rating.Hard
  return revealMs <= 2_500 ? Rating.Easy : Rating.Good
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
