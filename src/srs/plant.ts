import { addDays, dayKey, getDays, type DayMap } from './streak'
import type { PlantHealth, PlantMood, PlantStage } from '@/components/plant'
import { PLANT_STAGE_NAME } from '@/components/plant'

/*
 * 화분 키우기 규칙 (12/8). 화분 그림은 components/plant.ts
 * - 따로 저장하지 않고 날마다의 학습 기록(DayMap)을 처음부터 다시 훑어 계산한다 → 숫자를 바꿔도 지난 기록에 그대로 적용
 * - 공부한 날마다 자란다: 하루 1 + 연속 보너스(최대 +0.5) + 새로 배운 단어 40개마다 +1
 * - 하루 빠지는 건 괜찮다. 2~3일 목마름(잎 색이 바램), 4~6일 시듦(잎이 떨어짐), 7일 빠지면 씨앗으로
 * - 되찾기: 씨앗이 된 뒤 3일 안에 다시 공부하면 예전 크기까지 3배 빠르게 자란다 (그림자로 목표가 보인다)
 * - 가지부터 자라고 천천히: 첫 가지 약 1주, 잎 차오름 약 4주, 풍성한 나무 약 7주, 꽃 약 11주
 */
export const PLANT_RULES = {
  /** 단계별 필요한 성장 (씨앗·새싹·줄기·첫 가지·가지 뻗기·잎 차오름·풍성한 나무·꽃) */
  stages: [0, 1, 4, 10, 20, 40, 70, 110],
  /** 새로 배운 단어 몇 개가 하루 성장 1 과 같은가 */
  wordsPerDay: 40,
  /** 연속 공부 보너스: 연속 n일이면 하루에 n/60 (최대 0.5) */
  streakBonusMax: 0.5,
  /** 연속으로 빠진 날: 이 날 수부터 목마름 · 시듦 · 씨앗 */
  thirstyFrom: 2,
  wiltFrom: 4,
  seedAfter: 7,
  /** 씨앗이 된 뒤 이 날 안에 다시 공부하면 되찾기 */
  comebackWindow: 3,
  comebackMult: 3,
}

export interface PlantView {
  stage: PlantStage
  name: string
  growth: number
  /** 다음 단계에 필요한 성장 (마지막 단계면 null) */
  next: number | null
  /** 다음 단계까지 공부할 날 (어림) */
  daysToNext: number | null
  health: PlantHealth
  mood: PlantMood
  /** 연속으로 빠진 날 (오늘은 아직 안 셈) */
  missed: number
  studiedToday: boolean
  /** 되찾는 중: 예전 크기와 그 단계 */
  comeback: { target: number; stage: PlantStage } | null
  /** 씨앗이 된 뒤 아직 다시 안 심었으면: 되찾기를 받을 수 있는 남은 날 (0 이면 지남) */
  replantLeft: number | null
  /** 오늘 되찾았나 / 오늘 단계가 올랐나 (축하용) */
  recoveredToday: boolean
  grewToday: boolean
  /** 가장 크게 키운 단계 */
  best: PlantStage
}

const stageOf = (g: number): PlantStage => {
  let s = 0
  PLANT_RULES.stages.forEach((need, i) => {
    if (g >= need) s = i
  })
  return (g < 1 ? 0 : s) as PlantStage
}

function between(a: string, b: string): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000)
}

