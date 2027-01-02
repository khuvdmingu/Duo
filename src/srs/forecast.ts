import { allWords, db, getKV, setKV } from '@/db/db'
import { DEFAULT_SETTINGS, type CardRow, type LogRow, type Settings } from '@/data/types'
import { Rating, notAfter, recallAt, reviveCard, schedulerFor, type Grade, type SchedCard, type Scheduler } from './scheduler'
import { dailyNewTarget, inGoal } from './progress'
import { keepsSkillsLocked, goalLevels, graduateCard, pulledDue } from './graduate'
import { capFirstGrade } from './grading'
import { MAX_REVIEWS, pendingChecks, UNLOCK_STABILITY } from './session'
import { checkDaysOf } from './graduate'
import { unscreenedGoal } from '@/features/check/yesno'
import { studyPace, type Pace } from './pace'
import { heldBy, quizModeOf } from './quizMode'
import { restingSense } from './depth'
import { monotone, scaleAt, scaleGrid, type ScalePoint } from './forecastScale'

/*
 * 1월 목표 예상 (12/9): scripts/sim-load.mjs 의 모의 실험을 앱으로 옮겼다. 지금 폰의 카드 상태·내 속도·하루 공부 시간에서 출발해
 * 목표 날짜까지 날마다 복습과 새 단어를 굴려 보고, 그날 「아는 단어」(progress.ts 의 isKnown 과 같은 기준) 비율을 낸다.
 * - 정답 확률은 FSRS 가 예측한 기억률로 뽑는다(씨앗 고정). 처음 보는 철자·듣기 카드 75%, 바퀴 끝 떠올리기 85%, 「알아요」 확인 90%.
 * - 규칙은 앱과 같게: 뜻 먼저·형제 미루기(하루 한 장)·하루 상한 300장·밀린 날 기억률 높은 것부터·철자·듣기는 뜻 안정도 4일에 열기·
 *   원래 아는 단어는 철자·듣기 안 열기(목표 수준 외래어 예외)·카드 종류별 목표 기억률.
 * - 새 단어는 아직 안 배운 목표 단어에서 하루 목표만큼 (실제 앱은 수준 차례대로 다른 수준을 먼저 낼 수도 있어 조금 낙관적이다).
 * - 두 번 돌린다: ① 하루 공부 시간 안에서만 — 「이대로면」 ② 시간 제한 없이 하루 목표를 다 — 「하루 몫을 다 하면」과 그때 드는 분.
 * 12/10 M1 (인계 문서 learning-algo-2.md): 앱 규칙과 더 맞췄다.
 * - 맞힌 답의 등급을 내 기록의 채점 분포(겨우·바로 앎 비율, 최근 30일)에서 뽑고, 첫 답 상한(capFirstGrade)을 건다. 예전엔 모두 「알았음」.
 * - 「알아요」 단어의 확인을 맞히면 졸업(graduateCard, 33일 뒤)시키고, 틀리면 그 단어는 「원래 앎」에서 빠져 배우는 단어로 센다.
 * - 「이대로면」의 하루 시간은 최근 14일 달력 날 평균(쉰 날 0분, pace.recentAvgMin — 사용자 결정 ⑬). 예전엔 공부한 날의 위쪽 값·바닥 45분.
 * 12/23 「하루 시간을 바꾸면」 눈금: 「이대로면」과 같은 규칙으로 하루 분만 바꿔 몇 번 더 굴린다 (minuteScale, 읽는 법은 forecastScale.ts).
 */

const DAY = 86_400_000
const FIRST_RECALL = 0.85
const FIRST_SKILL = 0.75
const FIRST_CHECK = 0.9

/** 맞힌 답 중 「겨우」·「바로 앎」 비율 (나머지는 「알았음」) */
export interface GradeMix {
  hard: number
  easy: number
}

/**
 * 내 기록의 채점 분포 (최근 30일, 첫 답 빼고 맞힌 답만): 뜻·다른 뜻 / 빈칸·듣기 따로. 30번 밑이면 모두 「알았음」으로 본다.
 */
