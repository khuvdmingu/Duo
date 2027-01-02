import { allWords, db, getKV, setKV } from '@/db/db'
import { DEFAULT_SETTINGS, type CardRow, type Settings, type Word } from '@/data/types'
import { plainExample } from '@/data/load'
import { acceptAlts, formsOf } from '@/lib/wordForms'
import { startOfDayOffset, startOfToday } from '@/lib/utils'
import { restingSense } from '@/srs/depth'
import { acceptTyped, normalize } from '@/srs/grading'
import { addDays, dayKey } from '@/srs/streak'
import type { BossState } from './boss'

/*
 * 도파민 모드 「하루 한 단어」 (12/24). 근거: 리서치/Duo-재미UX/근거검증-2026-12-23.md
 * - 배우고 있는 단어 하나를 단서만 보고 떠올려 쓴다. 단서는 영어 풀이부터, 틀릴 때마다 하나씩 더 열린다
 *   → 뜻에서 철자를 꺼내는 인출 연습. 배운 단어와 상관없는 궁금증 퀴즈는 학습에 도움이 안 돼서(Keller 2024) 꼭 배우는 단어로만 낸다
 * - 채점하지 않는다. 오늘과 내일 복습할 단어, 오늘 이미 본 단어, 보스전 단어는 피해서 진짜 복습의 답을 미리 보여 주지 않는다
 * - 하루에 하나뿐. 놓쳐도 잃는 것이 없고 연속 기록도 세지 않는다
 */
export const TRIES = 6
export const BLANK = '____'
const PAST_MAX = 400
/** 최근에 낸 단어는 이만큼 지나야 다시 낸다 */
const REST = 60

export interface RiddleState {
  day: string
  id: string
  /** 쓴 말. 빈 글자는 「단서 하나 더」 */
  guesses: string[]
  end?: 'solved' | 'missed'
}
export interface RiddlePast {
  id: string
  day: string
  /** 맞힐 때까지 연 단서 수 */
  clues: number
  solved: boolean
}
export interface Clue {
  label: string
  en?: string
  ko?: string
}
export type Mark = 'hit' | 'near' | 'none'

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const formRe = (w: Word) => new RegExp(`\\b(?:${[...new Set([w.lemma.toLowerCase(), ...formsOf(w)])].sort((a, b) => b.length - a.length).map(esc).join('|')})\\b`, 'gi')
/** 이 단어의 다른 꼴까지 빈칸으로 */
export const hideWord = (text: string, w: Word) => plainExample(text.replace(/\[.+?\]/g, BLANK)).replace(formRe(w), BLANK)

const example = (w: Word) => w.examples.find((e) => !(e.s ?? 0) && /\[.+?\]/.test(e.en))

/** 흔한 말이라 답의 한 토막으로 읽히지 않는 것 (reliable: 「able to be trusted」, cover: 「goes over」) */
const PLAIN = new Set(['able', 'over'])
/**
 * 풀이의 낱말이 답의 앞이나 뒤 토막인지 (12/29). battlefield: 「a place where a battle ...」, novelist: 「a person who writes novels」.
 * 앞 다섯 글자가 같은 말(destruction: 「destroying」)도 답을 말해 준다. 단어 3,300개 가운데 75개가 여기에 걸린다.
 * 새로 고를 때만 본다: riddleable 에 넣으면 앱을 올린 날 풀던 문제가 다른 단어로 바뀐다
 */
export const partInDef = ({ lemma, def = '' }: Pick<Word, 'lemma' | 'def'>) =>
  (def.toLowerCase().match(/[a-z]{4,}/g) ?? []).some((t) => {
    const s = t.replace(/(?:ies|es|s|ing|ed)$/, '')
    if (PLAIN.has(t)) return false
    return (s.length >= 4 && (lemma.startsWith(s) || lemma.endsWith(s))) || (lemma.length >= 6 && t.slice(0, 5) === lemma.slice(0, 5))
  })

/** 수수께끼로 낼 수 있는 단어: 한 낱말, 4~12글자, 영어 풀이와 예문이 있고, 풀이에 답이 들어 있지 않다 */
export function riddleable(w: Word): boolean {
  if (!/^[a-z]{4,12}$/.test(w.lemma) || !w.ko || !w.def || !example(w)) return false
  // 뜻을 직접 고친 단어는 영어 풀이가 앱의 원래 뜻 것이라, 예문과 서로 다른 뜻을 가리킬 수 있다 (data/senses.ts)
  if (w.userEdited) return false
  // 줄기가 같은 말도 답을 말해 준다 (dirt: 「makes something dirty」)
  return !new RegExp(`\\b${w.lemma.slice(0, Math.max(4, w.lemma.length - 2))}`, 'i').test(w.def) && !formRe(w).test(w.def)
}

