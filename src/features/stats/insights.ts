import { allLogs, allWords, db, getKV, setKV } from '@/db/db'
import { LEVELS, type Level, type PlacementResult } from '@/data/types'
import { startOfToday } from '@/lib/utils'
import { addDays, dayKey, getDays, type DayMap } from '@/srs/streak'

/*
 * 통계 탭(기간별 · 학습별 · 어휘력)에 쓰는 숫자 (말해보카 학습 통계 화면을 1인 앱에 맞게)
 * - 학습 단어 단계: 뜻 카드의 다음 복습까지 간격으로 나눈다 — 1단계 서툰(30일 이하) · 2단계 숙달(31~120일) · 3단계 매우 숙달(121일~)
 *   · 재도전 = 복습일을 지나친 단어 (오늘 이전이 복습일)
 * - 복습 정답률: 힌트를 보거나 재도전인 답은 뺀다
 */
export interface PeriodBar {
  label: string
  minutes: number
  cards: number
}

export interface StageCounts {
  s1: number
  s2: number
  s3: number
  retry: number
  /** 아직 첫 복습 전 (「알아요」 확인 대기 등) */
  notYet: number
}

export interface LevelRow {
  level: Level
  total: number
  learned: number
  knewBefore: number
  likelyKnown: number
  unknown: number
}

export interface Insights {
  days: DayMap
  minutesByDay: Map<string, number>
  week: PeriodBar[]
  month: PeriodBar[]
  year: PeriodBar[]
  split: { learned: number; known: number; reviewed: number; weekLearned: number; weekKnown: number; weekReviewed: number }
  reviewAcc: { ok: number; n: number; hint: number; overdue: number }
  stages: StageCounts
  stageHistory: ({ day: string } & StageCounts)[]
  levels: LevelRow[]
  rankHistory: { day: string; words: number; top: number | null }[]
}

const DAY = 86_400_000

export async function loadInsights(): Promise<Insights> {
  const [days, logs, words, meaningCards, placements, rankHistory] = await Promise.all([
    getDays(),
    allLogs(),
    allWords(),
    db.cards.where('skill').equals('meaning').toArray(),
    getKV<PlacementResult[]>('placements', []),
    getKV<{ day: string; words: number; top: number | null }[]>('rankHistory', []),
  ])
  const today = new Date()
  const todayStart = startOfToday()

  // ---- 기간별: 날짜별 분·카드 ----
  const minutesByDay = new Map<string, number>()
  for (const l of logs) {
    const k = dayKey(new Date(l.at))
    minutesByDay.set(k, (minutesByDay.get(k) ?? 0) + l.ms / 60_000)
  }
  const dayBar = (d: Date, label: string): PeriodBar => ({ label, minutes: Math.round((minutesByDay.get(dayKey(d)) ?? 0) * 10) / 10, cards: days[dayKey(d)]?.cards ?? 0 })
  const WD = ['일', '월', '화', '수', '목', '금', '토']
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i - 6)
    return dayBar(d, i === 6 ? '오늘' : WD[d.getDay()])
  })
  const month = Array.from({ length: 30 }, (_, i) => {
    const d = addDays(today, i - 29)
    return dayBar(d, `${d.getMonth() + 1}/${d.getDate()}`)
  })
  const year = Array.from({ length: 12 }, (_, i) => {
    const m = new Date(today.getFullYear(), today.getMonth() - 11 + i, 1)
    let minutes = 0
    let cards = 0
    for (let d = new Date(m); d.getMonth() === m.getMonth(); d = addDays(d, 1)) {
      minutes += minutesByDay.get(dayKey(d)) ?? 0
      cards += days[dayKey(d)]?.cards ?? 0
    }
    return { label: `${m.getMonth() + 1}월`, minutes: Math.round(minutes), cards }
  })

  // ---- 학습별: 새로 배운 · 이미 아는 · 복습 단어, 복습 정답률 ----
  const weekAgo = todayStart - 6 * DAY
  let learned = 0
  let known = 0
  let weekLearned = 0
  let weekKnown = 0
  for (const w of words) {
    if (!w.decision) continue
    if (w.decision.kind === 'learn') {
      learned++
      if (w.decision.at >= weekAgo) weekLearned++
    } else {
      known++
      if (w.decision.at >= weekAgo) weekKnown++
    }
  }
  const reviewed = new Set(logs.map((l) => l.wordId)).size
  const weekReviewed = new Set(logs.filter((l) => l.at >= weekAgo).map((l) => l.wordId)).size
  const since30 = todayStart - 29 * DAY
  const recent = logs.filter((l) => l.at >= since30 && l.fmt !== 'confuse') // 헷갈리는 철자는 틀린 것만 적힌다
  const counted = recent.filter((l) => !l.hint && !l.overdue)
  const reviewAcc = {
    ok: counted.filter((l) => l.correct).length,
    n: counted.length,
    hint: recent.filter((l) => l.hint).length,
    overdue: recent.filter((l) => l.overdue && !l.hint).length,
  }

  // ---- 어휘력: 학습 단어 단계 ----
  const status = new Map(words.map((w) => [w.id, w.status]))
  const stages: StageCounts = { s1: 0, s2: 0, s3: 0, retry: 0, notYet: 0 }
  for (const c of meaningCards) {
    const st = status.get(c.wordId)
    if (c.unlocked !== 1 || (st !== 'learning' && st !== 'known')) continue
    const last = c.fsrs.lastReviewAt ? new Date(c.fsrs.lastReviewAt).getTime() : 0
    if (c.due < todayStart) stages.retry++
    else if (!last) stages.notYet++
    else {
      const gap = (c.due - last) / DAY
      if (gap <= 30) stages.s1++
      else if (gap <= 120) stages.s2++
      else stages.s3++
    }
  }
  // 하루 한 번 기록해 두고 추이를 그린다
  const hist = await getKV<({ day: string } & StageCounts)[]>('stageHistory', [])
  const tk = dayKey()
  const stageHistory = [...hist.filter((h) => h.day !== tk), { day: tk, ...stages }].slice(-365)
  await setKV('stageHistory', stageHistory)

  // ---- 어휘력: 수준별 학습 현황 (Oxford 단어) ----
  const last = placements.at(-1)
  const levels: LevelRow[] = LEVELS.map((level) => {
    const ws = words.filter((w) => w.source === 'oxford' && w.level === level && w.status !== 'suspended')
    // 「알아요」 했다가 확인에서 틀려 배우는 단어도 여기에 (12/28 Duet T12: 어느 칸에도 안 들어가 합이 전체보다 작았다)
    const learnedN = ws.filter((w) => w.status !== 'new' && (w.status === 'learning' || w.decision?.kind === 'learn')).length
    const knewBefore = ws.filter((w) => w.status === 'known' && w.decision?.kind !== 'learn').length
    const untouched = ws.filter((w) => w.status === 'new').length
    // 거르기에서 「모름」 한 단어는 알 것 같은 단어로 짐작하지 않는다 (12/28 Duet T12)
    const missed = ws.filter((w) => w.status === 'new' && w.screened?.ok === false).length
    const likelyKnown = Math.round((last?.levels[level] ?? 0) * (untouched - missed))
    return { level, total: ws.length, learned: learnedN, knewBefore, likelyKnown, unknown: untouched - likelyKnown }
  }).filter((r) => r.total > 0)

  return { days, minutesByDay, week, month, year, split: { learned, known, reviewed, weekLearned, weekKnown, weekReviewed }, reviewAcc, stages, stageHistory, levels, rankHistory }
}
