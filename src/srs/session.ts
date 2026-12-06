import { db, getKV } from '@/db/db'
import { DEFAULT_SETTINGS, SKILLS, type CardRow, type Settings, type Skill, type Word } from '@/data/types'
import { startOfToday } from '@/lib/utils'
import { Rating, reviveCard, schedulerPromise, type Grade } from './scheduler'
import { dailyNewTarget } from './progress'

/*
 * 하루 학습 순서 (근거는 README 「학습 방식」 참고)
 * 1. 오늘 복습할 카드를 먼저 (잊기 직전에 떠올리는 게 기억에 가장 이득)
 * 2. 새 단어는 밀린 복습량에 맞춰 개수를 줄인다 (과부하 방지)
 * 3. 새 단어는 소개 → 몇 장 뒤에 바로 떠올리기 시험 (짧은 간격 인출)
 * 4. 기술(뜻·철자·듣기)과 단어를 섞어서 낸다 (섞어 풀기)
 */

export const LEECH_LAPSES = 4 // 이만큼 잊으면 "자꾸 틀리는 단어"
const UNLOCK_REPS = 2 // 뜻 카드를 이만큼 맞히고
const UNLOCK_STABILITY = 4 // 기억 안정도(일)가 이 이상이면 철자·듣기 카드를 연다
const MAX_REVIEWS = 300

export type QueueItem =
  | { kind: 'intro'; word: Word }
  | { kind: 'review'; card: CardRow; word: Word; notBefore: number }

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await getKV<Partial<Settings>>('settings', {})) }
}

/** 오늘 이미 소개한 새 단어 수 */
export async function introducedToday(): Promise<number> {
  return db.words.where('introducedAt').aboveOrEqual(startOfToday()).count()
}

export async function dueCount(now = Date.now()): Promise<number> {
  const seenToday = new Set((await db.logs.where('at').aboveOrEqual(startOfToday()).toArray()).map((l) => l.wordId))
  const due = await db.cards.where('due').belowOrEqual(now).and((c) => c.unlocked === 1).sortBy('due')
  return Math.min(MAX_REVIEWS, burySiblings(due, seenToday).length)
}

/**
 * 밀린 복습량에 따른 새 단어 수.
 * 복습이 하루 목표의 10배를 넘으면 새 단어를 줄이고, 15배를 넘으면 쉰다.
 */
export function newWordBudget(dailyNew: number, due: number, already: number): number {
  const left = Math.max(0, dailyNew - already)
  if (due > dailyNew * 15) return 0
  if (due > dailyNew * 10) return Math.min(left, Math.ceil(dailyNew / 2))
  return left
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
  if (a.root && a.root === b.root) return false
  const d = editDistance(a.lemma, b.lemma)
  return d <= 2 && Math.min(a.lemma.length, b.lemma.length) >= 4
}

export async function pickNewWords(n: number): Promise<Word[]> {
  if (n <= 0) return []
  const pool = await db.words.where('status').equals('new').sortBy('priority')
  const picked: Word[] = []
  for (const w of pool) {
    if (picked.length >= n) break
    if (!w.ko) continue // 뜻이 아직 없는 단어는 기다린다
    if (picked.some((p) => confusable(p, w))) continue
    picked.push(w)
  }
  return picked
}