export function gradeMixOf(logs: Pick<LogRow, 'skill' | 'at' | 'rating' | 'correct' | 'r'>[], now = Date.now()): { meaning: GradeMix; skill: GradeMix } {
  const recent = logs.filter((l) => l.correct && typeof l.r === 'number' && l.at >= now - 30 * DAY)
  const mixOf = (xs: typeof recent): GradeMix =>
    xs.length < 30 ? { hard: 0, easy: 0 } : { hard: xs.filter((l) => l.rating === Rating.Hard).length / xs.length, easy: xs.filter((l) => l.rating === Rating.Easy).length / xs.length }
  return {
    meaning: mixOf(recent.filter((l) => l.skill === 'meaning' || l.skill === 'sense')),
    skill: mixOf(recent.filter((l) => l.skill === 'spelling' || l.skill === 'listening')),
  }
}

interface SimCard {
  wordId: string
  skill: CardRow['skill']
  c: SchedCard
  unlocked: boolean
}

export interface ForecastInput {
  /** 출발 시각 (보통 지금). 시뮬레이션은 내일부터 */
  now: number
  /** 목표 날짜 (YYYY-MM-DD) */
  goalDate: string
  /** 목표 단어 수 · 지금 「원래 앎」이라 그대로 아는 목표 단어 id */
  goalIds: Set<string>
  knownIds: Set<string>
  /** 철자·듣기를 열지 않는 단어 id (원래 앎, 목표 수준 외래어 빼고) */
  lockedIds: Set<string>
  /** 「알아요」로 뺐고 뜻 카드 확인을 기다리는 단어 id (맞히면 졸업, 틀리면 배우는 단어) */
  pendingCheck?: Set<string>
  /** 맞힌 답의 등급 분포 (없으면 모두 「알았음」) */
  grades?: { meaning: GradeMix; skill: GradeMix }
  /** 첫 며칠에 먼저 쓸 거르기 시간(초) — 3차 A1 「목표 단어 거르기를 먼저 끝내면」 */
  prepSec?: number
  /** 이미 소개한 단어의 카드 전부 (뜻·철자·듣기·다른 뜻) */
  cards: CardRow[]
  /** 아직 안 배운 목표 단어 수 */
  newPool: number
  dailyNew: number
  /** 시간 제한 (없으면 하루 몫을 다 한다고 봄) */
  pace: Pick<Pace, 'reviewSec' | 'newWordSec' | 'availMin'>
  limitTime: boolean
  /** 「카드만」이라 내지 않는 종류 (quizMode.ts heldBy) */
  held?: (skill: CardRow['skill']) => boolean
  /** 「복습 위주」: 그날 복습할 장수만큼 새 단어를 뺀다 (session.ts buildQueue 와 같게) */
  reviewFirst?: boolean
  seed?: number
}