/** 학습 기록으로 화분 상태 계산 (순수 함수, 시험하기 쉽게) */
export function computePlant(days: DayMap, today = new Date()): PlantView {
  const R = PLANT_RULES
  const t = dayKey(today)
  const studied = Object.keys(days)
    .filter((k) => (days[k]?.cards ?? 0) > 0 && k <= t)
    .sort()
  let growth = 0
  let best = 0
  let streak = 0
  let missed = 0
  let seedAt: string | null = null
  let lastSize = 0
  let comeback: number | null = null
  let recoveredOn = ''
  let stageBeforeToday: PlantStage = 0
  if (studied.length) {
    for (let d = new Date(studied[0]); dayKey(d) <= t; d = addDays(d, 1)) {
      const k = dayKey(d)
      if (k === t) stageBeforeToday = stageOf(growth)
      const rec = days[k]
      if ((rec?.cards ?? 0) > 0) {
        // 씨앗에서 다시 심기: 정해진 날 안이면 되찾기
        if (seedAt) {
          if (between(seedAt, k) <= R.comebackWindow && lastSize > 0) comeback = lastSize
          seedAt = null
        }
        // 하루 빠진 건 연속으로 쳐 준다 (쉬는 날)
        streak = missed <= 1 ? streak + 1 : 1
        missed = 0
        const mult = comeback !== null && growth < comeback ? R.comebackMult : 1
        growth += (1 + Math.min(R.streakBonusMax, streak / 60) + (rec?.newWords ?? 0) / R.wordsPerDay) * mult
        if (comeback !== null && growth >= comeback) {
          comeback = null
          recoveredOn = k
        }
        best = Math.max(best, growth)
      } else if (k !== t) {
        missed++
        if (missed >= R.seedAfter && growth > 0) {
          lastSize = growth
          growth = 0
          comeback = null
          seedAt = k
        }
      }
    }
  }
  const stage = stageOf(growth)
  const studiedToday = (days[t]?.cards ?? 0) > 0
  const health: PlantHealth = missed >= R.wiltFrom ? 'wilting' : missed >= R.thirstyFrom ? 'thirsty' : 'ok'
  const next = stage < R.stages.length - 1 ? R.stages[stage + 1] : null
  const perDay = 1.3 * (comeback !== null ? R.comebackMult : 1)
  const grewToday = studiedToday && stage > stageBeforeToday
  const recoveredToday = recoveredOn === t
  const mood: PlantMood =
    stage === 0
      ? 'sleep'
      : comeback !== null
        ? 'fired'
        : health === 'wilting'
          ? 'sad'
          : health === 'thirsty'
            ? 'worried'
            : recoveredToday || grewToday || stage >= 6
              ? 'grin'
              : 'smile'
  return {
    stage,
    name: PLANT_STAGE_NAME[stage],
    growth,
    next,
    daysToNext: next === null ? null : Math.max(1, Math.ceil((next - growth) / perDay)),
    health,
    mood,
    missed,
    studiedToday,
    comeback: comeback !== null ? { target: comeback, stage: stageOf(comeback) } : null,
    replantLeft: seedAt ? Math.max(0, R.comebackWindow - between(seedAt, t)) : null,
    recoveredToday,
    grewToday,
    best: stageOf(best),
  }
}

let last: PlantView | null = null
const listeners = new Set<(p: PlantView) => void>()

/** 마지막으로 계산한 화분 (무대가 그릴 때 바로 쓴다) */
export function plantNow(): PlantView | null {
  return last
}

export function onPlant(f: (p: PlantView) => void): () => void {
  listeners.add(f)
  return () => listeners.delete(f)
}

/** 기록을 읽어 다시 계산 (홈이 열릴 때·공부를 마칠 때) */
export async function loadPlant(): Promise<PlantView> {
  last = computePlant(await getDays())
  listeners.forEach((f) => f(last!))
  return last
}

/** 홈에 보여 줄 한 줄 */
export function plantLine(p: PlantView): string {
  if (p.stage === 0 && p.replantLeft !== null && p.replantLeft > 0) return `씨앗이 됐어요. ${p.replantLeft}일 안에 다시 심으면 예전 나무까지 3배 빠르게 자라요`
  if (p.stage === 0) return '오늘 공부하면 씨앗에서 싹이 터요'
  if (p.comeback) return `되찾는 중 · ${PLANT_STAGE_NAME[p.comeback.stage]}까지 3배 빠르게 자라요`
  if (p.recoveredToday) return '예전 나무를 되찾았어요!'
  if (p.health === 'wilting') return `${p.missed}일째 물을 못 받아 잎이 떨어지고 있어요`
  if (p.health === 'thirsty') return `${p.missed}일째 목말라해요. 한 판이면 다시 살아나요`
  if (p.next === null) return `${p.name} · 다 자랐어요`
  return `${p.name} · ${PLANT_STAGE_NAME[p.stage + 1]}까지 공부 ${p.daysToNext}일쯤`
}
