import { allLogs, allWords, db, getKV } from '@/db/db'
import { CARD_KINDS, LEVELS, type PlacementResult } from '@/data/types'
import { restingSense } from '@/srs/depth'
import { getSettings } from '@/srs/session'
import { computeGoal, knowState, type KnowKey } from '@/srs/progress'
import { computeRank } from '@/srs/rank'
import { addDays, dayKey, getDays, streakOf } from '@/srs/streak'
import { slotOfTime } from '@/lib/slots'
import { startOfToday } from '@/lib/utils'
import { easyCheck, firstEasyStats, recallCalibration } from '@/srs/grading'
import { forecastFits, lastGoalForecast, shownPct } from '@/srs/forecast'
import { composeReport } from '@/features/compose/stats'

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
    allWords(),
    db.cards.toArray(),
    allLogs(),
  ])
  const meaning = new Map(cards.filter((c) => c.skill === 'meaning').map((c) => [c.wordId, c]))
  const L: string[] = []
  const today = new Date()

  L.push(`# 발목 잡히지마! 학습 데이터 (${today.toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })})`)
  L.push('> 이 글을 Claude에게 붙여 넣고 「이걸로 공부 방식 조정해 줘」라고 보내 주세요.')
  L.push('')

  // ---- 목표·설정 ----
  L.push('## 목표, 설정')
  L.push(`- 시험 ${s.examDate}, 목표 DET ${s.targetScore} / 단기 목표 ${s.goalDate}까지 ${s.goalLevels.join(', ')} ${Math.round(s.goalRatio * 100)}%`)
  L.push(`- 복습 단어 비율 ${({ normal: '일반(새 단어 최소 25%)', custom: `직접(복습 ${Math.round((s.reviewRatio ?? 0.6) * 100)}%)`, reviewOnly: '복습만', reviewFirst: '복습 위주(새 단어 = 목표 − 오늘 복습)' } as const)[s.reviewMode ?? 'normal']}, 새 단어 난이도 ${({ easy: '쉬운 쪽부터', normal: '섞어서', hard: '어려운 쪽부터' } as const)[s.newDifficulty ?? 'normal']}`)
  L.push(`- 하루 새 단어 ${s.dailyNewMode === 'auto' ? '자동' : `직접 ${s.dailyNew}개`}, 한 바퀴 ${s.roundSize}개, 빈칸 힌트 ${({ det: 'DET 형식', length: '글자 수', none: '숨김' } as const)[s.clozeHint] ?? s.clozeHint}, 넘기기 ${({ swipe: '스와이프', buttons: '버튼', both: '버튼 + 스와이프', slider: '슬라이더' } as const)[s.inputStyle] ?? s.inputStyle}, 알림 ${s.reminderOn ? '켬' : '끔'}, 소리 ${s.muted ? '끔' : '켬'}`)
  L.push('')

  // ---- 지금 수준 ----
  L.push('## 지금 수준')
  if (s.myGrade) L.push(`- 내 수준(직접 정함): ${s.myGrade} — 어휘량 재기 대신 이걸 바탕으로 셈, 새 단어 시작 수준도 이걸 따름`)
  if (rank.measured)
    L.push(`- 내 어휘 위치: ${rank.tier.name}(${rank.cefr}), 추정 ${rank.words}단어, DET 응시자 상위 ${rank.topExact ?? '–'}%, 다음 등급까지 ${rank.toNext}단어`)
  const last = placements.at(-1)
  if (last) {
    const lv = LEVELS.filter((l) => last.levels[l] !== undefined).map((l) => `${l} ${Math.round((last.levels[l] ?? 0) * 100)}%`).join(', ')
    L.push(`- 마지막 어휘량 재기 ${fmtDay(last.at)}: ${lv}, 가짜 단어 오경보 ${Math.round(last.falseAlarm * 100)}%${last.meaningCheck ? `, 뜻 확인 ${last.meaningCheck.correct}/${last.meaningCheck.asked}` : ''} (지금까지 ${placements.length}번)`)
  } else L.push('- 어휘량 재기 아직 안 함')
  L.push(`- 목표 진도: 아는 단어 ${goal.known}/${goal.target} (확인한 ${goal.known - goal.pending} + 확인 전 ${goal.pending}, 확인 통과율 ${Math.round(goal.pendingPass * 100)}%, 원래 앎 ${goal.screenedKnown}, 익힘 ${goal.learnedKnown}, 배우는 중 ${goal.learning}, 안 배움 ${goal.untouched}), 남은 날 ${goal.daysLeft}, 필요 페이스 하루 ${goal.neededPerDay}개`)
  L.push(`- 수준별: ${goal.byLevel.map((b) => `${b.level} ${b.known}/${b.total}`).join(', ')}`)
  // 목표 예보 (12/9, 통계 → 어휘력에서 셈한 값)
  const fc = await lastGoalForecast()
  if (fc && forecastFits(fc, s))
    L.push(
      `- 목표 예상(${fmtDay(fc.at)} 계산): ${fc.minBasis === 'avg14' ? `최근 2주 하루 평균 ${fc.availMin}분으로` : `하루 ${fc.availMin}분 안에서`} ${s.goalDate}에 ${Math.round(shownPct(fc).now * 100)}%, 하루 ${fc.dailyNew}개를 다 하면 ${Math.round(shownPct(fc).full * 100)}%(하루 평균 ${Math.round(fc.full.avgMinutes)}분, 많은 날 ${Math.round(fc.full.peakMinutes)}분)${fc.screenFirst && fc.unscreened ? `, 안 거른 목표 단어 ${fc.unscreened}개(아마 아는 ${fc.likelyKnown}개)를 먼저 거르면 ${Math.round(fc.screenFirst.pct * 100)}%(거르기 약 ${fc.screenMin}분)` : ''}${fc.scale?.length ? `, 하루 시간별 예상 ${fc.scale.map((p) => `${p.min}분 ${Math.round(p.pct * 100)}%`).join(', ')}` : ''}`,
    )
  const ks: Partial<Record<KnowKey, number>> = {}
  for (const w of words) {
    const k = knowState(w, meaning.get(w.id))
    ks[k] = (ks[k] ?? 0) + 1
  }
  L.push(`- 고른 기록: 원래 앎(확인 전) ${ks['original-pending'] ?? 0}, 원래 앎(확인됨) ${ks.original ?? 0}, 「알아요」 했다가 확인에서 틀림 ${ks.relearning ?? 0}`)
  L.push('')

  // ---- 학습 패턴 (최근 30일) ----
  const since = startOfToday(addDays(today, -29))
  const recent = logs.filter((l) => l.at >= since && l.fmt !== 'confuse') // 헷갈리는 철자는 틀린 것만 적힌다 (stats.ts 와 같다)
  const studyDays = new Set(recent.map((l) => dayKey(new Date(l.at))))
  const totalMin = recent.reduce((a, l) => a + l.ms, 0) / 60_000
  L.push('## 학습 패턴 (최근 30일)')
  L.push(`- 공부한 날 ${studyDays.size}일, 연속 ${streakOf(days)}일 (최고 ${Math.max(best, streakOf(days))}일), 답한 카드 ${recent.length}장, 정답률 ${pct(recent.filter((l) => l.correct).length, recent.length)}, 답한 시간 합계 ${Math.round(totalMin)}분`)
  const newWords30 = Object.entries(days).filter(([k]) => k >= dayKey(new Date(since))).reduce((a, [, d]) => a + (d.newWords ?? 0), 0)
  L.push(`- 새로 배운 단어 ${newWords30}개 (공부한 날 평균 ${studyDays.size ? Math.round(newWords30 / studyDays.size) : 0}개)`)
  // 시간대: 출근길·점심·퇴근길·그 밖 (판 = 30분 넘게 끊긴 묶음)
  const sorted = [...recent].sort((a, b) => a.at - b.at)
  const sessions: number[] = []
  for (const l of sorted) if (!sessions.length || l.at - sorted[sorted.indexOf(l) - 1].at > 30 * 60_000) sessions.push(l.at)
  const slotCount: Record<string, number> = { morning: 0, lunch: 0, evening: 0, other: 0 }
  for (const t of sessions) slotCount[slotOfTime(t) ?? 'other']++
  L.push(`- 공부한 판 ${sessions.length}번: 출근길 ${slotCount.morning}, 점심 ${slotCount.lunch}, 퇴근길 ${slotCount.evening}, 그 밖 ${slotCount.other}`)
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
  if (hours.length) L.push(`- 시간대별 (5장 넘는 시간만): ${hours.join(', ')}`)
  const kinds = CARD_KINDS.map((k) => {
    const xs = recent.filter((l) => l.skill === k)
    if (!xs.length) return null
    const timed = xs.map((l) => l.ms).filter((x) => x > 0).sort((a, b) => a - b)
    const ms = timed[Math.floor(timed.length / 2)] ?? 0
    return `${SKILL_KO[k]} ${xs.length}장 ${pct(xs.filter((l) => l.correct).length, xs.length)} 중간 ${(ms / 1000).toFixed(1)}초`
  }).filter(Boolean)
  if (kinds.length) L.push(`- 카드 종류별: ${kinds.join(', ')}`)
  const grades = [1, 2, 3, 4].map((r) => `${RATING_KO[r]} ${pct(recent.filter((l) => l.rating === r).length, recent.length)}`)
  if (recent.length) L.push(`- 채점 분포: ${grades.join(', ')}`)
  // 「바로 앎」이 섣부른가 (12/9 C5): 뜻 카드 Easy·Good 뒤 다음 복습 정답률, 목표 90% (기록 90일)
  const ec = easyCheck(logs.filter((l) => l.at >= now - 90 * 86_400_000))
  const strictOn = ec.strict || !!(await getKV<boolean | number>('easyStrict', false))
  if (ec.easy.n || ec.good.n)
    L.push(`- 뜻 카드 다음 복습 정답률: 「쉬움(바로 앎)」 뒤 ${ec.easy.n ? pct(ec.easy.acc * ec.easy.n, ec.easy.n) : '–'} (${ec.easy.n}번), 「알았음」 뒤 ${ec.good.n ? pct(ec.good.acc * ec.good.n, ec.good.n) : '–'} (${ec.good.n}번) — 목표 90%${strictOn ? ' → 「바로 앎」 판정을 조이는 중(1.5초 안만 Easy)' : ''}`)
  // 첫 답 「바로 앎」 (12/10 P1): 12/10 부터 첫 두 답은 「알았음」까지만. 그 전에 「바로 앎」으로 멀리 간 카드를 당길지 정하려고
  const fe = firstEasyStats(logs, cards, new Set(words.filter((w) => w.decision?.kind === 'known').map((w) => w.id)), now)
  if (fe.first) L.push(`- 뜻 카드 첫 답 「바로 앎」: ${pct(fe.easy, fe.first)} (첫 답 ${fe.first}번), 그래서 한 달 넘게 뒤로 가 있는 카드 ${fe.far}장`)
  // 카드 종류별 목표 기억률 대 실제 (12/9 D6: 답하기 직전 예측 기억률 r 이 있는 답만).
  // 12/10 M2: 같은 카드의 앞 답에서 12시간 넘게 지난 답만 (같은 판 다시 보기 빼기) + 예측 구간별
  const cal = recallCalibration(recent, logs)
  const withR = cal.answers
  const vsTarget = CARD_KINDS.map((k) => {
    const xs = withR.filter((l) => l.skill === k)
    if (xs.length < 10) return null
    const pred = xs.reduce((a, l) => a + l.r!, 0) / xs.length
    return `${SKILL_KO[k]} 예측 ${Math.round(pred * 100)}%, 실제 ${pct(xs.filter((l) => l.correct).length, xs.length)} (${xs.length}번)`
  }).filter(Boolean)
  if (vsTarget.length) L.push(`- 예측 기억률 대 실제(다른 날 복습만): ${vsTarget.join(', ')}`)
  const bands = cal.bands.filter((b) => b.n >= 10).map((b) => `예측 ${b.label}: 예측 ${Math.round(b.pred * 100)}%, 실제 ${Math.round(b.actual * 100)}% (${b.n}번)`)
  if (bands.length) L.push(`- 예측 구간별: ${bands.join(', ')}`)
  L.push('')

  // ---- 공부 주기 (FSRS) ----
  L.push('## 공부 주기 (FSRS, 목표 기억률 뜻 90%, 빈칸 문장, 듣기 80%)')
  // 학습에서 뺀 단어의 카드는 나오지 않으니 세지 않는다 (12/28)
  const out = new Set(words.filter((w) => w.status === 'suspended').map((w) => w.id))
  const open = cards.filter((c) => c.unlocked === 1 && !out.has(c.wordId))
  const stateN = [0, 0, 0, 0]
  for (const c of open) stateN[c.fsrs.state] = (stateN[c.fsrs.state] ?? 0) + 1
  L.push(`- 열린 카드 ${open.length}장: 새 ${stateN[0]}, 배우는 중 ${stateN[1]}, 복습 ${stateN[2]}, 다시 배우는 중 ${stateN[3]}`)
  const st = open.map((c) => c.fsrs.stability)
  const band = (a: number, b: number) => st.filter((x) => x >= a && x < b).length
  L.push(`- 기억 안정도: 1일 미만 ${band(0, 1)}, 1–7일 ${band(1, 7)}, 7–30일 ${band(7, 30)}, 30일 넘게 ${band(30, 1e9)}`)
  // 나머지 뜻을 배우기 전에 쉬는 「다른 뜻」 카드는 예정에 세지 않는다 (1/1, srs/depth.ts)
  const resting = await restingSense(s)
  const wordOf = new Map(words.map((w) => [w.id, w]))
  const due = open.filter((c) => !resting(c, wordOf.get(c.wordId)))
  const forecast = Array.from({ length: 7 }, (_, i) => {
    const end = startOfToday(addDays(today, i + 1))
    const start = i === 0 ? 0 : startOfToday(addDays(today, i))
    return due.filter((c) => c.due >= start && c.due < end).length
  })
  L.push(`- 앞으로 7일 복습 예정(오늘은 밀린 것 포함): ${forecast.join(', ')}`)
  // 실제 기억률: 복습 상태 카드의 첫 시도 정답률
  const reviewFirst = recent.filter((l) => l.rating > 0 && l.skill !== 'sense')
  L.push(`- 실제로 떠올린 비율(최근 30일 모든 답): ${pct(reviewFirst.filter((l) => l.correct).length, reviewFirst.length)}`)
  const leeches = words
    .map((w) => ({ w, lapses: Math.max(0, ...cards.filter((c) => c.wordId === w.id).map((c) => c.fsrs.lapses)) }))
    .filter((x) => x.lapses >= 3)
    .sort((a, b) => b.lapses - a.lapses)
  L.push(`- 자꾸 잊는 단어(3번 넘게 잊음) ${leeches.length}개${leeches.length ? ': ' + leeches.slice(0, 15).map((x) => `${x.w.lemma}(${x.lapses})`).join(', ') : ''}`)
  // 말해보카식 지표: 복습 정답률(힌트·재도전 뺌), 숙련도 단계, 자주 틀린 철자
  const counted = recent.filter((l) => !l.hint && !l.overdue)
  L.push(`- 복습 정답률(힌트, 재도전 뺌): ${pct(counted.filter((l) => l.correct).length, counted.length)} (힌트 ${recent.filter((l) => l.hint).length}장, 재도전 ${recent.filter((l) => l.overdue).length}장)`)
  const dayStart = startOfToday()
  const stage = { s1: 0, s2: 0, s3: 0, retry: 0 }
  for (const c of meaning.values()) {
    const st = words.find((w) => w.id === c.wordId)?.status
    if (c.unlocked !== 1 || (st !== 'learning' && st !== 'known') || !c.fsrs.lastReviewAt) continue
    if (c.due < dayStart) stage.retry++
    else {
      const gap = (c.due - new Date(c.fsrs.lastReviewAt).getTime()) / 86_400_000
      if (gap <= 30) stage.s1++
      else if (gap <= 120) stage.s2++
      else stage.s3++
    }
  }
  L.push(`- 숙련도: 아직 서툰(30일 이하) ${stage.s1}, 숙달(31~120일) ${stage.s2}, 매우 숙달(121일~) ${stage.s3}, 재도전(복습일 지남) ${stage.retry}`)
  const typos = recent.filter((l) => l.typed)
  if (typos.length) {
    const byWord = new Map<string, string[]>()
    for (const l of typos) byWord.set(l.wordId, [...(byWord.get(l.wordId) ?? []), l.typed!])
    L.push(`- 틀린 철자 ${typos.length}번: ${[...byWord.entries()].slice(0, 12).map(([id, ts]) => `${id.split('#')[0]}←${[...new Set(ts)].slice(0, 2).join('/')}`).join(', ')}`)
  }
  const senseCards = cards.filter((c) => c.skill === 'sense').length
  L.push(`- 「모름」으로 만든 다른 뜻 카드 ${senseCards}장`)
  L.push('')

  // ---- 문장 만들기 (12/11) ----
  L.push(...(await composeReport(now)))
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
  L.push(`(앱 버전 ${import.meta.env.VITE_DUO_BUILD ?? '웹'}, 단어 ${words.length}개, 기록 ${logs.length}건, 만든 시각 ${new Date(now).toISOString()})`)
  return L.join('\n')
}