export interface ForecastResult {
  /** 목표 단어 중 목표 날짜에 아는 수 · 목표 단어 수 */
  known: number
  total: number
  pct: number
  /** 목표 날짜까지 새로 배운 단어 */
  newWords: number
  /** 하루 평균 공부 분 (복습 + 새 단어) · 가장 많은 날 */
  avgMinutes: number
  peakMinutes: number
  /** 목표 날짜에 밀린 카드 */
  backlog: number
  days: number
}

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 모의 실험 한 번 (yieldEvery 날마다 화면에 숨 돌릴 틈을 준다) */
export async function simulate(input: ForecastInput, sched: { meaning: Scheduler; skill: Scheduler }, yieldEvery = 4): Promise<ForecastResult> {
  const R = rng(input.seed ?? 20261209)
  const start = new Date(input.now)
  start.setHours(12, 0, 0, 0)
  const t0 = start.getTime() + DAY // 내일 낮부터
  const goalEnd = new Date(`${input.goalDate}T23:59:59`).getTime()
  const days = Math.max(0, Math.floor((goalEnd - t0) / DAY) + 1)
  // 복습일은 줄의 due 를 쓴다 (앱이 고를 때 쓰는 값). 쉬운 확인 카드 미루기(restEasyChecks)·쉬다 돌아오기는 due 만 옮긴다
  // (12/24 QA R1: fsrs.dueAt 을 써서 미뤄 둔 쉬운 확인 카드 수백 장이 첫날 복습으로 잡혀 예상이 낮고 하루 시간이 길게 나왔다)
  // 마지막 복습이 지금보다 늦은 카드(폰 시계가 뒤로 감)는 방금 본 카드로: 그대로 두면 첫 채점에서 ts-fsrs 가 오류를 낸다 (12/25)
  const cards: SimCard[] = input.cards.map((c) => ({ wordId: c.wordId, skill: c.skill, c: { ...notAfter(reviveCard(c.fsrs), input.now), dueAt: new Date(c.due) }, unlocked: c.unlocked === 1 }))
  const byWord = new Map<string, SimCard[]>()
  for (const x of cards) (byWord.get(x.wordId) ?? byWord.set(x.wordId, []).get(x.wordId)!).push(x)
  const isSkill = (x: SimCard) => x.skill === 'spelling' || x.skill === 'listening'
  const schedOf = (x: SimCard) => (isSkill(x) ? sched.skill : sched.meaning)
  // 맞힌 답의 등급: 내 채점 분포에서 뽑고 첫 답 상한을 건다 (앱 applyReview 와 같게)
  const okGrade = (x: SimCard): Grade => {
    const m = input.grades?.[isSkill(x) ? 'skill' : 'meaning']
    let g: Grade = Rating.Good
    if (m && (m.hard || m.easy)) {
      const u = R()
      g = u < m.hard ? Rating.Hard : u < m.hard + m.easy ? Rating.Easy : Rating.Good
    }
    return capFirstGrade(x.skill, x.c.reps, g)
  }
  const locked = new Set(input.lockedIds)
  const pending = new Set(input.pendingCheck ?? [])
  /** 확인에서 틀려 「원래 앎」에서 빠진 단어 */
  const lost = new Set<string>()
  const recall = (c: SchedCard, at: number) => recallAt(sched.meaning, c, at)
  const unlock = (m: SimCard, at: number) => {
    if (locked.has(m.wordId) || m.c.reps < 1 || m.c.stability < UNLOCK_STABILITY) return
    for (const x of byWord.get(m.wordId) ?? []) if (!x.unlocked) {
      x.unlocked = true
      x.c = { ...x.c, dueAt: new Date(at + DAY) }
    }
  }
  let pool = input.newPool
  let prepLeft = input.prepSec ?? 0
  let introduced = 0
  let totalSec = 0
  let peak = 0
  let backlog = 0
  for (let d = 0; d < days; d++) {
    const at = t0 + d * DAY
    const dayEnd = at + 12 * 3_600_000
    // 시험 전 3주 당기기 (12/11 3차 결정 ②, 앱 selectDue 와 같은 규칙): 목표 날짜를 넘는 빈칸·듣기 카드는 3주 안의 날에
    const pulledOK = (x: SimCard) => {
      if (!isSkill(x)) return false
      const p = pulledDue({ id: `${x.wordId}|${x.skill}`, skill: x.skill, due: x.c.dueAt.getTime(), fsrs: { lastReviewAt: x.c.lastReviewAt } }, input.goalDate, at)
      return p !== null && p < dayEnd
    }
    const due = cards.filter((x) => x.unlocked && !input.held?.(x.skill) && (x.c.dueAt.getTime() < dayEnd || pulledOK(x)))
    const first = (x: SimCard) => (x.skill === 'meaning' || x.skill === 'sense' ? 0 : 1)
    const heavy = due.length > MAX_REVIEWS
    const r = heavy ? new Map(due.map((x) => [x, recall(x.c, at)])) : null
    due.sort((a, b) => first(a) - first(b) || (r ? r.get(b)! - r.get(a)! : a.c.dueAt.getTime() - b.c.dueAt.getTime()))
    const seen = new Set<string>()
    const queue: SimCard[] = []
    for (const x of due) if (!seen.has(x.wordId)) {
      seen.add(x.wordId)
      queue.push(x)
    }
    const today = queue.slice(0, MAX_REVIEWS)
    const avail = input.pace.availMin * 60
    let sec = 0
    // 거르기를 먼저 (3차 A1): 하루 시간을 다 쓸 때까지 그날은 거르기부터
    if (prepLeft > 0) {
      const take = Math.min(prepLeft, Math.max(avail, 60))
      prepLeft -= take
      sec += take
    }
    let done = 0
    for (const x of today) {
      // 시간 제한: 틀려서 한 번 더 본 시간까지 실제로 쓴 초로 센다 (12/10 M0). 다음 답이 하루 시간을 넘기면 거기서 멈춘다
      if (input.limitTime && sec + input.pace.reviewSec > avail) break
      done++
      const s = schedOf(x)
      const p = x.c.reps ? recall(x.c, at) : x.skill === 'meaning' ? FIRST_CHECK : FIRST_SKILL
      const when = new Date(at)
      sec += input.pace.reviewSec
      const right = R() < p
      if (right) x.c = s.review({ card: x.c, grade: okGrade(x), now: when }).card
      else {
        x.c = s.review({ card: x.c, grade: Rating.Again, now: when }).card
        x.c = s.review({ card: x.c, grade: Rating.Good, now: new Date(at + 600_000) }).card
        sec += input.pace.reviewSec
      }
      // 「알아요」 확인: 맞히면 졸업(33일 뒤), 틀리면 배우는 단어로 (앱 applyReview 와 같게)
      if (x.skill === 'meaning' && pending.has(x.wordId)) {
        pending.delete(x.wordId)
        if (right) x.c = graduateCard({ id: '', wordId: x.wordId, skill: 'meaning', unlocked: 1, due: x.c.dueAt.getTime(), fsrs: x.c }, when).fsrs
        else {
          lost.add(x.wordId)
          locked.delete(x.wordId)
        }
      }
      if (x.skill === 'meaning') unlock(x, at)
    }
    backlog = queue.length - done
    // 새 단어
    let n = Math.min(input.reviewFirst ? Math.max(0, input.dailyNew - queue.length) : input.dailyNew, pool)
    if (input.limitTime) n = Math.max(0, Math.min(n, Math.floor((avail - sec) / input.pace.newWordSec)))
    for (let i = 0; i < n; i++) {
      const id = `__new${introduced++}`
      const mk = (skill: CardRow['skill'], unlocked: boolean): SimCard => {
        // 카드 id 를 고정해야 ts-fsrs 의 간격 흔들기(씨앗 = 카드 id + 복습 횟수)도 같은 값이 나온다 (12/10 M0)
        const c = (skill === 'meaning' ? sched.meaning : sched.skill).newCard({ now: new Date(at), cardId: `${id}|${skill}` })
        const x = { wordId: id, skill, c, unlocked }
        cards.push(x)
        ;(byWord.get(id) ?? byWord.set(id, []).get(id)!).push(x)
        return x
      }
      const m = mk('meaning', true)
      mk('spelling', false)
      mk('listening', false)
      sec += input.pace.newWordSec
      const t = new Date(at + 600_000)
      if (R() < FIRST_RECALL) m.c = sched.meaning.review({ card: m.c, grade: okGrade(m), now: t }).card
      else {
        m.c = sched.meaning.review({ card: m.c, grade: Rating.Again, now: t }).card
        m.c = sched.meaning.review({ card: m.c, grade: Rating.Good, now: new Date(at + 1_200_000) }).card
      }
      unlock(m, at)
    }
    pool -= n
    totalSec += sec
    peak = Math.max(peak, sec / 60)
    if (yieldEvery && d % yieldEvery === yieldEvery - 1) await new Promise((res) => setTimeout(res, 0))
  }
  // 목표 날짜에 아는 목표 단어: 원래 앎(확인에서 안 틀림) + 뜻 카드 2번 넘게 복습 & 안정도 7일 (새로 배운 단어는 목표 단어로 본다)
  let known = 0
  for (const [id, xs] of byWord) {
    if (!(input.goalIds.has(id) || id.startsWith('__new')) || (input.knownIds.has(id) && !lost.has(id))) continue
    const m = xs.find((x) => x.skill === 'meaning')
    if (m && m.c.reps >= 2 && m.c.stability >= 7) known++
  }
  for (const id of input.knownIds) if (!lost.has(id)) known++
  const total = input.goalIds.size
  return { known, total, pct: total ? known / total : 0, newWords: introduced, avgMinutes: days ? totalSec / 60 / days : 0, peakMinutes: peak, backlog, days }
}