/** 단서 여섯, 막연한 것부터 */
export function cluesOf(w: Word, kind: string): Clue[] {
  const col = w.collocations?.[0]?.en
  return [
    { label: '영어 풀이', en: hideWord(w.def ?? '', w) },
    { label: '어떤 말', ko: kind },
    { label: '예문', en: hideWord(example(w)!.en, w) },
    { label: '첫 글자', en: w.lemma[0] },
    col ? { label: '자주 붙는 말', en: hideWord(col, w) } : { label: '마지막 글자', en: w.lemma.at(-1)! },
    { label: '한국어 뜻', ko: w.ko },
  ]
}
/** 지금 열린 단서 수 */
export const cluesOpen = (s: Pick<RiddleState, 'guesses' | 'end'>) => Math.min(TRIES, s.end === 'solved' ? s.guesses.length : s.guesses.length + 1)

/** 글자마다: hit = 자리까지 맞음, near = 다른 자리에 있음. 같은 글자가 여럿이면 답에 있는 수만큼만 */
export function marks(guess: string, answer: string): Mark[] {
  const g = [...guess.toLowerCase()]
  const a = [...answer.toLowerCase()]
  const left = new Map<string, number>()
  a.forEach((c, i) => c !== g[i] && left.set(c, (left.get(c) ?? 0) + 1))
  return g.map((c, i) => {
    if (c === a[i]) return 'hit'
    const n = left.get(c) ?? 0
    if (!n) return 'none'
    left.set(c, n - 1)
    return 'near'
  })
}

/** 지금까지 자리를 알아낸 글자 (단서로 열린 첫 글자, 마지막 글자까지) */
export function knownLetters(w: Word, s: Pick<RiddleState, 'guesses' | 'end'>): (string | null)[] {
  const a = [...w.lemma]
  const out: (string | null)[] = a.map(() => null)
  for (const g of s.guesses) marks(g, w.lemma).forEach((m, i) => m === 'hit' && (out[i] = a[i]))
  const open = cluesOpen(s)
  if (open >= 4) out[0] = a[0]
  if (open >= 5 && !w.collocations?.length) out[a.length - 1] = a.at(-1)!
  return s.end ? a : out
}

/** 답에 흔한 꼬리만 붙인 말인가 (adequately, darkness). 앞글자만 같은 딴 단어(come 과 comedy, count 와 country)는 아니다 (12/28) */
const isEnding = (n: string, lemma: string) => n.startsWith(lemma) && /^(s|es|d|ed|ing|ly|ness|ful|less)$/.test(n.slice(lemma.length))

export type Verdict = 'right' | 'form' | 'again' | 'short' | 'wrong'
/** 쓴 말 판정. form(다른 꼴, 한 식구), again(이미 쓴 말), short 는 기회를 쓰지 않는다 */
export function judge(typed: string, w: Word, guesses: readonly string[]): Verdict {
  const n = normalize(typed)
  if (n.length < 2) return 'short'
  if (acceptTyped(typed, w.lemma, acceptAlts(w, w.lemma))) return 'right'
  // 다른 꼴(decided)과 한 식구(adequate 의 adequately)는 답의 글자를 거의 다 보여 주니 기회도 안 쓰고 글자 칸도 채우지 않는다
  if (formsOf(w).includes(n) || isEnding(n, w.lemma) || w.family?.includes(n)) return 'form'
  return guesses.includes(n) ? 'again' : 'wrong'
}

