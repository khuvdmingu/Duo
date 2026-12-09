import { db } from '@/db/db'
import type { LogRow, Word } from '@/data/types'
import { meaningMixSince } from './meaningMix'

/*
 * 오답노트 (12/10 사용자 요청). 기록(logs)에서 최근 틀린 답을 단어 · 기술(뜻 · 철자 · 듣기)마다 모으고,
 * 철자 · 듣기에서 내가 쓴 답은 「어떤 실수였나」로 나눈다 (겹글자 · 어미 · 묵음 · 모음 · 순서 · 빠뜨림 · 더함 · 비슷한 단어).
 * 읽기만 한다: 복습 날짜 · 기록은 건드리지 않는다 (다시 풀기도 채점 없음, MistakesScreen)
 */

export type MissSkill = 'meaning' | 'spelling' | 'listening'

export interface MistakeRow {
  word: Word
  skill: MissSkill
  /** 이 기간에 틀린 횟수 */
  n: number
  /** 마지막으로 틀린 때 */
  last: number
  /** 내가 쓴 답 (최근 것부터, 서로 다른 것 3개까지) */
  typed: string[]
  /** 헷갈리는 짝 연습에서 고른 다른 단어 (철자 구분) */
  confusedWith: string[]
  /** 뜻을 고를 때 대신 고른 다른 뜻 (4지선다 확인 · 비슷한 뜻 연습, 12/10) */
  mixed: { ko: string; lemma?: string }[]
}

const skillOf = (s: LogRow['skill']): MissSkill | null => (s === 'meaning' || s === 'sense' ? 'meaning' : s === 'spelling' ? 'spelling' : s === 'listening' ? 'listening' : null)

export async function recentMistakes(days: number, now = Date.now()): Promise<MistakeRow[]> {
  const since = now - days * 86_400_000
  const logs = (await db.logs.where('at').aboveOrEqual(since).toArray()).filter((l) => !l.correct)
  const by = new Map<string, { wordId: string; skill: MissSkill; n: number; last: number; typed: string[]; confused: string[]; mixed: { ko: string; lemma?: string }[] }>()
  for (const l of logs.sort((a, b) => b.at - a.at)) {
    const skill = skillOf(l.skill)
    if (!skill) continue
    const k = `${l.wordId}|${skill}`
    const x = by.get(k) ?? { wordId: l.wordId, skill, n: 0, last: l.at, typed: [], confused: [], mixed: [] }
    x.n++
    const t = (l.typed ?? '').trim()
    if (t) {
      const list = l.fmt === 'confuse' ? x.confused : x.typed
      if (!list.includes(t) && list.length < 3) list.push(t)
    }
    by.set(k, x)
  }
  // 헷갈린 뜻: 뜻 칸에 더한다 (4지선다 확인은 기록(logs)에 안 남아서 여기가 유일한 흔적이다)
  for (const m of (await meaningMixSince(since)).sort((a, b) => b.at - a.at)) {
    const k = `${m.wordId}|meaning`
    const x = by.get(k) ?? { wordId: m.wordId, skill: 'meaning' as const, n: 0, last: m.at, typed: [], confused: [], mixed: [] }
    x.n++
    x.last = Math.max(x.last, m.at)
    if (!x.mixed.some((y) => y.ko === m.ko) && x.mixed.length < 3) x.mixed.push({ ko: m.ko, lemma: m.lemma })
    by.set(k, x)
  }
  const ids = [...new Set([...by.values()].map((x) => x.wordId))]
  const words = new Map((await db.words.bulkGet(ids)).filter((w): w is Word => !!w).map((w) => [w.id, w]))
  return [...by.values()]
    .filter((x) => words.has(x.wordId))
    .map((x) => ({ word: words.get(x.wordId)!, skill: x.skill, n: x.n, last: x.last, typed: x.typed, confusedWith: x.confused, mixed: x.mixed }))
    .sort((a, b) => b.n - a.n || b.last - a.last)
}

/* ---------------- 철자 실수 나누기 ---------------- */

export type SpellKind = 'double' | 'suffix' | 'silent' | 'vowel' | 'swap' | 'missing' | 'extra' | 'confuse' | 'other'

export const SPELL_KIND: Record<SpellKind, { label: string; tip: string }> = {
  double: { label: '겹글자 빠뜨림 · 더함', tip: 'committee · necessary 처럼 겹치는 글자를 하나로, 또는 하나를 둘로 써요' },
  suffix: { label: '끝부분 헷갈림', tip: '-ance/-ence · -able/-ible · -er/-or 처럼 소리가 같은 끝을 바꿔 써요' },
  silent: { label: '소리 안 나는 글자', tip: 'knee의 k · debt의 b · wrist의 w 처럼 안 읽는 글자를 빠뜨려요' },
  vowel: { label: '모음 바꿔 씀', tip: 'separate · definite 처럼 약하게 읽는 모음을 다른 모음으로 써요' },
  swap: { label: '글자 순서', tip: 'receive의 ei · friend의 ie 처럼 붙은 두 글자 순서를 바꿔요' },
  missing: { label: '글자 하나 빠뜨림', tip: '천천히 소리 내며 음절마다 끊어 써 보면 줄어요' },
  extra: { label: '글자 하나 더 씀', tip: '비슷한 다른 단어 철자가 섞이지 않았는지 봐요' },
  confuse: { label: '비슷한 다른 단어로 고름', tip: 'adapt · adopt 처럼 철자가 가까운 짝을 뜻으로 구분해요' },
  other: { label: '여러 군데 다름', tip: '소리 나는 대로 쓰지 말고 음절로 나눠 외워요' },
}

