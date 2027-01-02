import { nextPicPeek } from './picture'
import { adaptOrder, knowProb, learnerModel, LIKELY_KNOWN, type LearnerModel } from './model'
import { allWords, db, getKV, setKV, wordsById } from '@/db/db'
import { CARD_KINDS, DEFAULT_SETTINGS, LEVELS, SKILLS, type CardRow, type Decision, type Level, type LogRow, type QuizMode, type Settings, type Skill, type Word } from '@/data/types'
import { ask } from '@/lib/ask'
import { startOfToday, startOfDayOffset } from '@/lib/utils'
import { slotsLeftToday } from '@/lib/slots'
import { muteWithoutHeadset } from '@/lib/headsetRule'
import { Rating, recallAt, reviewCard, reviveCard, schedulerFor, schedulerPromise, type Grade, type Scheduler } from './scheduler'
import { dailyNewTarget } from './progress'
import { newWordLevels, studyLevelOfGrade } from './grades'
import { goalEndOf, goalLevels, graduateCard, graduateDaysOf, keepsSkillsLocked, pulledDue, spreadOf } from './graduate'
import { studyPace, type Pace } from './pace'
import { pullWidgetAnswers } from './widgetAnswers'
import { capFirstGrade, EASY_MIN_N, easyCheck } from './grading'
import { heldBy, quizModeOf } from './quizMode'
import { askMade, senseKey, withPosLearned } from './pos'
import { DEEP_REVIEWS_PER_DAY, deepStage, restingSense } from './depth'
import { isSnoozed } from './snooze'

/*
 * 하루 학습 순서 (근거는 README 「학습 방식」 참고)
 * 1. 오늘 복습할 카드를 먼저 (잊기 직전에 떠올리는 게 기억에 가장 이득)
 * 2. 새 단어는 밀린 복습량에 맞춰 개수를 줄인다 (과부하 방지)
 * 3. 새 단어는 한 바퀴(설정, 기본 20개)씩: 먼저 다 훑어 「알아요/외울게요」로 나누고,
 *    바퀴가 끝나면 「외울게요」 단어를 섞어서 떠올린다. 소개와 첫 인출 사이가 벌어질수록
 *    (떠올릴 수만 있다면) 오래 남는다 (Pyc & Rawson 2009, Kornell 2009: 작은 묶음보다 큰 묶음)
 * 4. 한 바퀴 안에서 같은 주제·품사가 붙지 않게 섞는다 (비슷한 뜻을 묶어 배우면 서로 헷갈림: Tinkham 1993)
 * 5. 기술(뜻·철자·듣기)과 단어를 섞어서 낸다 (섞어 풀기)
 */

import { setLab } from '@/fun/lab'
import { setSpellTime } from './spellTime'
import { setNavLabels } from '@/lib/navPrefs'
import { setUiLook } from '@/lib/uiLook'

export const LEECH_LAPSES = 4 // 이만큼 잊으면 "자꾸 틀리는 단어"
// 빈칸 문장(철자)·듣기 카드는 뜻이 자리 잡은 뒤 연다: 뜻 카드 안정도 4일 (12/9 C1 사용자 결정, 예전엔 1일 = 한 번 맞힌 다음 날).
// 모의 실험(scripts/sim-load.mjs)에서 첫 몇 주 하루 시간이 83분 → 70분, 1/31 아는 단어는 69% → 72% (하루 50개·90분)
export const UNLOCK_STABILITY = 4 // 기억 안정도(일)가 이 이상이면
export const MAX_REVIEWS = 300

export type QueueItem =
  | { kind: 'intro'; word: Word }
  | { kind: 'review'; card: CardRow; word: Word; notBefore: number; recall?: boolean; practice?: boolean }
  /** 한 바퀴 끝: 여기서 방금 「외울게요」 한 단어를 섞어서 떠올린다 */
  | { kind: 'recall' }

/**
 * 채점할 카드가 모두 조금 뒤(1분·10분)에 다시 낼 것뿐이면 그 카드들, 하나라도 지금 낼 게 있으면 빈 목록 (12/22 Duet L5).
 * 학습 화면이 이 카드들을 채점 없는 「한 번 더」로 돌린다
 */
export function onlyEarly(live: QueueItem[], now: number): Extract<QueueItem, { kind: 'review' }>[] {
  const graded = live.filter((q) => !(q.kind === 'review' && q.practice))
  const early = graded.filter((q): q is Extract<QueueItem, { kind: 'review' }> => q.kind === 'review' && q.notBefore > now)
  return early.length === graded.length ? early : []
}

/**
 * 바퀴의 마지막 「외울게요」를 되돌릴 때 (12/22): 떠올리기 표시가 이미 지나가 이번 바퀴 단어들이 섞여 나와 있으면,
 * 아직 안 푼 것들을 다시 모으고 표시를 앞에 세운다 → 다시 답하면 한꺼번에 떠올린다. 지나가지 않았으면 그대로 둔다
 */
export function rewindRecall(queue: QueueItem[]): { queue: QueueItem[]; back: Extract<QueueItem, { kind: 'review' }>[] } {
  const fresh = (x: QueueItem): x is Extract<QueueItem, { kind: 'review' }> => x.kind === 'review' && !!x.recall && !x.practice && x.notBefore === 0
  const back = queue.filter(fresh)
  if (!back.length && queue.some((x) => x.kind === 'recall')) return { queue, back }
  return { queue: [{ kind: 'recall' }, ...queue.filter((x) => !fresh(x))], back }
}

/**
 * 저장된 설정을 읽기만 한다 (화면에 적용하지 않는다).
 * getSettings 는 읽은 값을 화면 모양, 아래 메뉴 이름표, 실험실에 바로 적용한다. 그래서 설정 화면이 저장하려고 부르면
 * 방금 바꾼 화면 모양이 저장되는 사이 옛 값으로 잠깐 돌아갔다 (12/26 코덱스 검토). 저장하는 쪽은 이것을 쓴다
 */
export async function readSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await getKV<Partial<Settings>>('settings', {})) }
}

export async function getSettings(): Promise<Settings> {
  const s = await readSettings()
  setLab(s)
  setSpellTime(s.spellTime)
  setNavLabels(s.navLabels === true)
  setUiLook(s.uiLook)
  return s
}

/**
 * 오늘 이미 소개한 새 단어 수.
 * 「알아요」 확인(·재확인)에서 틀려 다시 배우게 된 단어는 빼다 (Duet L3): 그때도 introducedAt 을 지금으로 적어서,
 * 하루 새 단어 20개에 확인 실패 8개면 새 단어가 12개만 나왔다. 그 복습 시간은 newWordBudget 이 복습 쪽으로 따로 센다
 */
export async function introducedToday(): Promise<number> {
  // 끝도 막는다 (12/27): 폰 시계를 앞으로 돌려 배운 단어가 그날이 올 때까지 매일 「오늘 배운 단어」로 세어져 새 단어가 안 나왔다
  const ws = await db.words.where('introducedAt').between(startOfToday(), startOfDayOffset(1), true, false).toArray()
  return ws.filter((w) => !failedCheckAt(w)).length
}

/** 확인·재확인에서 틀린 그 순간에 introducedAt 이 적힌 단어 (applyReview · DecisionsScreen 이 같은 now 를 쓴다) */
export function failedCheckAt(w: Pick<Word, 'introducedAt' | 'decision'>): boolean {
  const d = w.decision
  if (!d || d.kind !== 'known' || w.introducedAt == null) return false
  return (d.check?.ok === false && d.check.at === w.introducedAt) || (d.recheck?.ok === false && d.recheck.at === w.introducedAt)
}

/** 이번 공부에 미룰 카드인가: 문제 모양(카드만)·소리 끔 (quizMode.ts heldBy) */
export type HeldFn = (c: Pick<CardRow, 'skill'>) => boolean
export const heldFn = (s: Partial<Settings>, silent = !!s.muted): HeldFn => (c) => heldBy(quizModeOf(s), c.skill, silent)

/**
 * 오늘 낼 복습 고르기 (12/10 P4): buildQueue 와 홈의 복습 수(dueTotal)가 같이 쓴다.
 * - 뺀 단어(suspended)의 카드는 형제 미루기·300장 자르기 「앞에서」 뺀다 (예전엔 자른 뒤에 빼서 자리를 차지했다)
 * - 이번에 미룰 종류(카드만·소리 끔)는 형제 미루기에서 뒤로 보낸다: 단어 자리를 먼저 차지하지 않아
 *   소리를 끈 날에도 그 단어의 빈칸 카드가 나온다. 미룬 카드도 목록에는 남겨(held) 학습 중 「자동」·소리 켬으로 바꾸면 이어서 나온다.
 */
