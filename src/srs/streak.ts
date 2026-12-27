import { db, getKV, setKV } from '@/db/db'
import { labOn } from '@/fun/lab'

/*
 * 리텐션 기록: 하루 기록, 연속 학습일(스트릭), 최고 기록.
 * "그날 끝냄" = 그날 학습 대기열을 끝까지 비움.
 */
export interface DayRec {
  cards: number
  correct: number
  newWords: number
  done: boolean
  /** 실험실 「연속 기록 다시 짜기」(12/8): 다음 날 30장으로 되살린 날 · 쉬는 날 카드로 막은 날 */
  repaired?: boolean
  frozen?: boolean
  /** 비행기로 날짜가 건너뛰어 폰에는 없던 것이나 마찬가지인 날 (12/27, keepTravelDay) */
  travel?: boolean
}

/** 실험실 「연속 기록 다시 짜기」: 이만큼 풀면 그날 연속이 이어진다 */
export const KEEP_CARDS = 10

/**
 * 연속 학습에 드는 날. 기본은 그날 학습을 끝까지 한 날(done).
 * 실험실을 켜면 카드 10장만 풀어도 들고, 되살린 날·쉬는 날 카드로 막은 날도 든다
 */
export function keptDay(r: DayRec | undefined): boolean {
  if (!r) return false
  if (r.done || r.travel) return true
  return labOn('streak') && (r.cards >= KEEP_CARDS || !!r.repaired || !!r.frozen)
}

export type DayMap = Record<string, DayRec>