export interface GoalForecast {
  at: number
  goalDate: string
  goalRatio: number
  /** 계산할 때의 공부 방식 (howOf). 12/28 전 예상에는 없다 */
  how?: string
  dailyNew: number
  /** 「이대로면」에 쓴 하루 분 (minBasis 가 avg14 면 최근 14일 달력 날 평균, 없으면 12/10 전 계산 = 공부한 날의 위쪽 값) */
  availMin: number
  minBasis?: 'avg14'
  /** 하루 공부 시간 안에서만 */
  limited: ForecastResult
  /** 하루 목표를 다 하면 (시간 제한 없음) */
  full: ForecastResult
  /**
   * 3차 A1: 목표 단어 거르기를 먼저 끝내면 (하루 시간 안에서). 안 거른 목표 단어(알 확률 0.3 이상) 중 아는 몫(알 확률 합)을
   * 확인 대기 카드로 넣고, 거르는 시간(안 거른 수 × 거르기 속도)을 첫 며칠에서 뺀다. 알 확률은 폰의 실력 모델(없으면 어휘량 재기)
   */
  screenFirst?: ForecastResult
  unscreened?: number
  likelyKnown?: number
  screenMin?: number
  /** 「하루 시간을 바꾸면」 눈금 (12/23, 분 차례). 그 전에 계산해 둔 예상에는 없다 */
  scale?: ScalePoint[]
}