export async function selectDue(now: number, held: HeldFn = () => false): Promise<{ cards: CardRow[]; held: CardRow[]; words: Map<string, Word>; /** cards 가운데 물어서 생긴 「다른 뜻」 카드 수 (새 단어 몫에서 뺀다) */ deep: number }> {
  const todayLogs = await db.logs.where('at').between(startOfToday(new Date(now)), startOfDayOffset(1, new Date(now)), true, false).toArray()
  const seenToday = new Set(todayLogs.map((l) => l.wordId))
  // 거르기는 읽은 뒤에 한다: 저장소에서 거르면(.and) 한 장씩 읽어 카드가 많을 때 몇 배 느리다 (12/28). 색인 순서라 이미 복습일 순이다
  const due0 = (await db.cards.where('due').belowOrEqual(now).toArray()).filter((c) => c.unlocked === 1)
  // 시험 전 3주 당기기 (12/11 3차 결정 ②): 다음 복습이 목표 날짜를 넘는 빈칸·듣기 카드 중 3주 안에 아직 안 본 것은 당긴 날부터 낸다
  const saved = await getKV<Partial<Settings>>('settings', {})
  const goalDate = saved.goalDate ?? DEFAULT_SETTINGS.goalDate
  const goalEnd = goalEndOf(goalDate)
  const pulled =
    goalEnd !== null && now <= goalEnd
      ? (await db.cards.where('due').above(goalEnd).toArray()).filter((c) => {
          if (c.unlocked !== 1 || (c.skill !== 'spelling' && c.skill !== 'listening')) return false
          const p = pulledDue(c, goalDate, now)
          return p !== null && p <= now
        })
      : []
  const allDue = [...due0, ...pulled]
  const words = await wordsById(allDue.map((c) => c.wordId))
  // 「당분간 안 보기」로 미룬 단어는 당기지 않는다 (12/27: 3달을 미뤄도 시험 전 3주에 빈칸·듣기 카드가 나왔다)
  const early = new Set(pulled.map((c) => c.id))
  const live0 = allDue.filter((c) => {
    const w = words.get(c.wordId)
    return !!w && w.status !== 'suspended' && !(early.has(c.id) && isSnoozed(w, now))
  })
  // 대표 뜻 먼저 (12/31, srs/depth.ts): 물어서 생긴 「다른 뜻」 카드는 나머지 뜻을 배우는 때에만, 하루 몫만큼 낸다.
  // 그 전에는 쉰다(복습일은 그대로 둔다). 직접 「+ 이 뜻도 외우기」로 만든 카드는 늘 낸다
  const asked = live0.filter((c) => c.skill === 'sense' && askMade(words.get(c.wordId), c.sense))
  const askedIds = new Set(asked.map((c) => c.id))
  let resting = new Set<string>()
  if (asked.length) {
    const stage = await deepStage({ ...DEFAULT_SETTINGS, ...saved }, now)
    if (!stage.open) resting = askedIds
    else {
      // 오늘 이미 본 카드(같은 날 다시 나오는 것)는 몫을 이미 썼으니 그대로 낸다
      const done = new Set(todayLogs.filter((l) => l.skill === 'sense').map((l) => l.cardId))
      resting = new Set(asked.filter((c) => !done.has(c.id)).slice(Math.max(0, DEEP_REVIEWS_PER_DAY - done.size)).map((c) => c.id))
    }
  }
  const live = resting.size ? live0.filter((c) => !resting.has(c.id)) : live0
  const open = live.filter((c) => !held(c))
  const later = live.filter(held)
  let order = meaningFirst(open)
  if (burySiblings(order, seenToday).length > MAX_REVIEWS) {
    // 밀린 날: 기억률이 아직 높은 카드부터 (뜻 먼저·형제 미루기는 그대로).
    // 3차 A2: 한 번도 안 본 카드는 기억률이 0 이라 늘 맨 뒤로 잘렸다 → 「알아요」 확인 카드는 확인 통과율, 처음 여는 빈칸·듣기는 0.75
    const s = await schedulerPromise
    const pass = await checkPassRate()
    const r = (c: CardRow) => (c.fsrs.reps === 0 ? (isCheckCard(c, words.get(c.wordId)) ? pass : c.skill === 'spelling' || c.skill === 'listening' ? 0.75 : 0) : recallAt(s, reviveCard(c.fsrs), now))
    order = meaningFirst(backlogOrder(open, r))
  }
  const picked = burySiblings([...order, ...meaningFirst(later)], seenToday)
  const cards = picked.filter((c) => !held(c))
  return { cards, held: picked.filter(held), words, deep: askedIds.size ? cards.filter((c) => askedIds.has(c.id)).length : 0 }
}

/** 너무 쉬운 확인 카드를 미루는 날 수 (목표·시험 준비가 끝난 뒤로). 단어마다 0~29일을 더해 흩는다 */
export const REST_DAYS = 180

/**
 * 너무 쉬운 「아는 단어」 확인은 묻지 않는다 (12/22, 사용자: 「boy 같은 너무 쉬운 단어도 물어보네」).
 * 빠른 거르기로 뺀 단어는 다섯에 하나꼴로 뜻 카드가 다시 나온다(A1 만 약 180장). 표본 20개를 다 맞힌 수준에서
 * 내 기록으로 본 알 확률까지 90% 를 넘는 단어라면 확인해서 얻는 게 거의 없다.
 * 오늘 낼 카드 중 목표 밖 수준 + 알 확률 90% 이상 + 「아는 단어」의 확인(복습 0번)·재확인(졸업) 카드의 복습일만 뒤로 민다.
 * 기억 상태와 단어 상태는 안 건드리고, 확인한 것으로 치지도 않는다. 실력 모델이 준비되기 전이나 「내 실력에 맞춰」를 끄면 예전 그대로.
 */
export async function restEasyChecks(now = Date.now()): Promise<number> {
  const due = (await db.cards.where('due').belowOrEqual(now).toArray()).filter((c) => c.skill === 'meaning' && c.unlocked === 1 && (c.fsrs.reps === 0 || !!c.grad))
  if (!due.length) return 0
  const s = await getSettings()
  if (s.adaptive === false || !s.goalLevels.length) return 0
  const m = await learnerModel(s)
  if (!m.ready) return 0
  const words = await wordsById(due.map((c) => c.wordId))
  const rest = due.filter((c) => {
    const w = words.get(c.wordId)
    return !!w && w.status === 'known' && w.source !== 'user' && !!w.level && !s.goalLevels.includes(w.level) && knowProb(m, w) >= LIKELY_KNOWN
  })
  if (rest.length) await db.cards.bulkPut(rest.map((c) => ({ ...c, due: now + (REST_DAYS + spreadOf(c.wordId, 30)) * 86_400_000 })))
  return rest.length
}

/** 기다리는 「알아요」 확인 카드 수: 복습 0번이고 복습일이 앞으로인 뜻 카드 (3차 A2 — 확인 날짜를 흩는 폭에 쓴다). 쉬워서 멀리 미룬 카드는 뺀다 */
export async function pendingChecks(now = Date.now()): Promise<number> {
  return db.cards.where('due').between(now, now + 60 * 86_400_000, false, true).and((c) => c.skill === 'meaning' && c.unlocked === 1 && c.fsrs.reps === 0).count()
}

/** 「원래 앎」 확인 카드인가: 「알아요」로 뺀 단어의 복습 0번 뜻 카드 (3차 A2) */
export const isCheckCard = (c: Pick<CardRow, 'skill' | 'fsrs'>, w?: Pick<Word, 'status'>): boolean => c.skill === 'meaning' && c.fsrs.reps === 0 && w?.status === 'known'

/** 오늘 밀린 복습 전부 (뺀 단어·미룰 카드 빼고 형제 미루기만 한 수, 하루 상한으로 자르기 전) · 미뤄 둔 빈칸·듣기 장수 */
/**
 * headset: 이어폰 연결 여부(모르면 null). 「이어폰 없으면 소리 끄기」가 켜져 있고 이어폰이 없으면 학습 화면처럼 듣기 카드를 미룬다
 * (3차 B3: 홈은 설정의 「소리 끔」만 봐서, 이어폰 없는 날 홈 「복습 N」·새 단어 권장 수에 듣기 카드가 들어 있었다)
 */
