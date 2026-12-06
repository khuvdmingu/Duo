import { DefaultScheduler, Rating } from 'ts-fsrs'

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

export { Rating }

/** IndexedDB 에서 꺼낸 카드의 날짜가 문자열이면 Date 로 되돌린다 */
export function reviveCard(c: SchedCard): SchedCard {
  const anyC = c as SchedCard & { dueAt: Date | string; lastReviewAt: Date | string | null }
  return {
    ...c,
    dueAt: new Date(anyC.dueAt),
    lastReviewAt: anyC.lastReviewAt ? new Date(anyC.lastReviewAt) : null,
  } as SchedCard
}