export function dayKey(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export async function getDays(): Promise<DayMap> {
  return getKV<DayMap>('days', {})
}

const EMPTY: DayRec = { cards: 0, correct: 0, newWords: 0, done: false }

/** 하루 기록 읽고 고쳐 쓰기를 한 거래로 (12/27: 두 창에서 함께 풀면 나중에 쓴 쪽이 먼저 쓴 쪽의 수를 지웠다) */
export function updateDays(fn: (days: DayMap) => void): Promise<DayMap> {
  return db.transaction('rw', db.kv, async () => {
    const days = await getDays()
    fn(days)
    await setKV('days', days)
    return days
  })
}
const updateDay = (at: number, fn: (r: DayRec) => DayRec) =>
  updateDays((days) => {
    const k = dayKey(new Date(at))
    days[k] = fn(days[k] ?? EMPTY)
  })

export function recordAnswer(correct: boolean) {
  return updateDay(Date.now(), (r) => ({ ...r, cards: r.cards + 1, correct: r.correct + (correct ? 1 : 0) }))
}

/** at = 그 답을 한 때 (자정을 넘겨 되돌리면 새날이 아니라 답한 날에서 뺀다) */
export function unrecordAnswer(correct: boolean, at = Date.now()) {
  return updateDay(at, (r) => ({ ...r, cards: Math.max(0, r.cards - 1), correct: Math.max(0, r.correct - (correct ? 1 : 0)) }))
}

export function unrecordNewWord(at = Date.now()) {
  return updateDay(at, (r) => ({ ...r, newWords: Math.max(0, r.newWords - 1) }))
}

/**
 * 저장하지 않고 나가기: 이번 판에 센 카드·새 단어를 오늘 기록에서 뺀다.
 * from = 이번 판의 첫 답을 한 때. 자정을 넘긴 판이면 오늘 것부터 빼고, 남은 수는 시작한 날에서 뺀다
 */
export function unrecordSession(s: { cards: number; correct: number; newWords: number }, from = Date.now()) {
  return updateDays((days) => {
    const left = { cards: s.cards, correct: s.correct, newWords: s.newWords }
    for (const k of new Set([dayKey(), dayKey(new Date(from))])) {
      const r = { ...(days[k] ?? EMPTY) }
      for (const f of ['cards', 'correct', 'newWords'] as const) {
        const n = Math.min(r[f], left[f])
        r[f] -= n
        left[f] -= n
      }
      days[k] = r
    }
  })
}

export function recordNewWord() {
  return updateDay(Date.now(), (r) => ({ ...r, newWords: r.newWords + 1 }))
}

/** 마지막으로 하루를 끝낸 때와 그때 폰의 시간대(분, getTimezoneOffset: 한국 -540, 로스앤젤레스 480) */
interface LastDone {
  at: number
  tz: number
}
/** 시간대가 동쪽으로 이만큼 넘게 바뀌었으면 긴 비행으로 본다 */
const TRAVEL_SHIFT_MIN = 5 * 60
/** 마지막 공부에서 이 안이면 실제로는 하루를 통째로 쉰 것이 아니다 (한곳에 있어도 이틀 이어 공부한 사이가 이만큼 벌어질 수 있다) */
const TRAVEL_GAP_MS = 48 * 3_600_000

/**
 * 비행기로 건너뛴 날 (12/27). 로스앤젤레스에서 1월 5일 밤에 공부하고 한국에 1월 7일 아침에 내리면, 17시간밖에 안 지났는데
 * 달력에서 1월 6일이 비어 연속 기록이 0이 됐다. 딱 하루가 비었고, 시간대가 동쪽으로 크게 바뀌었고, 48시간이 안 지났을 때만 돌려준다
 */
export function travelGap(days: DayMap, last: LastDone | null, now = new Date(), tz = now.getTimezoneOffset()): string | null {
  if (!last || last.at > now.getTime() || now.getTime() - last.at > TRAVEL_GAP_MS) return null
  if (last.tz - tz < TRAVEL_SHIFT_MIN) return null
  const gap = dayKey(addDays(now, -1))
  return !keptDay(days[gap]) && keptDay(days[dayKey(addDays(now, -2))]) ? gap : null
}

/** 건너뛴 날이 있으면 이어진 날로 적는다. 연속 기록을 읽기 전에(홈을 열 때, 한 판을 끝낼 때) 부른다 */
export async function keepTravelDay(now = new Date()): Promise<string | null> {
  const gap = travelGap(await getDays(), await getKV<LastDone | null>('lastDone', null), now)
  if (gap) await updateDays((days) => void (days[gap] = { ...(days[gap] ?? EMPTY), travel: true }))
  return gap
}

/** 판을 시작하고 이 안에 끝냈으면, 자정을 넘겼어도 시작한 날의 공부로 친다 */
const ROUND_MAX_MS = 3 * 3_600_000

/**
 * 한 판을 끝냄 = 오늘 끝냄. record = 이번에 최고 연속 기록을 넘었나 (12/22: 같은 날 두 번째 판, 예전 기록과 같을 때, 첫날에도 「최고 기록 경신!」이 떴다)
 * from = 이번 판의 첫 답을 한 때 (12/27): 밤 11시 50분에 시작해 자정을 넘겨 끝내면 어제는 끝낸 날이 아니게 되어 연속 기록이 1로 돌아갔다.
 * 그날 답한 것이 남아 있으면 시작한 날도 끝낸 날로 적는다. 켜 둔 채 잊었다가 다음 날 끝낸 판은 치지 않는다
 */
export async function markTodayDone(from?: number): Promise<{ streak: number; best: number; first: boolean; record: boolean; /** 끝낸 날 (자정을 넘겼으면 푼 날) */ day: string }> {
  const now = Date.now()
  const today = dayKey(new Date(now))
  const began = from !== undefined && from < now && now - from <= ROUND_MAX_MS ? dayKey(new Date(from)) : today
  await keepTravelDay(new Date(now))
  let first = false
  let day = today
  const days = await updateDays((d) => {
    // 자정 전에 다 풀고 끝 화면만 자정을 넘겼으면 푼 날만 끝낸 날이다 (12/28: 한 장도 안 푼 새날이 「오늘 완료」가 됐다)
    if (began !== today && studied(d[began]) && !studied(d[today])) day = began
    first = !d[day]?.done
    d[day] = { ...(d[day] ?? EMPTY), done: true }
    if (began !== today && studied(d[began])) d[began] = { ...d[began], done: true }
  })
  await setKV('lastDone', { at: now, tz: new Date(now).getTimezoneOffset() } satisfies LastDone)
  const s = streakOf(days)
  const old = await getKV<number>('bestStreak', 0)
  const best = Math.max(s, old)
  await setKV('bestStreak', best)
  return { streak: s, best, first, record: first && s > old && s >= 2, day }
}

/** 이만큼 쉬다 돌아오면 홈 친구들이 반긴다 (마지막 공부가 나흘 전 = 사흘을 통째로 쉼) */
export const AWAY_DAYS = 4
/** 그날 무엇이든 했나: 카드를 풀었거나 새 단어를 봤다 */
function studied(r: DayRec | undefined): boolean {
  return !!r && (r.cards > 0 || r.newWords > 0)
}
/**
 * 마지막으로 공부한 날이 며칠 전인가 (어제 = 1). 오늘 했거나 공부한 날이 아예 없으면 0, 두 달 넘게 쉬었으면 99.
 * 새 단어만 보고 나온 날도 공부한 날로 센다 (12/26 코덱스 검토: 첫날 새 단어만 보고 홈으로 오면 기록은 있는데 푼 카드가 0이라
 * 「오랜만」 인사가 나왔다. 저장하지 않고 나가 0만 남은 날도 같았다)
 */
export function awayDays(days: DayMap, today = new Date()): number {
  if (studied(days[dayKey(today)])) return 0
  if (!Object.values(days).some(studied)) return 0
  for (let i = 1; i <= 60; i++) if (studied(days[dayKey(addDays(today, -i))])) return i
  return 99
}

/** 오늘까지(오늘 안 했으면 어제까지) 이어진 연속 학습일 */
export function streakOf(days: DayMap, today = new Date()): number {
  let d = keptDay(days[dayKey(today)]) ? today : addDays(today, -1)
  let n = 0
  while (keptDay(days[dayKey(d)])) {
    n++
    d = addDays(d, -1)
  }
  return n
}