/** quiz: 시작 창에서 문제 모양을 바꿔 볼 때 (아직 저장 전). 없으면 저장된 것 */
export async function dueCounts(now = Date.now(), headset: boolean | null = null, quiz?: QuizMode): Promise<{ due: number; held: number; checks: number; /** due 가운데 어제까지 냈어야 하는 것 */ overdue: number; /** due 가운데 물어서 생긴 「다른 뜻」 카드 (새 단어 몫을 계산할 때 뺀다, 12/31) */ deep: number }> {
  const saved = await getKV<Partial<Settings>>('settings', {})
  const s = quiz ? { ...saved, quizMode: quiz } : saved
  const silent = !!s.muted || (headset === false && muteWithoutHeadset(s, now))
  const sel = await selectDue(now, heldFn(s, silent))
  const today0 = startOfToday(new Date(now))
  return { due: sel.cards.length, overdue: sel.cards.filter((c) => c.due < today0).length, held: sel.held.length, checks: sel.cards.filter((c) => isCheckCard(c, sel.words.get(c.wordId))).length, deep: sel.deep }
}

/** 「알아요」 확인 통과율 (재확인 실패 포함, 사전 9:1 — progress.ts·rank.ts 와 같은 셈) */
export async function checkPassRate(): Promise<number> {
  const checked = (await allWords()).filter((w) => (w.status === 'known' || w.status === 'learning') && w.decision?.kind === 'known' && w.decision.check)
  return (checked.filter((w) => w.decision!.check!.ok && w.decision!.recheck?.ok !== false).length + 9) / (checked.length + 10)
}

/** 확인 카드 한 장에 드는 초: 거르기 한 장 속도(KV screenPace, ms) + 뒤집기 조금, 기록이 없으면 8초 (3차 A2) */
export async function checkCardSec(): Promise<number> {
  const ms = await getKV<number>('screenPace', 0)
  return ms ? Math.min(20, Math.max(3, ms / 1000 + 3)) : 8
}

export async function dueTotal(now = Date.now()): Promise<number> {
  return (await dueCounts(now)).due
}

/**
 * 밀린 복습량에 따른 새 단어 수. due 는 하루 상한으로 자르기 전 장수를 넘긴다(dueTotal).
 * 시간으로 잰다 (12/9 C1): 오늘 복습(한 것 + 남은 것)에 드는 시간을 하루 공부 시간에서 빼고,
 * 남는 시간에 들어가는 만큼만 새 단어 (srs/pace.ts). 하루 목표보다 늘리지는 않는다.
 * (12/9 B2 의 장수 문턱 갈래 — 복습이 새 단어의 4배·6배를 넘으면 절반·쉼 — 는 부르는 곳이 모두 pace 를 넘겨 12/10 S5 에서 뺐다)
 */
export function newWordBudget(
  dailyNew: number,
  due: number,
  already: number,
  pace: Pick<Pace, 'reviewSec' | 'newWordSec' | 'availMin' | 'doneToday'>,
  /** 3차 A2: due 중 「알아요」 확인 카드 수와 한 장 초 — 아는 단어 확인은 거르기처럼 빨리 넘어간다 (예전엔 답 하나 10초로 세어 확인 250장이면 새 단어가 0) */
  checks: { n: number; sec: number } = { n: 0, sec: 0 },
): number {
  const left = Math.max(0, dailyNew - already)
  const cut = Math.min(due, MAX_REVIEWS)
  const nChecks = Math.min(checks.n, cut)
  const reviews = Math.max(0, pace.doneToday - already) + cut - nChecks
  const room = pace.availMin * 60 - reviews * pace.reviewSec - nChecks * checks.sec
  const allowedToday = Math.floor(room / pace.newWordSec)
  const out = Math.min(left, allowedToday - already)
  return Number.isFinite(out) ? Math.max(0, out) : 0
}

/**
 * 다 못 볼 만큼 밀린 날(하루 상한을 넘음)의 순서: 지금 떠올릴 확률이 아직 높은 카드부터 (12/9 C1).
 * 밀린 복습이 많을 때 Anki FSRS 사용자들이 권하는 「Retrievability descending」과 같다 — 같은 시간에 건지는 카드가 많다.
 * 이미 거의 잊은 카드는 하루 더 늦어도 잃는 게 적다. 평소(상한 안)에는 복습일 순서 그대로.
 */
export function backlogOrder(cards: CardRow[], recall: (c: CardRow) => number): CardRow[] {
  const r = new Map(cards.map((c) => [c.id, recall(c)]))
  return [...cards].sort((a, b) => r.get(b.id)! - r.get(a.id)! || a.due - b.due)
}

/**
 * 「바로 앎」 판정 조이기 (12/9 C5): 최근 90일 기록에서 Easy 뒤 다음 복습 정답률이 낮으면 켠다.
 * 12/10 P1: 한 번 켜지면 KV easyStrict 에 남겨 유지한다 (옛 기록이 90일 창에서 빠지면 다시 꺼지던 것)
 * 2027-01-02 (3차 B5): 켠 때를 남기고 60일 뒤부터 그 뒤의 기록만으로 다시 잰다. 정답률이 돌아왔으면 끄고, 그다음은 끈 뒤의 기록만 본다.
 * 값은 켠 때(ms), 예전 판이 남긴 true 는 처음 읽은 때로 바꾼다
 */
const STRICT_RECHECK = 60 * 86_400_000
export async function easyStrictNow(now = Date.now()): Promise<boolean> {
  const on = await getKV<boolean | number>('easyStrict', false)
  if (on === true) await setKV('easyStrict', now)
  if (on === true || (on && now - on < STRICT_RECHECK)) return true
  // 하루에 한 번만 센다 (12/28): 꺼진 채인 사람은 판을 열 때마다 90일 기록을 통째로 읽었다
  const day = startOfToday(new Date(now))
  if ((await getKV<number>('easyCheckDay', 0)) === day) return !!on
  const since = on || Math.max(now - 90 * 86_400_000, await getKV<number>('easySince', 0))
  const { easy, strict } = easyCheck(await db.logs.where('at').aboveOrEqual(since).toArray())
  await setKV('easyCheckDay', day)
  if (strict) await setKV('easyStrict', now)
  else if (on && easy.n >= EASY_MIN_N) {
    await setKV('easySince', now)
    await setKV('easyStrict', false)
  } else return !!on
  return strict
}

/** 두 단어의 편집 거리 (철자가 비슷한 단어를 같은 날 넣지 않기 위해) */
export function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) dp[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return dp[a.length][b.length]
}

/** 모양은 비슷한데 뜻이 다른 단어 (affect/effect, adapt/adopt). 같은 어근이면 오히려 같이 배운다 */
export function confusable(a: Word, b: Word): boolean {
  if (a.lemma === b.lemma) return false
  // 같은 어원 단어(family)면 같이 배워도 된다 (12/9 D5: 예전엔 넣는 곳이 없어 늘 비어 있던 root 를 읽었다)
  if (a.family?.includes(b.lemma) || b.family?.includes(a.lemma)) return false
  const d = editDistance(a.lemma, b.lemma)
  return d <= 2 && Math.min(a.lemma.length, b.lemma.length) >= 4
}

/**
 * 새 단어를 어느 수준부터 꺼낼까: 직접 정한 내 수준 → 마지막 어휘량 재기 결과 → 목표 수준의 첫째
 */
export async function studyStartLevel(s: Settings): Promise<Level> {
  const manual = s.myGrade ? studyLevelOfGrade(s.myGrade) : null
  if (manual) return manual
  const last = (await getKV<{ startLevel: Level }[]>('placements', [])).at(-1)
  if (last?.startLevel) return last.startLevel
  return [...s.goalLevels].sort((a, b) => LEVELS.indexOf(a) - LEVELS.indexOf(b))[0] ?? 'B2'
}

export async function pickNewWords(n: number, difficulty: Settings['newDifficulty'] = 'normal', goal: Level[] = [], start: Level = 'B2', model?: LearnerModel | null, round: number = DEFAULT_SETTINGS.roundSize): Promise<Word[]> {
  // NaN 도 0 으로 (NaN <= 0 은 false 라 예전엔 새 단어를 전부 골랐다, Duet L1)
  if (!(n > 0)) return []
  const { pool, ctx } = await newWordPool(difficulty, goal, start, model)
  return pickFrom(pool, n, { ...ctx, round })
}