/** 예상에 들어가는 공부 방식: 문제 모양, 복습 단어 비율. 소리 끔은 그날그날 바뀌니 넣지 않는다 */
const howOf = (s: Settings) => `${quizModeOf(s) === 'card' ? 'card' : 'all'}|${s.reviewMode === 'reviewOnly' || s.reviewMode === 'reviewFirst' ? s.reviewMode : 'normal'}`

/** 남겨 둔 예상이 지금 설정의 것인가: 목표 날짜, 비율, 공부 방식을 바꾼 뒤의 옛 예상은 보이지 않는다 */
export const forecastFits = (f: GoalForecast, s: Settings) => f.goalDate === s.goalDate && f.goalRatio === s.goalRatio && (f.how ?? 'all|normal') === howOf(s)

/** 하루 몫을 다 하는 날 중 가장 긴 날의 분 (5분 단위로 올림): 눈금에서 「다 하면」의 자리 */
const capMinOf = (full: ForecastResult) => Math.max(5, Math.ceil(full.peakMinutes / 5) * 5)

/**
 * 화면에 쓰는 달성률 둘 (12/24): 「이대로면」(now)과 「하루 몫을 다 하면」(full). 눈금이 있으면 눈금에서 그 자리를 읽는다.
 * 보통은 굴린 값(limited.pct, full.pct) 그대로다. 두 값이 뒤집혀 나온 때만 다르다: 하루 분이 적은 쪽이 더 높게 나오는 일이 있다
 * (복습을 덜 하면 틀려서 내려가는 카드도 덜 생긴다. 목표 단어가 적으면 몇 %p 까지 벌어진다). 눈금은 그때 낮은 쪽에 맞춰 펴므로(monotone)
 * 글도 같은 값을 쓴다. 예전엔 카드 글은 99%, 눈금은 같은 분에서 96% 였고, 목표 근처에서는 「목표에 닿아요」와 눈금의 주의 색이 엇갈릴 수 있었다.
 * 눈금 없이 남겨 둔 예전 예상은 굴린 값 그대로
 */
