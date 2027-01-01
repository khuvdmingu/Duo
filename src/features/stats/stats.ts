import { allLogs, allWords, db, getKV } from '@/db/db'
import { CARD_KINDS, DEFAULT_SETTINGS, type Settings, type Skill } from '@/data/types'
import { startOfToday } from '@/lib/utils'
import { muteWithoutHeadset } from '@/lib/headsetRule'
import { headsetOn } from '@/native/audioPack'
import { restingSense } from '@/srs/depth'
import { heldFn, selectDue } from '@/srs/session'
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
  /** 최근 8주 요일별 하루 평균 카드 (일~토) */
  weekdays: { label: string; avg: number; studied: number; total: number }[]
  /** 최근 30일 하루 최고 기록 */
  monthBest: { label: string; cards: number } | null
}

const median = (xs: number[]) => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

export async function loadStats(span = 14): Promise<Stats> {
  const logs = await allLogs()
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
    // 헷갈리는 철자 연습은 틀린 것만 적는다: 섞으면 장수가 달라지고 정답률이 내려간다 (12/28)
    if (l.fmt === 'confuse') continue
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
      if (l.ms > 0) skillMs.get(l.skill)!.push(l.ms) // 확인 문제는 시간을 재지 않는다
    }
  }
  for (const s of CARD_KINDS) skills.get(s)!.medianMs = median(skillMs.get(s)!)

  // 앞으로 7일 복습 예보 (오늘 칸에는 밀린 복습 포함)
  // 학습에서 뺀 단어는 나오지 않으니 세지 않는다 (12/28: 홈의 복습 수보다 많았고, 밀린 채 「오늘」에 계속 남았다)
  // 나머지 뜻을 배우기 전에 쉬는 「다른 뜻」 카드도 세지 않는다 (1/1: 나오지 않는 카드가 내일부터 날마다 한 장씩 잡혔다)
  const set = await getKV<Partial<Settings>>('settings', {})
  const words = new Map((await allWords()).map((w) => [w.id, w]))
  const resting = await restingSense({ ...DEFAULT_SETTINGS, ...set })
  const cards = (await db.cards.where('unlocked').equals(1).toArray()).filter((c) => {
    const w = words.get(c.wordId)
    return w?.status !== 'suspended' && !resting(c, w)
  })
  const forecast = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i)
    return { label: i === 0 ? '오늘' : `${d.getMonth() + 1}/${d.getDate()}`, start: startOfToday(d), cards: 0 }
  })
  // 7일 칸 밖(8일째부터)은 세지 않는다 (12/20 D18: 마지막 칸에 몇 달 뒤 카드까지 몰려 나머지 막대가 납작해지던 것)
  const end = startOfToday(addDays(today, 7))
  // 오늘은 홈의 복습 수에 이따 돌아올 카드를 더하고, 소리 끔이나 「카드만」으로 미루는 카드는 어느 날에도 세지 않는다 (12/28)
  const now = Date.now()
  const held = heldFn(set)
  const heldNow = heldFn(set, !!set.muted || ((await headsetOn()) === false && muteWithoutHeadset(set, now)))
  const picked = new Set((await selectDue(now, heldNow)).cards.map((c) => c.id))
  forecast[0].cards = picked.size
  // 한 단어는 하루 한 장이라 오늘 못 나온 밀린 카드는 다음 날부터 하루 한 장씩 센다
  const later = new Map<string, number>()
  for (const c of cards) {
    if (c.due >= end || held(c) || picked.has(c.id)) continue
    if (c.due <= now) {
      const k = (later.get(c.wordId) ?? 0) + 1
      later.set(c.wordId, k)
      if (k < 7) forecast[k].cards++
      continue
    }
    const slot = c.due < forecast[1].start ? 0 : forecast.findIndex((f, i) => c.due >= f.start && (i === 6 || c.due < forecast[i + 1].start))
    if (slot >= 0) forecast[slot].cards++
  }

  // 표본이 너무 적은 시간대는 "가장 잘 되는 시간" 후보에서 뺀다
  const bestHour = hours.filter((h) => h.cards >= 20).sort((a, b) => b.correct / b.cards - a.correct / a.cards)[0] ?? null

  // 요일별 평균 (최근 8주, 안 한 날도 0으로 쳐서 평균) · 한 달 최고 기록 (말해보카 통계 탭)
  const WD = ['일', '월', '화', '수', '목', '금', '토']
  const weekdays = WD.map((label) => ({ label, avg: 0, studied: 0, total: 0 }))
  for (let i = 0; i < 56; i++) {
    const d = addDays(today, -i)
    const w = weekdays[d.getDay()]
    const c = dayRecs[dayKey(d)]?.cards ?? 0
    w.total++
    w.avg += c
    if (c) w.studied++
  }
  for (const w of weekdays) w.avg = Math.round((w.avg / w.total) * 10) / 10
  let monthBest: { label: string; cards: number } | null = null
  for (let i = 0; i < 30; i++) {
    const d = addDays(today, -i)
    const c = dayRecs[dayKey(d)]?.cards ?? 0
    if (c && (!monthBest || c > monthBest.cards)) monthBest = { label: `${d.getMonth() + 1}/${d.getDate()}`, cards: c }
  }

  return {
    weekdays,
    monthBest,
    days,
    hours,
    skills: [...skills.values()],
    forecast: forecast.map(({ label, cards }) => ({ label, cards })),
    totalCards: logs.filter((l) => l.fmt !== 'confuse').length,
    totalMinutes: Math.round(totalMs / 60_000),
    accuracy30: c30 ? ok30 / c30 : 0,
    bestHour,
  }
}