/** 새 단어 후보를 낼 차례대로 (아직 안 고름). 「다음 판 고르기」(fun/nextRound.ts)가 이 차례의 앞쪽에서 주제 묶음을 만든다 */
export async function newWordPool(difficulty: Settings['newDifficulty'] = 'normal', goal: Level[] = [], start: Level = 'B2', model?: LearnerModel | null): Promise<{ pool: Word[]; ctx: { todayLex: Set<string>; recent: Word[] } }> {
  // 단어 한 벌을 같이 쓴다 (12/14, db.ts allWords): 홈이 방금 읽은 것을 다시 쓰므로 새 단어 수천 개를 또 읽지 않는다. 차례는 예전과 같다(priority, 같으면 id 순)
  let pool = (await allWords()).filter((w) => w.status === 'new').sort((a, b) => (a.priority < b.priority ? -1 : a.priority > b.priority ? 1 : 0))
  // 내 수준부터: 시작 수준(새 단어 난이도로 한 칸 아래·위) → 그 위 수준 차례 → 아래 수준은 뒤로.
  // 목표 수준 단어가 먼저, 같은 수준 안에서는 원래 순서. 직접 넣은 단어는 늘 맨 앞
  const levels = newWordLevels(start, goal, difficulty)
  const order = (w: Word) => (w.source === 'user' ? -1 : w.level ? levels.indexOf(w.level) : 99)
  // 거르기(1차 분류)에서 「틀렸어요·모름」 한 단어가 직접 넣은 단어 다음으로 먼저 (12/7). 그 안에선 쉬운 수준부터
  // 「맨 앞으로 옮겼어요」 한 단어(단어 추가, 다시 배우기: priority 를 음수로)도 직접 넣은 단어와 같이 맨 앞 (12/28: 수준 차례에 밀려 수천 번째였다)
  const front = (w: Word) => w.source === 'user' || w.priority < 0
  const flagged = (w: Word) => !front(w) && w.screened?.ok === false
  const lv = (w: Word) => (w.level ? LEVELS.indexOf(w.level) : 99)
  const mine = pool.filter(front)
  const first = pool.filter(flagged).sort((a, b) => lv(a) - lv(b) || a.screened!.at - b.screened!.at)
  let rest = pool.filter((w) => !front(w) && !flagged(w)).sort((a, b) => order(a) - order(b))
  // 내 기록이 충분하면: 알 확률 45~90% 단어 먼저, 약한 묶음 먼저, 이미 알 듯한 단어는 뒤로 (srs/model.ts)
  if (model) rest = adaptOrder(model, rest, goal)
  pool = [...mine, ...first, ...rest]
  // 오늘·어제 새로 배운 단어 (같은 표제어·가까운 단어를 떼어 놓으려고)
  const recent = await db.words.where('introducedAt').aboveOrEqual(startOfDayOffset(-1)).toArray()
  const today = startOfToday()
  return { pool, ctx: { todayLex: new Set(recent.filter((w) => (w.introducedAt ?? 0) >= today).map((w) => w.lemma)), recent } }
}

/**
 * 새 단어 고르기의 셈 부분 (DB 를 안 읽음). 차례대로 보며 건너뛰는 것:
 * - 뜻이 아직 없는 단어
 * - 같은 표제어(품사만 다른 줄, account#n·account#v): 같은 날 같이 안 낸다 (12/9 D3). 오늘 앞 판에서 낸 것도
 * - 철자가 비슷한 단어(adapt/adopt): 같은 판에 같이 안 낸다 (confusable)
 * - 최근 2일(오늘·어제) 새로 배운 단어와 뜻이 가깝거나(nn) 철자가 헷갈리는(conf) 단어: 며칠 뒤로 (12/9 C4-2)
 *   — 예전엔 같은 날 뽑은 단어끼리만 봐서 어제 배운 adapt 다음 날 adopt 가 올 수 있었다
 * - 한 바퀴(roundSize)에 같은 의미 묶음(sem)은 2개까지 (12/9 C4-2, 예전엔 바로 옆에만 안 오게)
 * 직접 넣은 단어는 외우려고 넣은 것이라 뒤의 두 규칙을 안 따른다.
 */
export function pickFrom(pool: Word[], n: number, ctx: { todayLex: Set<string>; recent: Word[]; round: number }): Word[] {
  // 철자 짝(conf) 중 같은 어원(family)인 짝은 빼고 본다 (12/10 결정 ⑨: political/politics 는 같이 배워도 된다 — confusable 과 맞춤)
  const confOf = (w: Word) => (w.conf ?? []).filter((id) => !w.family?.includes(lexOf(id)))
  const near = new Set(ctx.recent.flatMap((w) => [...(w.nn ?? []), ...confOf(w)]))
  const recentIds = new Set(ctx.recent.map((w) => w.id))
  const picked: Word[] = []
  const fam = (a: Word, b: Word) => !!(a.family?.includes(b.lemma) || b.family?.includes(a.lemma))
  const kin = (a: Word, b: Word) => !!(a.nn?.includes(b.id) || b.nn?.includes(a.id) || (!fam(a, b) && (a.conf?.includes(b.id) || b.conf?.includes(a.id))))
  for (const w of pool) {
    if (picked.length >= n) break
    if (!w.ko) continue // 뜻이 아직 없는 단어는 기다린다
    if (ctx.todayLex.has(w.lemma) || picked.some((p) => p.lemma === w.lemma || confusable(p, w))) continue
    if (w.source !== 'user') {
      if (near.has(w.id) || [...(w.nn ?? []), ...confOf(w)].some((id) => recentIds.has(id)) || picked.some((p) => kin(p, w))) continue
      const roundStart = Math.floor(picked.length / ctx.round) * ctx.round
      if (w.sem !== undefined && picked.slice(roundStart).filter((p) => p.sem === w.sem).length >= 2) continue
    }
    picked.push(w)
  }
  return picked
}

function interleave(cards: CardRow[]): CardRow[] {
  const bySkill = new Map<Skill, CardRow[]>()
  for (const s of CARD_KINDS) bySkill.set(s, [])
  for (const c of cards) (bySkill.get(c.skill) ?? bySkill.get('meaning')!).push(c)
  const out: CardRow[] = []
  let added = true
  while (added) {
    added = false
    for (const s of CARD_KINDS) {
      const next = bySkill.get(s)!.shift()
      if (next) {
        out.push(next)
        added = true
      }
    }
  }
  return out
}

/**
 * 형제 카드 미루기 (Anki 의 sibling burying 과 같은 방식)
 * 같은 단어의 뜻·철자·듣기 카드는 하루에 하나만 낸다. 같은 날 형제 카드를 먼저 보면
 * 답이 쉬워져서 기억을 제대로 재지 못하기 때문. 나머지는 내일로 넘어간다.
 * 같은 표제어의 다른 품사 줄(account#n·account#v)도 형제로 본다 (12/9 D3) — 배우는 중(1분·10분 단계) 카드만 예외.
 */
export function burySiblings(cards: CardRow[], seenToday: Set<string>): CardRow[] {
  const out: CardRow[] = []
  const used = new Set<string>()
  const usedLex = new Set<string>()
  const seenLex = new Set([...seenToday].map(lexOf))
  for (const c of cards) {
    if (used.has(c.wordId)) continue
    const lex = lexOf(c.wordId)
    // 오늘 이 단어(같은 표제어)의 다른 카드를 이미 봤다면 미룬다 (배우는 중·재학습 카드는 예외)
    if ((seenLex.has(lex) || usedLex.has(lex)) && c.fsrs.state !== 1 && c.fsrs.state !== 3) continue
    used.add(c.wordId)
    usedLex.add(lex)
    out.push(c)
  }
  return out
}

/** 표제어 묶음 열쇠 (12/9 D3): id 의 첫 부분 = lemma. 품사만 다른 줄(account#n·account#v)이 같은 열쇠 */
export const lexOf = (wordId: string): string => wordId.split('#')[0]

/**
 * 뜻이 먼저 (12/7): 뜻·다른 뜻 카드를 철자·듣기 카드보다 앞에 둔다 (같은 무리 안에선 복습일 순서 그대로).
 * - 한 단어의 뜻 카드와 철자 카드가 같은 날 밀려 있으면 뜻 카드를 내고 철자는 내일로
 * - 복습 수를 줄여야 할 때(새 단어 비율, 1분 퀴즈)도 철자·듣기 카드부터 빠진다
 */
export function meaningFirst(cards: CardRow[]): CardRow[] {
  const first = (c: CardRow) => c.skill === 'meaning' || c.skill === 'sense'
  return [...cards.filter(first), ...cards.filter((c) => !first(c))]
}