const VOWELS = new Set('aeiouy')
const SUFFIX: [string, string][] = [
  ['ance', 'ence'], ['ant', 'ent'], ['able', 'ible'], ['er', 'or'], ['ar', 'er'], ['ar', 'or'], ['tion', 'sion'], ['ise', 'ize'], ['ary', 'ery'],
  ['ious', 'eous'], ['cy', 'sy'], ['ful', 'full'], ['ally', 'ly'], ['ence', 'ense'], ['ise', 'ice'],
]

const collapse = (s: string) => s.replace(/(.)\1+/g, '$1')

/** answer 에서 j 번째 글자를 빼면 typed 가 되는 j (없으면 -1) */
function deletionAt(answer: string, typed: string): number {
  if (answer.length !== typed.length + 1) return -1
  for (let j = 0; j < answer.length; j++) if (answer.slice(0, j) + answer.slice(j + 1) === typed) return j
  return -1
}

/** 소리 안 나는 글자 자리인가 (know · write · climb · debt · sign · psychology · honest · autumn · walk · castle · science · guess) */
function silentAt(w: string, j: number): boolean {
  const c = w[j]
  const p = w[j - 1] ?? ''
  const n = w[j + 1] ?? ''
  if (c === 'k' && n === 'n') return true
  if (c === 'w' && (n === 'r' || (j === 0 && n === 'h' && w[2] === 'o') || p === 's')) return true
  if (c === 'b' && (p === 'm' || n === 't')) return true
  if (c === 'g' && n === 'n') return true
  if (c === 'p' && (n === 's' || n === 'n') && j === 0) return true
  if (c === 'h' && (p === 'w' || p === 'r' || p === 'g' || (j === 0 && (n === 'o' || n === 'e')))) return true
  if (c === 'n' && p === 'm') return true
  if (c === 'l' && (n === 'k' || n === 'm' || (n === 'd' && p === 'u'))) return true
  if (c === 't' && p === 's' && (n === 'l' || n === 'e')) return true
  if (c === 'c' && p === 's' && (n === 'i' || n === 'e')) return true
  if (c === 'u' && p === 'g' && VOWELS.has(n)) return true
  if (c === 'd' && n === 'g') return true
  return false
}

export function classifySpelling(typedRaw: string, answerRaw: string, confuse = false): SpellKind {
  if (confuse) return 'confuse'
  const t = typedRaw.trim().toLowerCase()
  const a = answerRaw.trim().toLowerCase()
  if (!t || t === a) return 'other'
  if (collapse(t) === collapse(a)) return 'double'
  for (const [x, y] of SUFFIX)
    for (const [p, q] of [[x, y], [y, x]])
      if (a.endsWith(p) && t.endsWith(q) && a.slice(0, -p.length) === t.slice(0, -q.length)) return 'suffix'
  if (t.length === a.length) {
    const diff = [...a].map((ch, i) => (ch === t[i] ? -1 : i)).filter((i) => i >= 0)
    if (diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === t[diff[1]] && a[diff[1]] === t[diff[0]]) return 'swap'
    if (diff.length > 0 && diff.length <= 2 && diff.every((i) => VOWELS.has(a[i]) && VOWELS.has(t[i]))) return 'vowel'
  }
  const j = deletionAt(a, t)
  if (j >= 0) return silentAt(a, j) ? 'silent' : 'missing'
  if (deletionAt(t, a) >= 0) return 'extra'
  return 'other'
}

export interface SpellPattern {
  kind: SpellKind
  n: number
  examples: { typed: string; answer: string }[]
}

/** 철자 · 듣기에서 내가 쓴 답을 실수 종류로 묶기 (많은 순) */
export function spellPatterns(rows: MistakeRow[]): SpellPattern[] {
  const by = new Map<SpellKind, SpellPattern>()
  for (const r of rows) {
    if (r.skill === 'meaning') continue
    const pairs = [...r.typed.map((t) => ({ t, c: false })), ...r.confusedWith.map((t) => ({ t, c: true }))]
    for (const { t, c } of pairs) {
      const kind = classifySpelling(t, r.word.lemma, c)
      const x = by.get(kind) ?? { kind, n: 0, examples: [] }
      x.n++
      if (x.examples.length < 3) x.examples.push({ typed: t, answer: r.word.lemma })
      by.set(kind, x)
    }
  }
  const last = (k: SpellKind) => (k === 'other' ? 1 : 0)
  return [...by.values()].sort((a, b) => b.n - a.n || last(a.kind) - last(b.kind))
}
