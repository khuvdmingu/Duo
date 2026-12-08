import { DefaultScheduler, Rating, State } from 'ts-fsrs'

/**
 * FSRS 간격 반복 스케줄러 (ts-fsrs v6, FSRS-7 모델).
 * 목표 기억률 90%. 처음 틀린 카드는 1분·10분 뒤 같은 세션에서 다시 나온다.
 */
export const schedulerPromise = DefaultScheduler({
  desiredRetention: 0.9,
  enableFuzz: true,
  enableShortTerm: true,
  learningSteps: ['1m', '10m'],
  relearningSteps: ['10m'],
  maximumInterval: 365,
})

export type Scheduler = Awaited<typeof schedulerPromise>
export type SchedCard = ReturnType<Scheduler['newCard']>
export type Grade = typeof Rating.Again | typeof Rating.Hard | typeof Rating.Good | typeof Rating.Easy

export { Rating, State }

/** 이 시각에 떠올릴 확률 (FSRS 가 예측한 기억률 0~1). 처음 보는 카드는 0 */
export function recallAt(s: Scheduler, c: SchedCard, now: number | Date = Date.now()): number {
  if (!c.reps || !c.lastReviewAt) return 0
  const t = Math.max(0, (new Date(now).getTime() - new Date(c.lastReviewAt).getTime()) / 86_400_000)
  const r = (s.model.forgettingCurve as unknown as (m: unknown, days: number) => number)(c, t)
  return Number.isFinite(r) ? Math.max(0, Math.min(1, r)) : 0
}

/** IndexedDB 에서 꺼낸 카드의 날짜가 문자열이면 Date 로 되돌린다 */
export function reviveCard(c: SchedCard): SchedCard {
  const anyC = c as SchedCard & { dueAt: Date | string; lastReviewAt: Date | string | null }
  return {
    ...c,
    dueAt: new Date(anyC.dueAt),
    lastReviewAt: anyC.lastReviewAt ? new Date(anyC.lastReviewAt) : null,
  } as SchedCard
}