/** plan: 「다음 판 고르기」에서 고른 판. 새 단어는 보여 준 바로 그 단어들, 복습은 정한 장수까지 */
export async function buildQueue(now = Date.now(), opts: { newCount?: number; limit?: number; silent?: boolean; plan?: { newIds: string[]; maxReviews: number } } = {}): Promise<QueueItem[]> {
  // 위젯에서 「몰랐어」 고른 단어를 먼저 앞으로 (12/10 Q5: 위젯 단추로 바로 학습에 들어오면 홈을 안 거쳐 빠지던 것)
  await pullWidgetAnswers(new Date(now))
  await restEasyChecks(now)
  const settings = await getSettings()
  const seenToday = new Set((await db.logs.where('at').between(startOfToday(), startOfDayOffset(1), true, false).toArray()).map((l) => l.wordId))
  // 뺀 단어·미룰 카드를 형제 미루기 앞에서 거른다 (12/10 P4). silent: 학습 화면이 시작할 때 본 소리 상태(이어폰 없음 포함)
  const held = heldFn(settings, opts.silent ?? !!settings.muted)
  const sel = await selectDue(now, held)
  const words = sel.words
  const valid = sel.cards.slice(0, MAX_REVIEWS)
  // 고르는 건 뜻 먼저, 내는 순서는 종류를 섞어서 (interleave)
  const toItems = (cs: CardRow[]): QueueItem[] => interleave(cs).map((c) => ({ kind: 'review', card: { ...c, fsrs: reviveCard(c.fsrs) }, word: words.get(c.wordId)!, notBefore: 0 }))
  // 미룬 카드는 맨 뒤에 남겨 둔다 (학습 중 「자동」·소리 켬으로 바꾸면 나온다). 복습 수·새 단어 계산에는 안 들어간다
  const heldItems = toItems(sel.held.slice(0, MAX_REVIEWS))
  const reviews = [...toItems(valid), ...heldItems]
  const dueAll = sel.cards

  const { value: dailyNew } = await dailyNewTarget(settings)
  // 1분 퀴즈: 복습 limit 장만. 오늘 할 복습이 모자라면 곧 나올 카드를 앞당겨 채운다 (FSRS 는 일찍 본 복습도 계산한다)
  if (opts.limit) {
    const quick = toItems(valid.slice(0, opts.limit))
    if (quick.length < opts.limit) {
      const have = new Set(quick.map((q) => (q.kind === 'review' ? q.card.wordId : '')))
      const soonAll = (await db.cards.where('due').above(now).toArray()).filter(
        (c) => c.unlocked === 1 && !have.has(c.wordId) && !seenToday.has(c.wordId) && !held(c),
      )
      const ws = await wordsById(soonAll.map((c) => c.wordId))
      // 나머지 뜻을 배우기 전에는 물어서 생긴 「다른 뜻」 카드도 당겨 오지 않는다 (1/1)
      const resting = await restingSense(settings, now)
      // 「원래 앎」 확인 카드(복습 0번)는 당겨 오지 않는다 (12/10 S3: 방금 「알아요」 한 단어가 몇 분 뒤 확인되어 33일 뒤로 졸업하던 것)
      const soon = soonAll.filter((c) => {
        const w = ws.get(c.wordId)
        // 졸업한 카드(grad, 33일 뒤 재확인)도 당겨 오지 않는다 (Duet L9: 1분 퀴즈가 재확인을 일찍 써 버렸다)
        // 「당분간 안 보기」로 미룬 단어도 당겨 오지 않는다 (12/27)
        return !!w && w.status !== 'suspended' && !(w.status === 'known' && c.fsrs.reps === 0) && !c.grad && !isSnoozed(w, now) && !resting(c, w)
      })
      const more = burySiblings(meaningFirst(soon), seenToday).slice(0, opts.limit - quick.length)
      for (const c of more) quick.push({ kind: 'review', card: { ...c, fsrs: reviveCard(c.fsrs) }, word: ws.get(c.wordId)!, notBefore: 0 })
    }
    return quick
  }

  // 시작 전에 직접 고른 수가 있으면 그대로 (과부하 안내는 시작 창에서 한다)
  const budget =
    opts.plan?.newIds.length ??
    opts.newCount ??
    (settings.reviewMode === 'reviewOnly'
      ? 0
      : settings.reviewMode === 'reviewFirst'
        ? Math.max(0, dailyNew - valid.length - (await introducedToday()))
        : // 물어서 생긴 「다른 뜻」 카드는 하루 몫이 따로라 새 단어 몫을 줄이지 않는다 (12/31)
          newWordBudget(dailyNew, dueAll.length - sel.deep, await introducedToday(), await studyPace(now), {
            n: dueAll.slice(0, MAX_REVIEWS).filter((c) => isCheckCard(c, words.get(c.wordId))).length,
            sec: await checkCardSec(),
          }))
  const model = !opts.plan && settings.adaptive !== false && budget > 0 ? await learnerModel(settings) : null
  const fresh = opts.plan ? (await db.words.bulkGet(opts.plan.newIds)).filter((w): w is Word => w?.status === 'new') : await pickNewWords(budget, settings.newDifficulty, settings.goalLevels, await studyStartLevel(settings), model, settings.roundSize ?? DEFAULT_SETTINGS.roundSize)

  // 복습 단어 비율 (말해보카): 새 단어가 있으면 복습은 비율만큼까지만. 남은 복습은 다음 판에 차례로 나온다.
  // 12/10 R2 (사용자 결정 ⑬): 밀려서 새 단어가 시간 예산으로 줄어든 날은 「새 단어의 3배」와 「오늘 복습 ÷ 남은 시간대」 중 큰 쪽까지
  // (예전엔 새 단어 3개면 복습도 9장뿐이라 밀린 복습이 줄지 않았다)
  const already = await introducedToday()
  const squeezed = !opts.plan && opts.newCount === undefined && settings.reviewMode !== 'reviewOnly' && settings.reviewMode !== 'reviewFirst' && budget < Math.max(0, dailyNew - already)
  const cap = opts.plan ? opts.plan.maxReviews : reviewCapFor(fresh.length, settings, squeezed ? valid.length : 0, slotsLeftToday(new Date(now)))
  const queue: QueueItem[] = cap === null ? reviews : [...toItems(valid.slice(0, cap)), ...heldItems]
  const round = settings.roundSize ?? DEFAULT_SETTINGS.roundSize
  for (let i = 0; i < fresh.length; i += round) {
    for (const w of spreadTopics(fresh.slice(i, i + round))) queue.push({ kind: 'intro', word: w })
    queue.push({ kind: 'recall' })
  }
  return queue
}

/** 한 판 중 복습 비율 (일반 75% = 새 단어 최소 25%, 직접 = 설정값) */
export function reviewShare(s: Settings): number | null {
  if (s.reviewMode === 'reviewOnly' || s.reviewMode === 'reviewFirst') return null
  return s.reviewMode === 'custom' ? Math.min(0.9, Math.max(0.3, s.reviewRatio ?? 0.6)) : 0.75
}

/**
 * 비율 상한 + 밀린 날 고침 (12/10 R2): squeezedDue 가 있으면(새 단어가 시간 예산으로 줄어든 날의 오늘 복습 수)
 * 「오늘 복습 ÷ 남은 시간대」만큼은 이 판에 낸다
 */
export function reviewCapFor(newCount: number, s: Settings, squeezedDue = 0, slotsLeft = 1): number | null {
  const cap = reviewCap(newCount, s)
  if (cap === null || !squeezedDue) return cap
  return Math.max(cap, Math.ceil(squeezedDue / Math.max(1, slotsLeft)))
}

/** 새 단어 n개와 같이 할 때 복습 최대 장수 (null = 제한 없음) */
export function reviewCap(newCount: number, s: Settings): number | null {
  const share = reviewShare(s)
  if (share === null || newCount <= 0) return null
  // 1e-9: 0.9/(1-0.9) 가 9.000…01 로 셈돼 한 장 더 붙던 것 막기 (12/9 시험에서 찾음)
  return Math.ceil((newCount * share) / (1 - share) - 1e-9)
}

/**
 * 같은 주제·같은 품사가 연달아 나오지 않게 순서를 섞는다.
 * (비슷한 뜻끼리 붙여 배우면 서로 간섭해서 덜 외워진다)
 */
