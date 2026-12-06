import { db } from '@/db/db'
import { KNOWN_STABILITY_DAYS, LEVELS, type CardRow, type Level, type Settings, type Word } from '@/data/types'
import { daysUntil } from '@/lib/utils'

/*
 * 목표 진도 계산
 * - 목표 단어: 목표 수준(기본 B2·C1)의 Oxford 단어 + 직접 넣은 단어
 * - "안다": ① 빠른 거르기에서 안다고 답했고 검증에서 아직 틀리지 않음
 *          ② 또는 뜻 카드를 2번 이상 복습했고 기억 안정도가 7일 이상
 */

export function inGoal(w: Word, s: Settings): boolean {
  if (w.status === 'suspended') return false
  if (w.source === 'user') return true
  return w.level !== null && s.goalLevels.includes(w.level)
}

export function isKnown(w: Word, meaning?: CardRow): boolean {
  if (w.status === 'known') return true
  if (!meaning) return false
  return meaning.fsrs.reps >= 2 && meaning.fsrs.stability >= KNOWN_STABILITY_DAYS
}

/**
 * 단어 상태를 사람이 읽는 말로 — 「원래 알던 단어」와 「배워서 알게 된 단어」를 나눈다
 * - 원래 앎 · 확인 전: 처음 볼 때 「알아요」, 며칠 뒤 확인 카드를 아직 안 봄
 * - 원래 앎: 확인 카드도 맞힘
 * - 익힘: 「외울게요」로 배워서 뜻 카드 기억 안정도가 7일을 넘음
 * - 배우는 중 (확인에서 틀림): 「알아요」 했지만 확인 카드에서 틀려 다시 배우는 단어
 */
export type KnowKey = 'original-pending' | 'original' | 'learned' | 'learning' | 'relearning' | 'new' | 'suspended'
export const KNOW_LABEL: Record<KnowKey, string> = {
  'original-pending': '원래 앎 · 확인 전',
  original: '원래 앎',
  learned: '익힘',
  learning: '배우는 중',
  relearning: '배우는 중 (확인에서 틀림)',
  new: '안 배움',
  suspended: '뺌',
}
export function knowState(w: Word, meaning?: CardRow): KnowKey {
  if (w.status === 'suspended') return 'suspended'
  if (w.status === 'new') return 'new'
  if (w.status === 'known') return !meaning || meaning.fsrs.reps === 0 ? 'original-pending' : 'original'
  if (isKnown(w, meaning)) return 'learned'
  return w.decision?.kind === 'known' ? 'relearning' : 'learning'
}

export interface GoalProgress {
  total: number
  target: number
  known: number
  /** 아는 단어 중 원래 알던 것 (「알아요」) */
  screenedKnown: number
  /** 아는 단어 중 배워서 익힌 것 */
  learnedKnown: number
  learning: number
  untouched: number
  daysLeft: number
  /** 목표 날짜에 닿으려면 하루에 새로 소개해야 할 단어 수 */
  neededPerDay: number
  byLevel: { level: Level; total: number; known: number }[]
}

export async function computeGoal(s: Settings): Promise<GoalProgress> {
  const words = (await db.words.toArray()).filter((w) => inGoal(w, s))
  const meaning = new Map(
    (await db.cards.where('skill').equals('meaning').toArray()).map((c) => [c.wordId, c] as const),
  )
  let known = 0
  let screenedKnown = 0
  let learnedKnown = 0
  let learning = 0
  let untouched = 0
  const lv = new Map<Level, { total: number; known: number }>()
  for (const w of words) {
    const k = isKnown(w, meaning.get(w.id))
    if (k) known++
    if (w.status === 'known') screenedKnown++
    else if (k) learnedKnown++
    else if (w.status === 'learning') learning++
    else if (w.status === 'new') untouched++
    if (w.level) {
      const e = lv.get(w.level) ?? { total: 0, known: 0 }
      e.total++
      if (k) e.known++
      lv.set(w.level, e)
    }
  }
  const target = Math.ceil(words.length * s.goalRatio)
  const daysLeft = daysUntil(s.goalDate)
  // 새 단어가 "안다"(안정도 7일)에 이르기까지 대략 5일. 배우는 중인 단어의 70%는 그 전에 넘어간다고 본다.
  const remaining = Math.max(0, target - known - Math.round(learning * 0.7))
  const neededPerDay = remaining === 0 ? 0 : Math.ceil(remaining / Math.max(1, daysLeft - 5))
  return {
    total: words.length,
    target,
    known,
    screenedKnown,
    learnedKnown,
    learning,
    untouched,
    daysLeft,
    neededPerDay,
    byLevel: LEVELS.filter((l) => lv.has(l)).map((l) => ({ level: l, ...lv.get(l)! })),
  }
}

export const AUTO_MIN = 5
export const AUTO_MAX = 40

/** 오늘 새 단어 목표: auto 면 목표 진도로 계산, 목표를 넘었으면 10개씩 꾸준히 */
export async function dailyNewTarget(s: Settings): Promise<{ value: number; tooMuch: boolean }> {
  if (s.dailyNewMode === 'fixed') return { value: s.dailyNew, tooMuch: false }
  const g = await computeGoal(s)
  if (g.neededPerDay === 0) return { value: 10, tooMuch: false }
  return {
    value: Math.min(AUTO_MAX, Math.max(AUTO_MIN, g.neededPerDay)),
    tooMuch: g.neededPerDay > AUTO_MAX,
  }
}

/** 처음 넣을 때의 순서: 목표 수준(B2 → C1) 먼저, 그다음 낮은 수준, 수준 없는 단어 */
export function basePriority(level: Level | null, rank: number, goalLevels: Level[]): number {
  if (level && goalLevels.includes(level)) return goalLevels.indexOf(level) * 100_000 + rank
  if (level) return 500_000 + LEVELS.indexOf(level) * 100_000 + rank
  return 900_000 + rank
}
