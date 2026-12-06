import { db, getKV } from '@/db/db'
import { CARD_KINDS, LEVELS, type PlacementResult } from '@/data/types'
import { getSettings } from '@/srs/session'
import { computeGoal, knowState, type KnowKey } from '@/srs/progress'
import { computeRank } from '@/srs/rank'
import { addDays, dayKey, getDays, streakOf } from '@/srs/streak'
import { slotOfTime } from '@/lib/slots'
import { startOfToday } from '@/lib/utils'

/*
 * 「Claude 에게 보낼 학습 데이터」: 지금 수준·공부 주기·학습 패턴을 글 한 덩어리로 모은다.
 * 사용자가 복사해서 Claude 에게 붙여 넣으면, 그 내용으로 앱의 공부 방식(하루 분량, 한 바퀴 크기,
 * 시간대, 카드 종류 비중 등)을 조정한다. 개인 정보 없이 학습 기록 숫자만 담는다.
 */
const SKILL_KO: Record<string, string> = { meaning: '뜻', spelling: '빈칸 문장', listening: '듣기', sense: '다른 뜻' }
const RATING_KO = ['', '몰랐음', '겨우', '알았음', '쉬움']
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–')
const fmtDay = (ms: number) => {
  const d = new Date(ms)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

export async function buildStudyReport(): Promise<string> {
  const now = Date.now()
  const s = await getSettings()
  const [goal, rank, days, best, placements, words, cards, logs] = await Promise.all([
    computeGoal(s),
    computeRank(),
    getDays(),
    getKV<number>('bestStreak', 0),
    getKV<PlacementResult[]>('placements', []),
    db.words.toArray(),
    db.cards.toArray(),
    db.logs.toArray(),
  ])
  const meaning = new Map(cards.filter((c) => c.skill === 'meaning').map((c) => [c.wordId, c]))
  const L: string[] = []
  const today = new Date()

  L.push(`# 발목잡히지마 학습 데이터 (${today.toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })})`)
  L.push('> 이 글을 Claude 에게 붙여 넣고 「이걸로 공부 방식 조정해 줘」라고 보내 주세요.')
  L.push('')

  // ---- 목표·설정 ----
  L.push('## 목표·설정')
  L.push(`- 시험 ${s.examDate}, 목표 DET ${s.targetScore} / 단기 목표 ${s.goalDate}까지 ${s.goalLevels.join('·')} ${Math.round(s.goalRatio * 100)}%`)
  L.push(`- 하루 새 단어 ${s.dailyNewMode === 'auto' ? '자동' : `직접 ${s.dailyNew}개`} · 한 바퀴 ${s.roundSize}개 · 빈칸 힌트 ${({ det: 'DET 형식', length: '글자 수', none: '숨김' } as const)[s.clozeHint] ?? s.clozeHint} · 넘기기 ${({ swipe: '스와이프', buttons: '버튼', slider: '슬라이더' } as const)[s.inputStyle] ?? s.inputStyle} · 알림 ${s.reminderOn ? '켬' : '끔'} · 소리 ${s.muted ? '끔' : '켬'}`)
  L.push('')

  // ---- 지금 수준 ----
  L.push('## 지금 수준')
  if (rank.measured)
    L.push(`- 내 어휘 위치: ${rank.tier.name}(${rank.cefr}) · 추정 ${rank.words}단어 · DET 응시자 상위 ${rank.topExact ?? '–'}% · 다음 등급까지 ${rank.toNext}단어`)
  const last = placements.at(-1)
  if (last) {
    const lv = LEVELS.filter((l) => last.levels[l] !== undefined).map((l) => `${l} ${Math.round((last.levels[l] ?? 0) * 100)}%`).join(' · ')
    L.push(`- 마지막 어휘량 재기 ${fmtDay(last.at)}: ${lv} · 가짜 단어 오경보 ${Math.round(last.falseAlarm * 100)}%${last.meaningCheck ? ` · 뜻 확인 ${last.meaningCheck.correct}/${last.meaningCheck.asked}` : ''} (지금까지 ${placements.length}번)`)
  } else L.push('- 어휘량 재기 아직 안 함')
  L.push(`- 목표 진도: 아는 단어 ${goal.known}/${goal.target} (원래 앎 ${goal.screenedKnown} · 익힘 ${goal.learnedKnown} · 배우는 중 ${goal.learning} · 안 배움 ${goal.untouched}) · 남은 날 ${goal.daysLeft} · 필요 페이스 하루 ${goal.neededPerDay}개`)
  L.push(`- 수준별: ${goal.byLevel.map((b) => `${b.level} ${b.known}/${b.total}`).join(' · ')}`)
  const ks: Partial<Record<KnowKey, number>> = {}
  for (const w of words) {
    const k = knowState(w, meaning.get(w.id))
    ks[k] = (ks[k] ?? 0) + 1
  }
  L.push(`- 고른 기록: 원래 앎(확인 전) ${ks['original-pending'] ?? 0} · 원래 앎(확인됨) ${ks.original ?? 0} · 「알아요」 했다가 확인에서 틀림 ${ks.relearning ?? 0}`)
  L.push('')

  // ---- 학습 패턴 (최근 30일) ----
  const since = startOfToday(addDays(today, -29))
  const recent = logs.filter((l) => l.at >= since)
  const studyDays = new Set(recent.map((l) => dayKey(new Date(l.at))))
  const totalMin = recent.reduce((a, l) => a + l.ms, 0) / 60_000
  L.push('## 학습 패턴 (최근 30일)')
  L.push(`- 공부한 날 ${studyDays.size}일 · 연속 ${streakOf(days)}일 (최고 ${Math.max(best, streakOf(days))}일) · 답한 카드 ${recent.length}장 · 정답률 ${pct(recent.filter((l) => l.correct).length, recent.length)} · 답한 시간 합계 ${Math.round(totalMin)}분`)
  const newWords30 = Object.entries(days).filter(([k]) => k >= dayKey(new Date(since))).reduce((a, [, d]) => a + (d.newWords ?? 0), 0)
  L.push(`- 새로 배운 단어 ${newWords30}개 (공부한 날 평균 ${studyDays.size ? Math.round(newWords30 / studyDays.size) : 0}개)`)
  // 시간대: 출근길·점심·퇴근길·그 밖 (판 = 30분 넘게 끊긴 묶음)
  const sorted = [...recent].sort((a, b) => a.at - b.at)
  const sessions: number[] = []
  for (const l of sorted) if (!sessions.length || l.at - sorted[sorted.indexOf(l) - 1].at > 30 * 60_000) sessions.push(l.at)
  const slotCount: Record<string, number> = { morning: 0, lunch: 0, evening: 0, other: 0 }
  for (const t of sessions) slotCount[slotOfTime(t) ?? 'other']++
  L.push(`- 공부한 판 ${sessions.length}번: 출근길 ${slotCount.morning} · 점심 ${slotCount.lunch} · 퇴근길 ${slotCount.evening} · 그 밖 ${slotCount.other}`)
  const byHour = Array.from({ length: 24 }, () => ({ n: 0, ok: 0 }))
  for (const l of recent) {
    const h = new Date(l.at).getHours()
    byHour[h].n++
    if (l.correct) byHour[h].ok++
  }
  const hours = byHour
    .map((h, i) => ({ ...h, i }))
    .filter((h) => h.n >= 5)
    .map((h) => `${h.i}시 ${h.n}장 ${pct(h.ok, h.n)}`)
  if (hours.length) L.push(`- 시간대별 (5장 넘는 시간만): ${hours.join(' · ')}`)
  const kinds = CARD_KINDS.map((k) => {
    const xs = recent.filter((l) => l.skill === k)
    if (!xs.length) return null
    const ms = [...xs.map((l) => l.ms)].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
    return `${SKILL_KO[k]} ${xs.length}장 ${pct(xs.filter((l) => l.correct).length, xs.length)} 중간 ${(ms / 1000).toFixed(1)}초`
  }).filter(Boolean)
  if (kinds.length) L.push(`- 카드 종류별: ${kinds.join(' · ')}`)
  const grades = [1, 2, 3, 4].map((r) => `${RATING_KO[r]} ${pct(recent.filter((l) => l.rating === r).length, recent.length)}`)
  if (recent.length) L.push(`- 채점 분포: ${grades.join(' · ')}`)
  L.push('')

  // ---- 공부 주기 (FSRS) ----
  L.push('## 공부 주기 (FSRS, 목표 기억률 90%)')
  const open = cards.filter((c) => c.unlocked === 1)
  const stateN = [0, 0, 0, 0]
  for (const c of open) stateN[c.fsrs.state] = (stateN[c.fsrs.state] ?? 0) + 1
  L.push(`- 열린 카드 ${open.length}장: 새 ${stateN[0]} · 배우는 중 ${stateN[1]} · 복습 ${stateN[2]} · 다시 배우는 중 ${stateN[3]}`)
  const st = open.map((c) => c.fsrs.stability)
  const band = (a: number, b: number) => st.filter((x) => x >= a && x < b).length
  L.push(`- 기억 안정도: 1일 미만 ${band(0, 1)} · 1–7일 ${band(1, 7)} · 7–30일 ${band(7, 30)} · 30일 넘게 ${band(30, 1e9)}`)
  const forecast = Array.from({ length: 7 }, (_, i) => {
    const end = startOfToday(addDays(today, i + 1))
    const start = i === 0 ? 0 : startOfToday(addDays(today, i))
    return open.filter((c) => c.due >= start && c.due < end).length
  })
  L.push(`- 앞으로 7일 복습 예보(오늘은 밀린 것 포함): ${forecast.join(' · ')}`)
  // 실제 기억률: 복습 상태 카드의 첫 시도 정답률
  const reviewFirst = recent.filter((l) => l.rating > 0 && l.skill !== 'sense')
  L.push(`- 실제로 떠올린 비율(최근 30일 모든 답): ${pct(reviewFirst.filter((l) => l.correct).length, reviewFirst.length)}`)
  const leeches = words
    .map((w) => ({ w, lapses: Math.max(0, ...cards.filter((c) => c.wordId === w.id).map((c) => c.fsrs.lapses)) }))
    .filter((x) => x.lapses >= 3)
    .sort((a, b) => b.lapses - a.lapses)
  L.push(`- 자꾸 잊는 단어(3번 넘게 잊음) ${leeches.length}개${leeches.length ? ': ' + leeches.slice(0, 15).map((x) => `${x.w.lemma}(${x.lapses})`).join(', ') : ''}`)
  const senseCards = cards.filter((c) => c.skill === 'sense').length
  L.push(`- 「모름」으로 만든 다른 뜻 카드 ${senseCards}장`)
  L.push('')

  // ---- 최근 14일 ----
  L.push('## 최근 14일 (날짜 | 카드 | 정답률 | 새 단어)')
  for (let i = 13; i >= 0; i--) {
    const d = addDays(today, -i)
    const k = dayKey(d)
    const rec = days[k]
    if (!rec?.cards && !rec?.newWords) continue
    L.push(`- ${d.getMonth() + 1}/${d.getDate()} | ${rec.cards ?? 0} | ${pct(rec.correct ?? 0, rec.cards ?? 0)} | ${rec.newWords ?? 0}${rec.done ? ' ✓' : ''}`)
  }
  L.push('')
  L.push(`(앱 버전 ${import.meta.env.VITE_DUO_BUILD ?? '웹'} · 단어 ${words.length}개 · 기록 ${logs.length}건 · 만든 시각 ${new Date(now).toISOString()})`)
  return L.join('\n')
}