export function spreadTopics(words: Word[]): Word[] {
  const key = (w: Word) => `${w.tags?.[0] ?? '-'}|${w.pos}`
  const left = [...words]
  const out: Word[] = []
  while (left.length) {
    const prev = out.at(-1)
    // 같은 주제·같은 의미 묶음이 붙어 나오지 않게 (뜻이 비슷한 단어를 연달아 배우면 서로 헷갈린다 — 의미 간섭)
    const sameSem = (w: Word) => w.sem !== undefined && w.sem === prev?.sem
    let i = prev ? left.findIndex((w) => key(w) !== key(prev) && w.tags?.[0] !== prev.tags?.[0] && !sameSem(w)) : 0
    if (i < 0) i = prev ? left.findIndex((w) => key(w) !== key(prev) && !sameSem(w)) : 0
    if (i < 0) i = prev ? left.findIndex((w) => key(w) !== key(prev)) : 0
    if (i < 0) i = 0
    out.push(left.splice(i, 1)[0])
  }
  return out
}

/**
 * 새 단어를 처음 소개할 때 카드 3장을 만든다. 철자·듣기는 잠가 둔다.
 * asKnown: 빠른 거르기에서 "안다"고 답한 단어. 오늘 진도에 세지 않고,
 *          checkInDays 뒤에 뜻 카드로 한 번 검증한다(틀리면 다시 배우는 단어로).
 */
/** 새 단어의 카드 3장 (뜻은 열림, 철자·듣기는 잠김). meaningDue 가 있으면 뜻 카드를 그때 낸다 */
export function newCardRows(wordId: string, sched: Scheduler, now: Date, meaningDue?: number): CardRow[] {
  return SKILLS.map((skill) => {
    let fsrs = sched.newCard({ now })
    if (meaningDue !== undefined && skill === 'meaning') fsrs = { ...fsrs, dueAt: new Date(meaningDue) }
    return { id: `${wordId}|${skill}`, wordId, skill, unlocked: skill === 'meaning' ? 1 : 0, due: fsrs.dueAt.getTime(), fsrs }
  })
}

/** 카드가 없는 단어에 빠진 카드만 만든다 (단어 상태는 안 건드림). 뜻 카드를 돌려준다 (12/10 F3) */
export async function ensureCards(wordId: string, now = new Date(), meaningDue?: number): Promise<CardRow> {
  const sched = await schedulerPromise
  const have = new Set((await db.cards.where('wordId').equals(wordId).toArray()).map((c) => c.id))
  const missing = newCardRows(wordId, sched, now, meaningDue).filter((c) => !have.has(c.id))
  if (missing.length) await db.cards.bulkPut(missing)
  return (await db.cards.get(`${wordId}|meaning`))!
}

/**
 * 폰 기록 옮기기 f3-orphans (12/10 F3, Dexie 판 5): 빠른 거르기는 5개 중 4개를 카드 없이 「아는 단어」로 둔다.
 * 그 단어가 확인 퀴즈에서 틀리면 「배우는 중」인데 카드가 없어 복습에도, 새 단어에도 안 나왔다(미아) → 카드를 만들어 바로 복습에 낸다.
 * 확인을 맞혔는데 카드가 없는 「원래 앎」 단어는 33일 재확인이 안 잡혔다 → 확인한 날 + 33일에 나올 뜻 카드를 만든다.
 * 몇 번 돌려도 결과가 같다 (카드가 있으면 건너뜀).
 */
export async function reviveOrphans(now = new Date()): Promise<{ learning: number; recheck: number }> {
  const withMeaning = new Set((await db.cards.where('skill').equals('meaning').toArray()).map((c) => c.wordId))
  const words = await db.words.where('status').anyOf('learning', 'known').toArray()
  let learning = 0
  let recheck = 0
  for (const w of words) {
    if (withMeaning.has(w.id)) continue
    if (w.status === 'learning') {
      await ensureCards(w.id, now)
      learning++
    } else if (w.decision?.kind === 'known' && w.decision.check?.ok) {
      await ensureCards(w.id, now, Math.max(now.getTime(), w.decision.check.at + graduateDaysOf(w.id) * 86_400_000))
      recheck++
    }
  }
  return { learning, recheck }
}

export async function introduceWord(
  word: Word,
  opts: { now?: Date; asKnown?: boolean; checkInDays?: number; via?: Decision['via'] } = {},
): Promise<CardRow> {
  const now = opts.now ?? new Date()
  const sched = await schedulerPromise
  const rows = newCardRows(word.id, sched, now, opts.asKnown ? now.getTime() + (opts.checkInDays ?? 3) * 86_400_000 : undefined)
  await db.transaction('rw', db.cards, db.words, async () => {
    await db.cards.bulkPut(rows)
    const decision: Decision = { kind: opts.asKnown ? 'known' : 'learn', at: now.getTime(), via: opts.via ?? 'intro' }
    await db.words.update(
      word.id,
      // 알아요로 고른 단어는 오늘 새 단어 수에 세지 않는다 (introducedAt 을 지움)
      // 카드를 새로 만드니 「당분간 안 보기」 표시도 지운다 (12/27)
      { ...(opts.asKnown ? { status: 'known' as const, introducedAt: undefined } : { status: 'learning' as const, introducedAt: now.getTime() }), decision, snoozeUntil: undefined },
    )
  })
  return rows[0]
}

/**
 * 「고른 단어」에서 알아요 ↔ 외울게요로 바꾸기. 돌려주는 값 = 오늘 새 단어 수를 얼마나 고칠까 (1, 0, -1).
 * 이미 복습한 단어는 카드와 기록을 그대로 두고 상태만 바꾼다 (12/27: 카드를 새로 만들어, 몇 달 외운 단어도 「알아요로」 한 번에
 * 복습 일정이 사라졌다. 단어장의 「알아요」는 12/19 부터 카드를 그대로 뒀다, Duet T10).
 * - 알아요로: 복습은 지금 일정대로 이어진다. 오늘 처음 외우기로 한 단어는 예전처럼 사흘 뒤 확인으로 바꾼다
 *   (어제나 그 전에 복습한 기록이 있으면 처음이 아니다. 오늘 「외울게요로」 바꿨다가 되돌리는 단어가 이 경우다)
 * - 외울게요로: 기억 상태는 그대로 두고 뜻 카드를 오늘 복습으로 당긴다. 확인만 맞혀 멀리 보낸 카드(grad)는 처음부터 외운다
 */
export async function flipDecision(word: Word, to: Decision['kind'], now = new Date(), via: Decision['via'] = 'list'): Promise<number> {
  const today = startOfToday(now)
  const newToday =
    (word.introducedAt ?? 0) >= today &&
    word.decision?.kind === 'learn' &&
    (await db.logs.where('cardId').equals(`${word.id}|meaning`).and((l) => l.at < today).count()) === 0
  const kept = await db.transaction('rw', db.cards, db.words, async () => {
    const card = await db.cards.get(`${word.id}|meaning`)
    if (!card || card.fsrs.reps === 0 || (to === 'known' ? newToday : !!card.grad)) return false
    if (to === 'learn' && (card.due > now.getTime() || card.unlocked !== 1)) await db.cards.put({ ...card, unlocked: 1, due: now.getTime(), fsrs: { ...reviveCard(card.fsrs), dueAt: now } })
    const decision: Decision = { kind: to, at: now.getTime(), via }
    // 외우기로 했으면 「당분간 안 보기」도 푼다: 오늘 복습에 나오는데 단어장에는 「까지 안 봐요」로 남았다 (12/27)
    await db.words.update(word.id, to === 'known' ? { status: 'known', decision } : { status: 'learning', introducedAt: word.introducedAt ?? now.getTime(), decision, snoozeUntil: undefined })
    return true
  })
  if (kept) return 0
  await introduceWord(word, to === 'known' ? { now, asKnown: true, checkInDays: 3, via } : { now, via })
  return to === 'learn' ? 1 : newToday ? -1 : 0
}

/**
 * 다른 뜻 카드: 대표 뜻 말고 모르는 뜻(다른 품사)을 따로 외운다. 「모름」을 누른 뜻만 만든다.
 * 있으면 지우고(복습한 적이 있으면 묻고), 없으면 만들어 바로 나오게 한다. 결과: 지금 외우는 중인가
 */