export function shownPct(f: Pick<GoalForecast, 'limited' | 'full' | 'availMin' | 'scale'>): { now: number; full: number } {
  const sc = f.scale
  if (!sc || sc.length < 2 || !Number.isFinite(f.availMin) || !Number.isFinite(f.full.peakMinutes)) return { now: f.limited.pct, full: f.full.pct }
  const hi = sc[sc.length - 1].min
  const at = (min: number) => scaleAt(sc, Math.min(hi, Math.max(0, min))).pct
  return { now: at(f.availMin), full: at(capMinOf(f.full)) }
}

/**
 * 「하루 시간을 바꾸면」 눈금: 하루 분만 바꿔 「이대로면」과 같은 규칙(시간 안에서만)으로 더 굴린다.
 * - 오른쪽 끝은 하루 몫을 다 하는 날 중 가장 긴 날의 분(5분 단위로 올림). 그만큼 주면 시간 제한에 한 번도 안 걸려 full 과 같은 길을 가므로 다시 굴리지 않는다.
 * - 요즘 하루 평균(availMin)의 점은 limited 를 그대로 쓴다. 필요한 것보다 더 하는 중이면 눈금을 거기까지 늘린다(그 사이는 평평).
 * - 0분은 카드가 그대로라 바로 끝난다. 나머지 네댓 번이 실제로 드는 시간.
 */
export async function minuteScale(
  input: Omit<ForecastInput, 'limitTime'>,
  sched: { meaning: Scheduler; skill: Scheduler },
  limited: ForecastResult,
  full: ForecastResult,
  availMin: number,
): Promise<ScalePoint[]> {
  const capMin = capMinOf(full)
  const pt = (min: number, r: ForecastResult, fixed = false) => ({ min, pct: r.pct, newWords: r.newWords, backlog: r.backlog, fixed })
  const raw = [pt(capMin, full, true)]
  if (availMin !== capMin) raw.push(pt(availMin, limited, true))
  for (const m of scaleGrid(capMin)) {
    if (raw.some((p) => p.min === m)) continue
    raw.push(pt(m, await simulate({ ...input, pace: { ...input.pace, availMin: m }, limitTime: true }, sched)))
  }
  return monotone(raw)
}

/**
 * 폰의 지금 상태로 예상을 계산하고 KV goalForecast 에 남긴다 (통계 화면에서 부름, 몇 초 걸림).
 * 세 줄의 숫자가 먼저 나오면 onPart 로 알리고(화면이 먼저 보여 준다), 이어서 「하루 시간을 바꾸면」 눈금을 굴려 붙인다
 */
