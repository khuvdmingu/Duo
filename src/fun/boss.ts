import { db, getKV, setKV } from '@/db/db'
import type { CardRow, QuizMode, Word } from '@/data/types'
import { groupByWord, recentMistakes, type WordMiss } from '@/srs/mistakes'
import { addDays, dayKey } from '@/srs/streak'
import { heldBy } from '@/srs/quizMode'
import type { QueueItem } from '@/srs/session'

/*
 * 도파민 모드 「발목 잡은 단어 보스전」 (12/23). 근거: 리서치/Duo-재미UX/근거검증-2026-12-23.md
 * - 여러 날에 걸쳐 자꾸 틀린 단어 하나가 보스가 된다. 체력은 셋, 하루에 한 칸만 깎인다
 *   → 며칠에 나눠 다시 맞히는 것이 한 번에 몰아서보다 훨씬 오래 남는다 (Rawson 2018, d = 1.52~4.19)
 * - 붙을 때마다 다른 문장, 다른 방식으로 묻는다 (바뀐 문장으로 떠올리기, PNAS 2024)
 * - 오늘 복습에 그 단어가 있으면 그 카드가 곧 보스전이다 (채점도 그대로). 없으면 채점 없는 한 문제를 더 낸다
 *   오늘 이미 본 단어면 붙지 않는다: 방금 본 답을 맞히는 건 쉬워서 체력을 깎을 자격이 없다
 * - 틀려도 체력이 차오르지 않고, 며칠 쉬어도 그대로 기다린다 (재촉과 벌 없음)
 */
export const BOSS_HP = 3
/** 몇 장 풀고 나서 나타나나 (몸이 풀린 뒤) */
export const BOSS_AFTER = 10
/** 한 번 잡은 단어는 이만큼 지나야 다시 보스가 될 수 있다 */
const REST_DAYS = 30

export interface BossState {
  id: string
  hp: number
  /** 마지막으로 붙은 날 */
  last?: string
  /** 붙은 횟수 (문장을 매번 바꾸려고) */
  tries: number
}
export interface BossWin {
  id: string
  lemma: string
  day: string
  tries: number
}
/** 되돌리기와 「저장하지 않고 나가기」에 쓰는 보관본 */
export interface BossSnap {
  boss: BossState | null
  wins: BossWin[]
}
export interface BossFight {
  word: Word
  state: BossState
  /** 최근 두 달 동안 틀린 횟수 */
  misses: number
  snap: BossSnap
  /** 오늘 복습에 없어서 따로 내는 문제 */
  extra: QueueItem | null
  /** 이번 판에 이미 나타났다 */
  met: boolean
}

/** 보스 고르기: 세 번 넘게, 이틀 넘게 틀렸고 아직 못 고친 단어. 확신하고 틀린 단어가 먼저, 그다음 여러 날 틀린 단어 */
export function pickBoss(misses: readonly WordMiss[], betMiss: Record<string, number>, wins: readonly BossWin[], today = new Date()): WordMiss | null {
  const rested = dayKey(addDays(today, -REST_DAYS))
  const resting = new Set(wins.filter((w) => w.day > rested).map((w) => w.id))
  const sure = (m: WordMiss) => (m.word.id in betMiss ? 1 : 0)
  return (
    misses
      .filter((m) => m.word.status === 'learning' && !!m.word.ko && !m.fixed && m.n >= 3 && m.days >= 2 && !resting.has(m.word.id))
      .sort((a, b) => sure(b) - sure(a) || b.days - a.days || b.n - a.n || b.last - a.last)[0] ?? null
  )
}

export function strike(s: BossState, ok: boolean, today: string): { next: BossState; won: boolean } {
  if (s.last === today) return { next: s, won: false }
  const hp = Math.max(0, s.hp - (ok ? 1 : 0))
  return { next: { ...s, hp, last: today, tries: s.tries + 1 }, won: hp === 0 }
}

/** 체력이 줄수록 어려워진다: 뜻 → 빈칸에 쓰기 → 듣고 쓰기 */
export function bossSkill(hp: number, o: { quiz: QuizMode; silent: boolean; sentence: boolean }): 'meaning' | 'spelling' | 'listening' {
  if (o.quiz === 'card' || hp >= BOSS_HP) return 'meaning'
  if (hp === 1 && !o.silent) return 'listening'
  return o.sentence ? 'spelling' : 'meaning'
}

