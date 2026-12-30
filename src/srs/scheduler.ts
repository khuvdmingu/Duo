import { DefaultScheduler, Rating, State } from 'ts-fsrs'
import type { Skill } from '@/data/types'

/**
 * FSRS 간격 반복 스케줄러 (ts-fsrs v6, FSRS-7 모델).
 * 처음 틀린 카드는 1분·10분 뒤 같은 판에서 다시 나온다 (다음 복습이 20분 넘게 뒤면 판 끝에 채점 없이 한 번 더 — 12/10 S1).
 * 목표 기억률은 카드 종류마다: 뜻·다른 뜻 0.9, 빈칸 문장(철자)·듣기 0.8 (12/9 C1 에서 0.85 → 12/10 P2 사용자 결정 ② 로 0.8).
 * 1월 말 목표는 뜻 카드로 세고, 철자·듣기까지 0.9 로 두면 복습이 시간을 다 먹는다 (scripts/sim-load.mjs).
 * 기억 모형(망각 곡선)은 같고 「언제 다시 낼지」만 다르다. 0.85 도 「조금 덜 자주」가 아니라 간격이 뜻 카드의 약 3배였다
 * (첫 「알았음」 뒤 뜻 4.8일 · 0.85 15일 · 0.8 37.6일). 12/10 엔 목표 날짜 전 21일 상한을 뒀다가, 12/11 (3차 결정 ②) 에
 * 「목표 날짜를 넘는 간격만 시험 전 3주 안으로 당기기」로 바꿨다 — 하루 45분 모의 실험에서 1/31 아는 단어 40% → 43%, 빈칸·듣기 답 6~7% 적음.
 */
const make = (desiredRetention: number, maximumInterval = 365) =>
  DefaultScheduler({
    desiredRetention,
    enableFuzz: true,
    enableShortTerm: true,
    learningSteps: ['1m', '10m'],
    relearningSteps: ['10m'],
    maximumInterval,
  })

/** 「다른 뜻」 카드는 0.8 (12/31 대표 뜻 먼저): 덜 쓰이는 뜻이 대표 뜻만큼 자주 돌아와 진도를 늦추지 않게. 첫 「알았음」 뒤 간격이 닷새에서 한 달 남짓으로 는다 */
export const RETENTION: Record<Skill, number> = { meaning: 0.9, sense: 0.8, spelling: 0.8, listening: 0.8 }

/** 뜻 카드용 (기본). 기억률 셈·새 카드 만들기처럼 종류와 상관없는 일에도 쓴다 */
export const schedulerPromise = make(RETENTION.meaning)
const skillScheduler = make(RETENTION.spelling)

/**
 * 카드 종류에 맞는 스케줄러.
 * 12/11 (3차 A3, 사용자 결정 ②): 빈칸·듣기의 「목표 날짜 전 21일 상한」을 뺐다. 간격은 FSRS 그대로고, 대신 다음 복습이
 * 목표 날짜를 넘는 카드만 시험 전 3주 안으로 당겨 고른다 (graduate.ts pulledDue · session.ts selectDue)
 */
export function schedulerFor(skill: Skill): typeof schedulerPromise {
  return RETENTION[skill] === RETENTION.meaning ? schedulerPromise : skillScheduler
}

/** 이 시각이 목표 날짜(그날 끝까지) 전인가 */
export function isBeforeGoal(goalDate: string | undefined, now: Date | number): boolean {
  return !!goalDate && new Date(now).getTime() <= new Date(`${goalDate}T23:59:59`).getTime()
}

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

/** 카드 한 장의 기억 곡선: 마지막 복습에서 days 일 지났을 때 떠올릴 확률 (0~1). 눈금용 (srs/recallScale.ts) */
export function recallCurve(s: Scheduler, c: SchedCard): (days: number) => number {
  const f = s.model.forgettingCurve as unknown as (m: unknown, days: number) => number
  return (days) => {
    const r = f(c, Math.max(0, days))
    return Number.isFinite(r) ? Math.max(0, Math.min(1, r)) : 0
  }
}

/**
 * 마지막 복습이 「지금」보다 늦은 카드는 방금 본 카드로 본다 (12/25 QA 2차).
 * 폰 시계를 앞으로 돌렸다가 되돌리면 이런 카드가 생긴다. ts-fsrs 는 지난 날이 음수면 오류를 내서
 * (SRSSchemaError: elapsedDays must be finite and non-negative) 그 카드의 답이 계속 저장되지 않았고, 목표 예상도 멈췄다.
 */
export function notAfter(card: SchedCard, now: Date | number): SchedCard {
  const t = new Date(now).getTime()
  return card.lastReviewAt && new Date(card.lastReviewAt).getTime() > t ? ({ ...card, lastReviewAt: new Date(t) } as SchedCard) : card
}

/** 실제 답 한 번을 채점한다. 저장해 둔 카드는 s.review 를 바로 부르지 말고 이것으로 (시계가 뒤로 간 카드도 받는다) */
export function reviewCard(s: Scheduler, card: SchedCard, grade: Grade, now: Date) {
  return s.review({ card: notAfter(card, now), grade, now })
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