export async function computeGoalForecast(s: Settings, now = Date.now(), onPart?: (f: GoalForecast) => void): Promise<GoalForecast> {
  // 예전에 비워 저장한 목표 날짜('')면 기본 날짜로 굴린다 (12/20 Q8: days 가 NaN → 「NaN일을 굴려 봤어요」)
  const goalDate = Number.isFinite(new Date(`${s.goalDate}T00:00:00`).getTime()) ? s.goalDate : DEFAULT_SETTINGS.goalDate
  const [words, cards, pace, nt, goal, meaning, skill, logs] = await Promise.all([
    allWords(),
    db.cards.toArray(),
    studyPace(now),
    dailyNewTarget(s),
    goalLevels(),
    schedulerFor('meaning'),
    schedulerFor('spelling'),
    db.logs.where('at').aboveOrEqual(now - 30 * DAY).toArray(),
  ])
  const goalWords = words.filter((w) => inGoal(w, s))
  // 배우는 중·원래 앎 단어의 카드만 (뺀 단어·아직 안 배운 단어 제외)
  const active = new Map(words.filter((w) => w.status !== 'suspended' && w.status !== 'new').map((w) => [w.id, w]))
  // 나머지 뜻을 배우기 전에 쉬는 「다른 뜻」 카드는 굴리지 않는다 (1/2: 나오지 않는 카드가 하루 시간을 쓰고, 같은 단어의 뜻 카드를 미뤘다)
  const resting = await restingSense(s, now)
  const dailyNew = s.reviewMode === 'reviewOnly' ? 0 : nt.value
  const input: Omit<ForecastInput, 'limitTime'> = {
    now,
    goalDate,
    goalIds: new Set(goalWords.map((w) => w.id)),
    knownIds: new Set(goalWords.filter((w) => w.status === 'known').map((w) => w.id)),
    lockedIds: new Set(words.filter((w) => keepsSkillsLocked(w, goal)).map((w) => w.id)),
    pendingCheck: new Set(words.filter((w) => w.status === 'known' && w.decision?.kind === 'known' && !w.decision.check).map((w) => w.id)),
    grades: gradeMixOf(logs, now),
    cards: cards.filter((c) => active.has(c.wordId) && !resting(c, active.get(c.wordId))),
    newPool: goalWords.filter((w) => w.status === 'new' && w.ko).length,
    // 고른 공부 방식대로 (12/28: 「카드만」, 「복습 위주」, 「복습만」이 예상에 들어가지 않았다)
    dailyNew,
    held: (skill) => heldBy(quizModeOf(s), skill),
    reviewFirst: s.reviewMode === 'reviewFirst',
    pace,
  }
  const sched = { meaning, skill }
  // 「이대로면」은 최근 14일 달력 날 평균 시간으로 (12/10 결정 ⑬)
  const limitedPace = { ...pace, availMin: pace.recentAvgMin }
  const limited = await simulate({ ...input, pace: limitedPace, limitTime: true }, sched)
  const full = await simulate({ ...input, limitTime: false }, sched)
  // 셋째 줄 (3차 A1): 목표 단어 거르기를 먼저 끝내면
  const un = await unscreenedGoal(s)
  let screenFirst: ForecastResult = limited
  let likelyKnown = 0
  let screenMin = 0
  if (un.length) {
    const screenSec = Math.min(30, Math.max(2, (await getKV<number>('screenPace', 0)) / 1000 || 5))
    const prepSec = un.length * screenSec
    screenMin = Math.round(prepSec / 60)
    likelyKnown = Math.round(un.reduce((a, x) => a + x.p, 0))
    const prepDays = Math.ceil(prepSec / Math.max(60, limitedPace.availMin * 60))
    const pending = await pendingChecks(now)
    const chosen = [...un].sort((a, b) => b.p - a.p).slice(0, likelyKnown).map((x) => x.word)
    const checkCards: CardRow[] = chosen.map((w, i) => {
      const due = now + (prepDays + checkDaysOf(w.id, pending + i)) * DAY
      const c = meaning.newCard({ now: new Date(now), cardId: `${w.id}|meaning` })
      return { id: `${w.id}|meaning`, wordId: w.id, skill: 'meaning', unlocked: 1, due, fsrs: { ...c, dueAt: new Date(due) } }
    })
    const ids = chosen.map((w) => w.id)
    screenFirst = await simulate(
      {
        ...input,
        pace: limitedPace,
        limitTime: true,
        knownIds: new Set([...input.knownIds, ...ids]),
        lockedIds: new Set([...input.lockedIds, ...ids]),
        pendingCheck: new Set([...(input.pendingCheck ?? []), ...ids]),
        cards: [...input.cards, ...checkCards],
        newPool: Math.max(0, input.newPool - ids.length),
        prepSec,
      },
      sched,
    )
  }
  const out: GoalForecast = { at: now, goalDate, goalRatio: s.goalRatio, how: howOf(s), dailyNew, availMin: pace.recentAvgMin, ...(pace.avgMeasured ? { minBasis: 'avg14' as const } : {}), limited, full, screenFirst, unscreened: un.length, likelyKnown, screenMin }
  await setKV('goalForecast', out)
  onPart?.(out)
  const withScale: GoalForecast = { ...out, scale: await minuteScale(input, sched, limited, full, limitedPace.availMin) }
  await setKV('goalForecast', withScale)
  return withScale
}

/** 남겨 둔 예상 (없으면 null) */
export const lastGoalForecast = () => getKV<GoalForecast | null>('goalForecast', null)