/** 채점 없는 보스 문제 한 장. 기록과 복습 날짜를 건드리지 않게 이름(id)도 따로 */
export function bossItem(word: Word, base: CardRow, state: BossState, skill: 'meaning' | 'spelling' | 'listening'): QueueItem {
  // reps 가 예문 차례를 정한다 → 붙을 때마다 다른 문장. lapses 1 은 「맞는 철자 고르기」를 건너뛰고 바로 쓰게
  const fsrs = { ...base.fsrs, reps: base.fsrs.reps + state.tries + 1, lapses: Math.max(1, base.fsrs.lapses) }
  return { kind: 'review', card: { ...base, id: `${word.id}|boss`, skill, sense: undefined, fsrs }, word, notBefore: 0, practice: true }
}

/** 판을 시작할 때: 오늘 붙을 보스. 없으면 null */
export async function loadBoss(queue: readonly QueueItem[], o: { quiz: QuizMode; silent: boolean; quick: boolean; hasSentence: (w: Word) => boolean }, now = new Date()): Promise<BossFight | null> {
  const today = dayKey(now)
  const wins = await getKV<BossWin[]>('bossWins', [])
  let state = await getKV<BossState | null>('boss', null)
  if (state?.last === today || wins.at(-1)?.day === today) return null
  const misses = groupByWord(await recentMistakes(60, now.getTime()))
  let word = state ? await db.words.get(state.id) : undefined
  // 그사이 단어를 빼거나 「알아요」로 바꿨으면 새 보스
  if (!word || word.status !== 'learning') {
    const m = pickBoss(misses, await getKV<Record<string, number>>('betMiss', {}), wins, now)
    if (!m) return null
    word = m.word
    state = { id: m.word.id, hp: BOSS_HP, tries: 0 }
    await setKV('boss', state)
  }
  const st = state!
  const id = word.id
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  if (await db.logs.where('wordId').equals(id).filter((l) => l.at >= start.getTime()).count()) return null
  // 보스가 될 수 있는 카드: 지금 미뤄 둔 종류(소리 끔의 듣기, 「카드만」의 빈칸과 듣기)와 「다른 뜻」 카드는 보스가 못 된다
  // (12/24 QA: 그런 카드만 줄 서 있어도 「오늘 복습에 있다」고 쳐서, 따로 내는 문제도 없이 그날 보스가 나타나지 않았다)
  const usable = (c: Pick<CardRow, 'skill'>) => c.skill !== 'sense' && !heldBy(o.quiz, c.skill, o.silent)
  const queued = queue.some((q) => q.kind === 'review' && q.card.wordId === id && usable(q.card))
  let extra: QueueItem | null = null
  if (!queued) {
    // 「1분 퀴즈」는 10장만 하기로 한 판이라 한 장을 더 얹지 않는다
    if (o.quick) return null
    const cards = await db.cards.where('wordId').equals(id).toArray()
    const base = cards.find((c) => c.skill === 'meaning')
    if (!base) return null
    // 오늘 복습일이 된 카드가 이번 판 몫에 못 들었으면(복습 상한) 따로 내지 않고 그 카드가 오는 판을 기다린다
    // (12/24 QA: 채점 없는 문제로 답을 보여 준 뒤, 같은 날 다음 판에서 그 카드를 방금 본 채로 채점하게 되었다)
    if (cards.some((c) => c.unlocked === 1 && usable(c) && c.due <= now.getTime())) return null
    extra = bossItem(word, base, st, bossSkill(st.hp, { quiz: o.quiz, silent: o.silent, sentence: o.hasSentence(word) }))
  }
  return { word, state: st, misses: misses.find((m) => m.word.id === id)?.n ?? 0, snap: { boss: st, wins }, extra, met: false }
}

export async function saveStrike(f: BossFight, next: BossState, won: boolean) {
  if (won) await setKV('bossWins', [...f.snap.wins, { id: next.id, lemma: f.word.lemma, day: next.last!, tries: next.tries }])
  await setKV('boss', won ? null : next)
}
/** 「오늘은 피하기」: 오늘은 다시 나타나지 않는다 (「다음 판 고르기」로 바로 한 판 더 할 때) */
export async function skipBoss(f: BossFight, now = new Date()) {
  await setKV('boss', { ...f.state, last: dayKey(now) })
}
export async function restoreBoss(s: BossSnap) {
  await setKV('boss', s.boss)
  await setKV('bossWins', s.wins)
}