export async function toggleSenseCard(word: Word, sense: number): Promise<boolean> {
  const id = `${word.id}|sense${sense}`
  const old = await db.cards.get(id)
  if (old) {
    if (old.fsrs.reps > 0 && !(await ask({ title: '이 뜻을 그만 외울까요?', text: '이 뜻의 복습 기록을 지워요. 다른 뜻은 그대로예요.', yes: '그만 외우기', danger: true }))) return true
    await db.cards.delete(id)
    return false
  }
  // 전에 물어서 만들었다가 지운 뜻이면 그 기록을 지운다: 남아 있으면 「물어서 생긴 카드」로 보여 1단계에서 쉰다 (12/31, srs/depth.ts)
  if (askMade(word, sense)) {
    const k = senseKey(word.moreSenses![sense].ko)
    const left = (word.posAsk ?? []).filter((a) => a.k !== k)
    await db.words.update(word.id, { posAsk: left.length ? left : undefined })
  }
  const sched = await schedulerPromise
  const now = new Date()
  const fsrs = sched.newCard({ now })
  await db.cards.put({ id, wordId: word.id, skill: 'sense', sense, unlocked: 1, due: fsrs.dueAt.getTime(), fsrs })
  return true
}

/**
 * 「다른 뜻」 카드를 만든다, 이미 있으면 그대로 둔다 (12/23 다른 품사 한 번 묻기, srs/posAsk.ts).
 * due: 처음 낼 때. 방금 답을 본 뜻이면 내일로 준다
 */
export async function addSenseCard(word: Word, sense: number, due?: number): Promise<void> {
  const id = `${word.id}|sense${sense}`
  if (await db.cards.get(id)) return
  const sched = await schedulerPromise
  const now = new Date()
  const fsrs = sched.newCard({ now })
  const at = due ?? fsrs.dueAt.getTime()
  await db.cards.put({ id, wordId: word.id, skill: 'sense', sense, unlocked: 1, due: at, fsrs: { ...fsrs, dueAt: new Date(at) } })
}

/**
 * 빈칸(철자) 카드를 「맞는 철자 고르기」로 낼까: 한 번 맞힐 때까지는 고르기, 그다음부터 직접 쓰기.
 * 처음에 틀리면 안정도가 1일 아래로 남는데, 고르기로 맞혀도 「겨우」라 1일을 못 넘어 다음 날에도 고르기가 나왔다.
 * 그래서 맞힌 적이 있는지를 카드에 적어(spelled) 그것으로 가른다 (12/27)
 */
export const askByChoice = (c: Pick<CardRow, 'fsrs' | 'spelled'>): boolean => !c.spelled && (c.fsrs.reps === 0 || (c.fsrs.lapses === 0 && c.fsrs.stability < 1))

export interface ReviewOutcome {
  card: CardRow
  /** 같은 세션 안에 다시 나와야 하면 그 시각(ms) */
  againAt: number | null
  unlockedNow: boolean
  leech: boolean
  /** 자꾸 잊는 단어라 빈칸·듣기 카드를 잠시 쉬게 했나 (12/9) */
  pausedSkills: boolean
}

export async function applyReview(
  card: CardRow,
  grade: Grade,
  correct: boolean,
  ms: number,
  now = new Date(),
  confidence?: number,
  hint?: boolean,
  typed?: string,
  /** 답 기록에 더 남길 것 (12/9 D6): 낸 꼴·보여 준 예문·판 번호 */
  meta: Pick<LogRow, 'fmt' | 'ex' | 'sess' | 'pic' | 'win' | 'turned'> = {},
): Promise<ReviewOutcome> {
  // 화면이 쥔 카드보다 더 복습한 카드가 저장돼 있으면 그것에서 이어 간다 (12/27: 앱 창과 탭을 함께 열어 두면, 나중에 답한 창의 옛 카드가 먼저 한 복습을 지웠다)
  const saved = await db.cards.get(card.id)
  if (saved && saved.fsrs.reps > card.fsrs.reps) card = saved
  // 답을 보다가 「그만 외우기」로 지운 「다른 뜻」 카드는 다시 만들지 않는다 (12/28: 채점하면 되살아나 복습에 계속 나왔다)
  if (!saved && card.skill === 'sense') return { card, againAt: null, unlockedNow: false, leech: false, pausedSkills: false }
  // 복습일이 오늘 이전이었으면 「재도전」 (복습 주기를 지나침)
  const dayStart = new Date(now)
  dayStart.setHours(0, 0, 0, 0)
  const overdue = card.due < dayStart.getTime()
  // 카드 종류마다 목표 기억률이 다르다 (뜻 0.9 · 철자·듣기 0.8, scheduler.ts)
  // 12/11: 빈칸·듣기 21일 상한은 뺐다 — 시험 전 3주 당기기는 고를 때(selectDue) 한다 (3차 결정 ②)
  const sched = await schedulerFor(card.skill)
  // 목표 수준 외래어는 「원래 앎」이어도 철자·듣기를 연다 — 설정은 트랜잭션 밖에서 읽는다 (graduate.ts)
  const goal = card.skill === 'meaning' ? await goalLevels() : []
  const before = reviveCard(card.fsrs)
  // 답하기 직전 예측 기억률·안정도 (처음 보는 카드는 남기지 않음)
  const known = before.reps > 0 && !!before.lastReviewAt
  const pre = known ? { r: Math.round(recallAt(sched, before, now) * 1000) / 1000, s: Math.round(before.stability * 100) / 100 } : {}
  // 첫 답은 빨라도 「알았음」까지만 (12/10 P1, 사용자 결정 ①) — 뒤에서 쓰는 grade 도 낮춘 값
  const raw = grade
  grade = capFirstGrade(card.skill, before.reps, grade)
  const res = reviewCard(sched, before, grade, now)
  let next: CardRow = { ...card, fsrs: res.card, due: res.card.dueAt.getTime() }
  let unlockedNow = false
  let pausedSkills = false

  await db.transaction('rw', db.cards, db.logs, db.words, async () => {
    const w = card.skill === 'meaning' ? await db.words.get(card.wordId) : undefined
    // 「알아요」로 뺀 단어를 확인에서 맞힘 → 졸업: 다음 확인은 33일 뒤 (12/9 B3, srs/graduate.ts)
    // 12/10 결정 ⑩: 「알았음」 이상이고 힌트 없이 맞힌 확인만 졸업 (「겨우」·힌트·4지선다 찍기는 FSRS 그대로)
    // 3차 A4 (12/10): 조건을 「아직 확인 기록 없음」 대신 「아직 졸업 안 함(grad·recheck 없음) + 확인에서 틀린 적 없음」으로.
    // 예전엔 「겨우」·확인 퀴즈(4지선다 = 겨우)로 통과하면 확인 기록이 남아, 그 뒤 「알았음」으로 맞혀도 졸업하지 못했다
    if (w?.decision?.kind === 'known' && w.status === 'known' && !card.grad && !w.decision.recheck && w.decision.check?.ok !== false && grade >= Rating.Good && !hint)
      next = graduateCard(next, now)
    // 졸업한 카드를 재확인에서 틀리면: 졸업이 올려 둔 안정도(33일)를 버리고 처음 틀린 카드처럼 다시 (12/10 결정 ⑩ —
    // 예전엔 안정도 5.4쯤이 남아 다음 답 한 번에 「아는 단어」로 돌아갔다)
    else if (card.grad && grade === Rating.Again) {
      const fresh = sched.review({ card: sched.newCard({ now, cardId: card.id }), grade: Rating.Again, now }).card
      const { grad: _g, ...rest } = next
      next = { ...rest, fsrs: { ...fresh, lapses: before.lapses + 1 }, due: fresh.dueAt.getTime() }
    }
    // 재확인을 통과하면 졸업 표시를 지운다 (3차 B1): 그 뒤 안정도는 실제 기억에 근거한 값이라, 나중에 틀려도 FSRS 의 보통 「잊음」으로
    else if (card.grad) {
      const { grad: _g, ...rest } = next
      next = rest
    }
    // 그림으로 묻기 (12/11): 한글 뜻을 잇달아 열어 본 횟수 — 2번이면 이 카드는 다시 한글 뜻으로 낸다 (srs/picture.ts)
    const peek = nextPicPeek(card.picPeek, meta.pic, correct)
    if (peek !== card.picPeek) next = { ...next, picPeek: peek }
    if (card.skill === 'spelling' && correct) next = { ...next, spelled: 1 }
    await db.cards.put(next)
    await db.logs.add({ cardId: card.id, wordId: card.wordId, skill: card.skill, at: now.getTime(), rating: grade, correct, ms: Math.round(ms), confidence, ...(hint ? { hint } : {}), ...(overdue ? { overdue } : {}), ...(!correct && typed ? { typed } : {}), ...pre, ...meta, ...(raw !== grade ? { capped: true } : {}) })
    // 「알아요」로 뺀 단어: 뜻 카드 첫 복습이 곧 「진짜 아는지」 확인 → 결과를 남기고, 틀리면 다시 배우는 단어로
    if (w) {
      const patch: Partial<Word> = {}
      if (w.decision?.kind === 'known' && !w.decision.check) patch.decision = { ...w.decision, check: { at: now.getTime(), ok: grade !== Rating.Again } }
      // 졸업 전이라도 확인을 통과한 뒤 틀렸으면 적는다 (12/28: 안 적어서 「오늘 새 단어」로 세어 그만큼 새 단어가 안 나왔다)
      else if ((card.grad || (grade === Rating.Again && w.status === 'known')) && w.decision) patch.decision = { ...w.decision, recheck: { at: now.getTime(), ok: grade !== Rating.Again } }
      if (grade === Rating.Again && w.status === 'known') Object.assign(patch, { status: 'learning', introducedAt: now.getTime() })
      if (Object.keys(patch).length) await db.words.update(w.id, patch)
    }
    // 다른 품사 뜻의 카드가 자리 잡으면 「아는 뜻」으로 적는다 (12/23, srs/pos.ts): 그때부터 빈칸 문장에 그 뜻 예문도 섞어 낸다
    if (card.skill === 'sense' && correct && next.fsrs.stability >= UNLOCK_STABILITY) {
      const sw = await db.words.get(card.wordId)
      const s = sw?.moreSenses?.[card.sense ?? -1]
      if (sw && s?.pos && s.pos !== sw.pos && !sw.posAsk?.some((a) => a.k === senseKey(s.ko) && a.ok))
        await db.words.update(sw.id, { posAsk: withPosLearned(sw, senseKey(s.ko), now.getTime()) })
    }
    // 철자·듣기 카드 열기 — 「원래 앎」 단어는 열지 않는다 (12/9 B3 사용자 결정). 확인에서 틀려 배우는 단어가 되면 그 뒤에 연다.
    // 목표 수준 외래어는 「원래 앎」이어도 연다 (12/9 사용자 결정, 확인을 맞혀 졸업하면 안정도 33일이라 바로 열림)
    if (card.skill === 'meaning' && !keepsSkillsLocked(w, goal) && next.fsrs.stability >= UNLOCK_STABILITY) {
      const locked = await db.cards.where('wordId').equals(card.wordId).and((c) => c.unlocked === 0).toArray()
      // 쉬게 한 카드(P5)는 잊은 날 뒤 「다른 날」 뜻을 맞혀야 연다 (12/10: 오래 기억하던 단어는 잊은 직후에도 안정도가 4일을 넘어 다음 답에 바로 열렸다)
      const ready = locked.filter((c) => !c.pausedAt || (grade !== Rating.Again && startOfToday(now) > startOfToday(new Date(c.pausedAt))))
      if (ready.length) {
        // 잠금을 푼 카드는 내일부터 낸다 (오늘 뜻 카드를 봤으니 형제 카드는 미룸).
        // 복습한 적 있는 카드는 원래 복습일이 더 뒤면 그대로 (12/10 P5: 쉬게 하려던 카드가 오히려 내일로 당겨지던 것)
        const tomorrow = startOfDayOffset(1, now)
        await db.cards.bulkPut(
          ready.map(({ pausedAt: _p, ...c }) => ({ ...c, unlocked: 1 as const, due: c.fsrs.reps > 0 ? Math.max(tomorrow, reviveCard(c.fsrs).dueAt.getTime()) : tomorrow })),
        )
        unlockedNow = true
      }
    }
    // 자꾸 잊는 단어 (12/9, 인계 문서 4장): 뜻을 자꾸 잊으면 뜻이 다시 자리 잡을 때까지 빈칸·듣기를 쉰다.
    // 뜻을 모르는 채로 철자·듣기를 돌리면 헛돈다. 12/10 P5: 기준은 평생 누적 대신 최근 30일에 뜻을 잊은 날 수(이번 포함)가 LEECH_LAPSES 이상.
    // 쉬게 한 카드에 잊은 시각(pausedAt)을 남기고, 다시 여는 건 위의 「열기」가 맡는다
    if (card.skill === 'meaning' && grade === Rating.Again) {
      const since = now.getTime() - 30 * 86_400_000
      const missDays = new Set(
        (await db.logs.where('cardId').equals(card.id).toArray()).filter((l) => l.at >= since && l.rating === Rating.Again && typeof l.r === 'number').map((l) => startOfToday(new Date(l.at))),
      )
      if (missDays.size >= LEECH_LAPSES) {
        const open = await db.cards.where('wordId').equals(card.wordId).and((c) => c.unlocked === 1 && (c.skill === 'spelling' || c.skill === 'listening')).toArray()
        if (open.length) {
          await db.cards.bulkPut(open.map((c) => ({ ...c, unlocked: 0 as const, pausedAt: now.getTime() })))
          pausedSkills = true
        }
      }
    }
  })

  const soon = next.due - now.getTime() <= 20 * 60_000
  // 「자꾸 도망가는 단어」 상자는 틀린 답일 때만 (12/10: 맞힌 답에도 매번 뜨던 것)
  return { card: next, againAt: soon ? next.due : null, unlockedNow, leech: grade === Rating.Again && next.fsrs.lapses >= LEECH_LAPSES, pausedSkills }
}