/** 한 번 쓰거나 단서를 더 연다 (typed 가 빈 글자) */
export function step(s: RiddleState, typed: string, right: boolean): RiddleState {
  const guesses = [...s.guesses, normalize(typed)]
  return { ...s, guesses, ...(right ? { end: 'solved' as const } : guesses.length >= TRIES ? { end: 'missed' as const } : {}) }
}

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** 오늘의 단어. 같은 날엔 늘 같은 단어가 나오게 날짜로 섞는다 */
export function pickRiddle(words: readonly Word[], cards: readonly Pick<CardRow, 'wordId' | 'skill' | 'due' | 'unlocked' | 'fsrs'>[], o: { day: string; avoid: ReadonlySet<string>; now: Date }): Word | null {
  const by = new Map<string, { due: number; reps: number }>()
  for (const c of cards) {
    if (!c.unlocked) continue
    const x = by.get(c.wordId) ?? { due: Infinity, reps: 0 }
    by.set(c.wordId, { due: Math.min(x.due, c.due), reps: x.reps + (c.skill === 'meaning' ? c.fsrs.reps : 0) })
  }
  const ok = words.filter((w) => w.status === 'learning' && !o.avoid.has(w.id) && (by.get(w.id)?.reps ?? 0) >= 1 && riddleable(w) && !partInDef(w))
  // 내일 복습까지 비켜 가고, 그런 단어가 없으면 오늘 복습만 비켜 간다
  for (const days of [2, 1]) {
    const after = startOfDayOffset(days, o.now)
    const pool = ok.filter((w) => by.get(w.id)!.due >= after)
    if (pool.length) return pool.reduce((a, b) => (hash(o.day + b.id) < hash(o.day + a.id) ? b : a))
  }
  return null
}

/**
 * 오늘 낸 것인가. 비행기로 날짜가 하루 돌아가면(한국 12/28 → 로스앤젤레스 12/27) 저장된 날이 내일이다:
 * 새로 내면 앞에 푼 12/27, 12/28 기록을 바꿔 쓰므로 그대로 보여 준다 (12/27)
 */
const isToday = (day: string | undefined, now: Date) => day === dayKey(now) || day === dayKey(addDays(now, 1))

/** 오늘 것을 연다. 없으면 고른다. 낼 단어가 아직 없으면 null */
export async function loadRiddle(now = new Date()): Promise<{ state: RiddleState; word: Word } | null> {
  const day = dayKey(now)
  const saved = await getKV<RiddleState | null>('riddle', null)
  if (saved && isToday(saved.day, now)) {
    const word = await db.words.get(saved.id)
    if (word && riddleable(word)) return { state: saved, word }
  }
  const word = await chooseRiddle(day, now)
  if (!word) return null
  const state: RiddleState = { day, id: word.id, guesses: [] }
  await setKV('riddle', state)
  return { state, word }
}

/** 오늘 낼 단어. 저장하지 않는다 (「다음 판 고르기」가 낼 것이 있는지 볼 때도 쓴다) */
export async function chooseRiddle(day: string, now: Date): Promise<Word | null> {
  const [words, all, seen, boss, past, set] = await Promise.all([
    allWords(),
    db.cards.toArray(),
    db.logs.where('at').between(startOfToday(now), startOfDayOffset(1, now), true, false).toArray(),
    getKV<BossState | null>('boss', null),
    getKV<RiddlePast[]>('riddlePast', []),
    getKV<Partial<Settings>>('settings', {}),
  ])
  // 쉬는 「다른 뜻」 카드는 복습일이 지난 채로 있어서, 함께 보면 그 단어가 늘 「오늘 복습할 단어」가 되어 한 번도 안 나온다 (1/2)
  const resting = await restingSense({ ...DEFAULT_SETTINGS, ...set }, now.getTime())
  const wordOf = new Map(words.map((w) => [w.id, w]))
  const cards = all.filter((c) => !resting(c, wordOf.get(c.wordId)))
  // 낼 단어가 적으면 쉬는 날을 줄여 오래전에 낸 단어부터 (12/28: 낼 수 있는 단어가 60개보다 적으면 다 푼 뒤로 새 문제가 영영 안 나왔다)
  for (const rest of [REST, 30, 10, 3]) {
    const avoid = new Set([...seen.map((l) => l.wordId), ...past.slice(-rest).map((p) => p.id), ...(boss ? [boss.id] : [])])
    const word = pickRiddle(words, cards, { day, avoid, now })
    if (word) return word
  }
  return null
}

export async function saveRiddle(s: RiddleState) {
  await setKV('riddle', s)
  if (!s.end) return
  const past = (await getKV<RiddlePast[]>('riddlePast', [])).filter((p) => p.day !== s.day)
  await setKV('riddlePast', [...past, { id: s.id, day: s.day, clues: cluesOpen(s), solved: s.end === 'solved' }].slice(-PAST_MAX))
}

export type RiddleToday = 'new' | 'open' | 'solved' | 'missed'
/** 연습 탭 한 줄과 「다음 판 고르기」가 쓰는 오늘 상태 (단어를 고르지는 않는다) */
export async function riddleToday(now = new Date()): Promise<RiddleToday> {
  const s = await getKV<RiddleState | null>('riddle', null)
  if (!s || !isToday(s.day, now)) return 'new'
  return s.end ?? (s.guesses.length ? 'open' : 'new')
}
