import pseudowords from '@/data/pseudowords.json'
import { db, getKV, setKV } from '@/db/db'
import { LEVELS, type Level, type PlacementResult, type Settings, type Word } from '@/data/types'
import { shuffle } from '@/lib/utils'
import { inGoal } from '@/srs/progress'
import { introduceWord } from '@/srs/session'

/*
 * 단어 체크: 가짜 단어를 섞은 Yes/No 어휘 시험 (Meara 방식).
 * 가짜 단어에 "안다"고 답한 비율(오경보율 f)로 실제 단어 정답률 h 를 보정한다.
 *   보정 정답률 = (h - f) / (1 - f)
 * DET Read and Select 와 같은 형식(한 단어씩 5초)이라 실전 연습도 된다.
 */

export interface YesNoItem {
  text: string
  real: boolean
  word?: Word
}

export interface YesNoAnswer {
  item: YesNoItem
  yes: boolean
  ms: number
}

export const TIME_LIMIT_MS = 5_000

export function correctedRate(hit: number, falseAlarm: number): number {
  if (falseAlarm >= 1) return 0
  return Math.max(0, Math.min(1, (hit - falseAlarm) / (1 - falseAlarm)))
}

function pickPseudo(n: number): YesNoItem[] {
  return shuffle(pseudowords as string[])
    .slice(0, n)
    .map((text) => ({ text, real: false }))
}

export function falseAlarmRate(answers: YesNoAnswer[]): number {
  const fake = answers.filter((a) => !a.item.real)
  return fake.length ? fake.filter((a) => a.yes).length / fake.length : 0
}

/* ---------- 어휘량 재기 (수준별 표본) ---------- */

const PER_LEVEL = 12

export async function buildPlacement(): Promise<YesNoItem[]> {
  const all = await db.words.where('source').anyOf('seed', 'oxford').toArray()
  const items: YesNoItem[] = []
  for (const lv of LEVELS) {
    const pool = all.filter((w) => w.level === lv)
    items.push(...shuffle(pool).slice(0, PER_LEVEL).map((w) => ({ text: w.lemma, real: true, word: w })))
  }
  return shuffle([...items, ...pickPseudo(Math.round(items.length * 0.3))])
}

export async function scorePlacement(answers: YesNoAnswer[]): Promise<PlacementResult> {
  const f = falseAlarmRate(answers)
  const levels: Partial<Record<Level, number>> = {}
  for (const lv of LEVELS) {
    const real = answers.filter((a) => a.item.real && a.item.word?.level === lv)
    if (!real.length) continue
    levels[lv] = correctedRate(real.filter((a) => a.yes).length / real.length, f)
  }
  const present = LEVELS.filter((l) => levels[l] !== undefined)
  const startLevel = present.find((l) => (levels[l] ?? 0) < 0.85) ?? present[present.length - 1] ?? 'B2'

  // 어휘량 추정은 Oxford 목록이 들어온 뒤에만 의미가 있다
  const oxford = await db.words.where('source').equals('oxford').toArray()
  let estimatedWords: number | null = null
  if (oxford.length >= 1000) {
    estimatedWords = Math.round(
      present.reduce((sum, l) => sum + (levels[l] ?? 0) * oxford.filter((w) => w.level === l).length, 0),
    )
  }
  const result: PlacementResult = { at: Date.now(), levels, falseAlarm: f, startLevel, estimatedWords }
  const history = await getKV<PlacementResult[]>('placements', [])
  await setKV('placements', [...history, result])
  return result
}

/* ---------- 빠른 거르기 (목표 단어 하나하나) ---------- */

export const SCREEN_BATCH = 100 // 한 판 약 5분 (5초 × 100개 + 가짜 25개)

export async function buildScreening(s: Settings): Promise<YesNoItem[]> {
  const pool = (await db.words.where('status').equals('new').sortBy('priority')).filter((w) => inGoal(w, s))
  const real = pool.slice(0, SCREEN_BATCH).map((w) => ({ text: w.lemma, real: true, word: w }))
  if (!real.length) return []
  return shuffle([...real, ...pickPseudo(Math.max(4, Math.round(real.length * 0.25)))])
}

export interface ScreeningResult {
  known: number
  unknown: number
  falseAlarm: number
  checkInDays: number
}

/**
 * "안다"고 답한 단어는 '아는 단어'로 빼고, 며칠 뒤 뜻 카드로 한 번 검증한다.
 * 가짜 단어를 10% 넘게 안다고 했으면 믿기 어려우니 내일 바로 검증한다.
 */
export async function applyScreening(answers: YesNoAnswer[]): Promise<ScreeningResult> {
  const f = falseAlarmRate(answers)
  const checkInDays = f > 0.1 ? 1 : 3
  const yes = answers.filter((a) => a.item.real && a.yes && a.item.word)
  for (const a of yes) await introduceWord(a.item.word!, { asKnown: true, checkInDays, via: 'check' })
  return {
    known: yes.length,
    unknown: answers.filter((a) => a.item.real && !a.yes).length,
    falseAlarm: f,
    checkInDays,
  }
}