/**
 * 뜻은 알았는데 철자만 틀림 (단어 채우기 복습, 12/7): 뜻 카드 대신 철자(빈칸) 카드에 「몰랐음」을 남긴다.
 * 철자 카드가 아직 잠겨 있으면 잠금을 풀어 내일부터 낸다. 뜻을 아는 게 먼저라 뜻 카드는 깎지 않는다.
 * 12/10 S2: 철자 약점을 직접 보였으니 「원래 앎」 잠금·안정도 4일·쉬기와 상관없이 연다(1차 결정). 대신 표시(openedBy)를 남겨
 * 옮기기(graduate.ts)가 「원래 앎 + 열림 + 복습 0번」이라고 백업을 되돌릴 때마다 도로 잠그지 않게 한다.
 * 「당분간 안 보기」로 미룬 단어면 기억만 고치고 그날까지는 복습에 내지 않는다 (12/27).
 */
export async function missSpelling(wordId: string, typed?: string, now = new Date(), meta: Pick<LogRow, 'fmt' | 'ex' | 'sess'> = { fmt: 'split' }): Promise<void> {
  const c = await db.cards.get(`${wordId}|spelling`)
  if (!c) return
  const w = await db.words.get(wordId)
  const until = isSnoozed(w, now.getTime()) ? w!.snoozeUntil! : 0
  if (c.unlocked === 1) {
    const { card } = await applyReview({ ...c, fsrs: reviveCard(c.fsrs) }, Rating.Again, false, 0, now, undefined, undefined, typed, meta)
    if (card.due < until) await db.cards.update(card.id, { due: until })
  } else await db.cards.put({ ...c, unlocked: 1, due: Math.max(until, startOfDayOffset(1, now)), openedBy: 'miss', pausedAt: undefined })
}

/* ---------------- 되돌리기 (Anki 의 Undo) ---------------- */

export interface UndoSnapshot {
  wordId: string
  word: Word | undefined
  cards: CardRow[]
  maxLogId: number
}

/** 채점 직전 그 단어의 상태(단어·카드 3장)와 마지막 기록 번호를 저장해 둔다 */
export async function takeSnapshot(wordId: string): Promise<UndoSnapshot> {
  const [word, cards, last] = await Promise.all([
    db.words.get(wordId),
    db.cards.where('wordId').equals(wordId).toArray(),
    db.logs.orderBy('id').last(),
  ])
  return { wordId, word, cards, maxLogId: last?.id ?? 0 }
}

/** 스냅샷으로 되돌린다: 그 뒤에 생긴 카드 변화와 기록을 지운다 */
export async function restoreSnapshot(s: UndoSnapshot): Promise<void> {
  await db.transaction('rw', db.words, db.cards, db.logs, async () => {
    // 답 화면에서 적은 내 메모는 답이 아니라 남긴다 (12/24 QA J3: 되돌리거나 판을 취소하면 적은 메모가 사라졌다)
    const cur = s.word ? await db.words.get(s.wordId) : undefined
    await db.cards.where('wordId').equals(s.wordId).delete()
    if (s.cards.length) await db.cards.bulkPut(s.cards)
    if (s.word) {
      const next = { ...s.word }
      if (cur?.mnemonic) next.mnemonic = cur.mnemonic
      else if (cur) delete next.mnemonic
      await db.words.put(next)
    }
    await db.logs.where('id').above(s.maxLogId).and((l) => l.wordId === s.wordId).delete()
  })
}
