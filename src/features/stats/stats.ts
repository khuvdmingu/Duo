import { db } from '@/db/db'
import { CARD_KINDS, type Skill } from '@/data/types'
import { startOfToday } from '@/lib/utils'
import { addDays, dayKey, getDays } from '@/srs/streak'

export interface DayStat {
  key: string
  label: string // 12/6
  cards: number
  correct: number
  newWords: number
  minutes: number
}

export interface HourStat {
  hour: number
  cards: number
  correct: number
}

export interface SkillStat {
  skill: Skill
  cards: number
  correct: number
  medianMs: number
}

export interface Stats {
  days: DayStat[]
  hours: HourStat[]
  skills: SkillStat[]
  forecast: { label: string; cards: number }[]
  totalCards: number
  totalMinutes: number
  accuracy30: number
  bestHour: HourStat | null
}

const median = (xs: number[]) => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

export async function loadStats(span = 14): Promise<Stats> {
  const logs = await db.logs.toArray()
  const dayRecs = await getDays()
  const today = new Date()
  const since30 = startOfToday(addDays(today, -29))

  // 일자별 (최근 span 일)
  const days: DayStat[] = Array.from({ length: span }, (_, i) => {
    const d = addDays(today, i - span + 1)
    return { key: dayKey(d), label: `${d.getMonth() + 1}/${d.getDate()}`, cards: 0, correct: 0, newWords: dayRecs[dayKey(d)]?.newWords ?? 0, minutes: 0 }
  })
  const byKey = new Map(days.map((d) => [d.key, d]))
  // 시간대별·기술별 (최근 30일)
  const hours: HourStat[] = Array.from({ length: 24 }, (_, h) => ({ hour: h, cards: 0, correct: 0 }))
  const skillMs = new Map<Skill, number[]>(CARD_KINDS.map((s) => [s, []]))
  const skills = new Map<Skill, SkillStat>(CARD_KINDS.map((s) => [s, { skill: s, cards: 0, correct: 0, medianMs: 0 }]))
  let totalMs = 0
  let c30 = 0
  let ok30 = 0

  for (const l of logs) {
    totalMs += l.ms
    const at = new Date(l.at)
    const ds = byKey.get(dayKey(at))
    if (ds) {
      ds.cards++
      if (l.correct) ds.correct++
      ds.minutes += l.ms / 60_000
    }
    if (l.at >= since30) {
      c30++
      if (l.correct) ok30++
      const h = hours[at.getHours()]
      h.cards++
      if (l.correct) h.correct++
      const sk = skills.get(l.skill)!
      sk.cards++
      if (l.correct) sk.correct++
      skillMs.get(l.skill)!.push(l.ms)
    }
  }
  for (const s of CARD_KINDS) skills.get(s)!.medianMs = median(skillMs.get(s)!)

  // 앞으로 7일 복습 예보 (오늘 칸에는 밀린 복습 포함)
  const cards = await db.cards.where('unlocked').equals(1).toArray()
  const forecast = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i)
    return { label: i === 0 ? '오늘' : `${d.getMonth() + 1}/${d.getDate()}`, start: startOfToday(d), cards: 0 }
  })
  for (const c of cards) {
    const slot = c.due < forecast[1].start ? 0 : forecast.findIndex((f, i) => c.due >= f.start && (i === 6 || c.due < forecast[i + 1].start))
    if (slot >= 0) forecast[slot].cards++
  }

  // 표본이 너무 적은 시간대는 "가장 잘 되는 시간" 후보에서 뺀다
  const bestHour = hours.filter((h) => h.cards >= 20).sort((a, b) => b.correct / b.cards - a.correct / a.cards)[0] ?? null

  return {
    days,
    hours,
    skills: [...skills.values()],
    forecast: forecast.map(({ label, cards }) => ({ label, cards })),
    totalCards: logs.length,
    totalMinutes: Math.round(totalMs / 60_000),
    accuracy30: c30 ? ok30 / c30 : 0,
    bestHour,
  }
}