function interleave(cards: CardRow[]): CardRow[] {
  const bySkill = new Map<Skill, CardRow[]>()
  for (const s of SKILLS) bySkill.set(s, [])
  for (const c of cards) bySkill.get(c.skill)!.push(c)
  const out: CardRow[] = []
  let added = true
  while (added) {
    added = false
    for (const s of SKILLS) {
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
 */
function burySiblings(cards: CardRow[], seenToday: Set<string>): CardRow[] {
  const out: CardRow[] = []
  const used = new Set<string>()
  for (const c of cards) {
    if (used.has(c.wordId)) continue
    // 오늘 이 단어의 다른 카드를 이미 봤다면 미룬다 (같은 카드의 재학습은 예외)
    if (seenToday.has(c.wordId) && c.fsrs.state !== 1 && c.fsrs.state !== 3) continue
    used.add(c.wordId)
    out.push(c)
  }
  return out
}

export async function buildQueue(now = Date.now()): Promise<QueueItem[]> {
  const settings = await getSettings()
  const seenToday = new Set((await db.logs.where('at').aboveOrEqual(startOfToday()).toArray()).map((l) => l.wordId))
  const allDue = await db.cards.where('due').belowOrEqual(now).and((c) => c.unlocked === 1).sortBy('due')
  const dueCards = burySiblings(allDue, seenToday).slice(0, MAX_REVIEWS)
  const words = new Map((await db.words.bulkGet([...new Set(dueCards.map((c) => c.wordId))])).filter(Boolean).map((w) => [w!.id, w!]))
  const reviews: QueueItem[] = interleave(dueCards)
    .filter((c) => words.has(c.wordId) && words.get(c.wordId)!.status !== 'suspended')
    .map((c) => ({ kind: 'review', card: { ...c, fsrs: reviveCard(c.fsrs) }, word: words.get(c.wordId)!, notBefore: 0 }))

  const { value: dailyNew } = await dailyNewTarget(settings)
  const budget = newWordBudget(dailyNew, dueCards.length, await introducedToday())
  const fresh = await pickNewWords(budget)

  // 새 단어를 복습 사이에 고르게 끼워 넣는다
  const queue: QueueItem[] = [...reviews]
  const gap = fresh.length ? Math.max(2, Math.floor(reviews.length / fresh.length)) : 0
  fresh.forEach((w, i) => {
    const pos = Math.min(queue.length, i * (gap + 1))
    queue.splice(pos, 0, { kind: 'intro', word: w })
  })
  return queue
}

/**
 * 새 단어를 처음 소개할 때 카드 3장을 만든다. 철자·듣기는 잠가 둔다.
 * asKnown: 빠른 거르기에서 "안다"고 답한 단어. 오늘 진도에 세지 않고,
 *          checkInDays 뒤에 뜻 카드로 한 번 검증한다(틀리면 다시 배우는 단어로).
 */
export async function introduceWord(
  word: Word,
  opts: { now?: Date; asKnown?: boolean; checkInDays?: number } = {},
): Promise<CardRow> {
  const now = opts.now ?? new Date()
  const sched = await schedulerPromise
  const rows: CardRow[] = SKILLS.map((skill) => {
    let fsrs = sched.newCard({ now })
    if (opts.asKnown && skill === 'meaning') {
      fsrs = { ...fsrs, dueAt: new Date(now.getTime() + (opts.checkInDays ?? 3) * 86_400_000) }
    }
    return {
      id: `${word.id}|${skill}`,
      wordId: word.id,
      skill,
      unlocked: skill === 'meaning' ? 1 : 0,
      due: fsrs.dueAt.getTime(),
      fsrs,
    }
  })
  await db.transaction('rw', db.cards, db.words, async () => {
    await db.cards.bulkPut(rows)
    await db.words.update(
      word.id,
      opts.asKnown ? { status: 'known' } : { status: 'learning', introducedAt: now.getTime() },
    )
  })
  return rows[0]
}

export interface ReviewOutcome {
  card: CardRow
  /** 같은 세션 안에 다시 나와야 하면 그 시각(ms) */
  againAt: number | null
  unlockedNow: boolean
  leech: boolean
}

export async function applyReview(
  card: CardRow,
  grade: Grade,
  correct: boolean,
  ms: number,
  now = new Date(),
  confidence?: number,
): Promise<ReviewOutcome> {
  const sched = await schedulerPromise
  const res = sched.review({ card: reviveCard(card.fsrs), grade, now })
  const next: CardRow = { ...card, fsrs: res.card, due: res.card.dueAt.getTime() }
  let unlockedNow = false

  await db.transaction('rw', db.cards, db.logs, db.words, async () => {
    await db.cards.put(next)
    await db.logs.add({ cardId: card.id, wordId: card.wordId, skill: card.skill, at: now.getTime(), rating: grade, correct, ms, confidence })
    // 거르기에서 "안다"고 한 단어가 검증에서 틀리면 다시 배우는 단어로 돌린다
    if (card.skill === 'meaning' && grade === Rating.Again) {
      const w = await db.words.get(card.wordId)
      if (w?.status === 'known') await db.words.update(w.id, { status: 'learning', introducedAt: now.getTime() })
    }
    if (card.skill === 'meaning' && next.fsrs.reps >= UNLOCK_REPS && next.fsrs.stability >= UNLOCK_STABILITY) {
      const locked = await db.cards.where('wordId').equals(card.wordId).and((c) => c.unlocked === 0).toArray()
      if (locked.length) {
        // 잠금을 푼 카드는 내일부터 낸다 (오늘 뜻 카드를 봤으니 형제 카드는 미룸)
        const tomorrow = startOfToday(now) + 86_400_000
        await db.cards.bulkPut(locked.map((c) => ({ ...c, unlocked: 1 as const, due: tomorrow })))
        unlockedNow = true
      }
    }
  })

  const soon = next.due - now.getTime() <= 20 * 60_000
  return { card: next, againAt: soon ? next.due : null, unlockedNow, leech: next.fsrs.lapses >= LEECH_LAPSES }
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
    await db.cards.where('wordId').equals(s.wordId).delete()
    if (s.cards.length) await db.cards.bulkPut(s.cards)
    if (s.word) await db.words.put(s.word)
    await db.logs.where('id').above(s.maxLogId).and((l) => l.wordId === s.wordId).delete()
  })
}
