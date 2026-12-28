import { db, wordsById } from '@/db/db'
import type { LogRow, Word } from '@/data/types'
import { editDistance } from '@/lib/spellDiff'
import { startOfDayOffset } from '@/lib/utils'
import { formKinds } from '@/lib/wordForms'
import { meaningMixSince, type MeaningMix } from './meaningMix'
import { wrongKind } from './wrongNote'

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
  /** 쓴 답 → 그 자리의 정답. 빈칸이 바뀐 꼴(preferred)이었을 때만 있다 (12/27, spellAnswer) */
  answers?: Record<string, string>
  /** 헷갈리는 짝 연습에서 고른 다른 단어 (철자 구분) */
  confusedWith: string[]
  /** 뜻을 고를 때 대신 고른 다른 뜻 (4지선다 확인 · 비슷한 뜻 연습, 12/10) */
  mixed: { ko: string; lemma?: string }[]
  /** 틀린 날 (YYYY-MM-DD, 12/13: 「며칠에 걸쳐 틀렸나」 — 같은 판에서 몇 번 틀린 것보다 굳은 실수에 가깝다) */
  dayKeys: string[]
  /** 마지막으로 틀린 뒤 다른 날에 힌트 없이 맞힌 때 (12/13 「고쳤어요」, 없으면 아직 헷갈림) */
  fixedAt?: number
}

/**
 * 이 답을 쓸 때의 정답 (12/27). 빈칸 문장 17,142개 가운데 1,205개는 답이 바뀐 꼴이라(She [preferred] tea)
 * 표제어 prefer 와 견주면 prefered 에 「더 쓴 글자를 빼요」라고 했다. 보여 준 예문(ex)이 남아 있으면 그 문장에서,
 * 옛 기록이라 없으면 쓴 답에 가장 가까운 꼴로 본다
 */
export function spellAnswer(word: Word, typed: string, ex?: string): string {
  const m = ex?.match(/^([eq])(\d+)$/)
  const en = m && (m[1] === 'q' ? word.quiz : word.examples)?.[+m[2]]?.en
  const target = en?.match(/\[(.+?)\]/)?.[1]
  if (target) return target.toLowerCase() === word.lemma.toLowerCase() ? word.lemma : target
  const t = typed.trim().toLowerCase()
  let best = word.lemma
  for (const [f] of formKinds(word)) if (f !== t && editDistance(t, f) < editDistance(t, best.toLowerCase())) best = f
  return best
}

export const answerOf = (r: Pick<MistakeRow, 'word' | 'answers'>, typed: string): string => (r.answers && Object.hasOwn(r.answers, typed) ? r.answers[typed] : r.word.lemma)

const skillOf = (s: LogRow['skill']): MissSkill | null => (s === 'meaning' || s === 'sense' ? 'meaning' : s === 'spelling' ? 'spelling' : s === 'listening' ? 'listening' : null)

/** 이 기기 시간대의 날짜 (YYYY-MM-DD) */
export const dayOf = (at: number) => {
  const d = new Date(at)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const getWords = async (ids: string[]) => [...(await wordsById(ids)).values()]

/** 오늘까지 days 일 (1이면 오늘 0시부터. 12/25: 24시간 전부터라 「오늘」에 어제 저녁 것이 섞였다). days 가 0 이하면 전체 기간 (12/13) */
export async function recentMistakes(days: number, now = Date.now()): Promise<MistakeRow[]> {
  const since = days > 0 ? startOfDayOffset(1 - days, new Date(now)) : 0
  const all = await db.logs.where('at').aboveOrEqual(since).toArray()
  return buildMistakes(all, await meaningMixSince(since), getWords)
}

/** 「오답노트」 입구에 보일 수: 최근 7일 틀린 단어, 30일 동안 3번 넘게 틀린 단어. 오답노트와 같은 셈 (12/28: 뜻 고르기에서 틀린 것이 빠져 수가 달랐다) */
export async function mistakeCounts(now = Date.now()): Promise<{ wrong7: number; hot30: number }> {
  // 서른 날 치를 한 번 읽어 이레 치는 거기서 거른다 (12/28: 따로 두 번 읽었다). 셈은 오답노트와 같은 함수로 따로 한다
  const d = new Date(now)
  const [since30, since7] = [startOfDayOffset(-29, d), startOfDayOffset(-6, d)]
  const [logs, mixes] = await Promise.all([db.logs.where('at').aboveOrEqual(since30).toArray(), meaningMixSince(since30)])
  const [week, month] = await Promise.all([
    buildMistakes(logs.filter((l) => l.at >= since7), mixes.filter((m) => m.at >= since7), getWords),
    buildMistakes(logs, mixes, getWords),
  ])
  return { wrong7: groupByWord(week).length, hot30: groupByWord(month).filter((g) => g.n >= 3).length }
}

type Acc = { wordId: string; skill: MissSkill; n: number; last: number; typed: string[]; ex: Map<string, string | undefined>; confused: string[]; mixed: { ko: string; lemma?: string }[]; days: Set<string> }

/** 기록 → 단어 · 기술마다 오답 (DB 없이 시험하려고 나눔) */
export async function buildMistakes(all: LogRow[], mixes: MeaningMix[], getWords: (ids: string[]) => Promise<Word[]>): Promise<MistakeRow[]> {
  const by = new Map<string, Acc>()
  const acc = (wordId: string, skill: MissSkill, at: number): Acc => {
    const k = `${wordId}|${skill}`
    const x = by.get(k) ?? { wordId, skill, n: 0, last: at, typed: [], ex: new Map(), confused: [], mixed: [], days: new Set<string>() }
    by.set(k, x)
    return x
  }
  for (const l of all.filter((l) => !l.correct).sort((a, b) => b.at - a.at)) {
    const skill = skillOf(l.skill)
    if (!skill) continue
    const x = acc(l.wordId, skill, l.at)
    x.n++
    x.days.add(dayOf(l.at))
    const t = (l.typed ?? '').trim()
    if (t) {
      const list = l.fmt === 'confuse' ? x.confused : x.typed
      if (!list.includes(t) && list.length < 3) {
        list.push(t)
        if (list === x.typed) x.ex.set(t, l.ex)
      }
    }
  }
  // 헷갈린 뜻: 뜻 칸에 더한다 (어휘량 재기의 4지선다 확인은 기록(logs)에 안 남아서 여기가 유일한 흔적이다)
  // 「고른 단어」의 확인은 기록에도 남는다: 고른 뒤 30분 안에 저장된 확인 오답이 있으면 한 번으로 센다 (12/28: 한 번 틀려도 2번이었다)
  const checks = all.filter((l) => !l.correct && l.fmt === 'check')
  const paired = new Set<LogRow>()
  // 12/20: 뜻 글이 없는 기록은 건너뛴다 — 「사실 잘 모르겠어요」가 빈 뜻으로 남겨 둔 옛 기록이 폰에 있다 (오답노트가 split 에서 멈추던 것)
  for (const m of mixes.filter((m) => typeof m.ko === 'string' && m.ko.trim()).sort((a, b) => b.at - a.at)) {
    const x = acc(m.wordId, 'meaning', m.at)
    const same = m.src === 'check' ? checks.find((l) => l.wordId === m.wordId && !paired.has(l) && l.at >= m.at && l.at - m.at < 30 * 60_000) : undefined
    if (same) paired.add(same)
    else x.n++
    x.last = Math.max(x.last, m.at)
    x.days.add(dayOf(m.at))
    if (!x.mixed.some((y) => y.ko === m.ko) && x.mixed.length < 3) x.mixed.push({ ko: m.ko, lemma: m.lemma })
  }
  // 고쳤어요 (12/13): 마지막으로 틀린 날 다음 날부터 같은 기술에서 힌트 없이 맞힌 첫 답. 같은 판에서 바로 다시 맞힌 건 아직 고친 게 아니다
  const fixed = new Map<string, number>()
  for (const l of all) {
    if (!l.correct || l.hint) continue
    const skill = skillOf(l.skill)
    const k = `${l.wordId}|${skill}`
    const x = skill && by.get(k)
    if (!x || l.at <= x.last || dayOf(l.at) === dayOf(x.last)) continue
    fixed.set(k, Math.min(fixed.get(k) ?? Infinity, l.at))
  }
  const words = new Map((await getWords([...new Set([...by.values()].map((x) => x.wordId))])).map((w) => [w.id, w]))
  // 듣기 카드는 표제어를 들려주니 견줄 말도 표제어다
  const answers = (x: Acc): Pick<MistakeRow, 'answers'> => {
    const w = words.get(x.wordId)!
    const xs = x.skill === 'spelling' ? x.typed.map((t) => [t, spellAnswer(w, t, x.ex.get(t))]).filter(([, a]) => a !== w.lemma) : []
    return xs.length ? { answers: Object.fromEntries(xs) } : {}
  }
  return [...by.entries()]
    .filter(([, x]) => words.has(x.wordId))
    .map(([k, x]) => ({ word: words.get(x.wordId)!, skill: x.skill, n: x.n, last: x.last, typed: x.typed, ...answers(x), confusedWith: x.confused, mixed: x.mixed, dayKeys: [...x.days], fixedAt: fixed.get(k) }))
    .sort((a, b) => b.n - a.n || b.last - a.last)
}

/* ---------------- 단어로 묶기 · 필터 (12/13 사용자: 많이 틀린 걸 모아 보기) ---------------- */

export interface WordMiss {
  word: Word
  /** 기술마다 (많이 틀린 순) */
  rows: MistakeRow[]
  /** 모든 기술 합친 틀린 횟수 */
  n: number
  /** 틀린 날 수 */
  days: number
  last: number
  /** 틀린 기술을 다 고쳤나 */
  fixed: boolean
}

export function groupByWord(rows: MistakeRow[]): WordMiss[] {
  const by = new Map<string, MistakeRow[]>()
  for (const r of rows) by.set(r.word.id, [...(by.get(r.word.id) ?? []), r])
  return [...by.values()].map((rs) => {
    rs.sort((a, b) => b.n - a.n || b.last - a.last)
    return {
      word: rs[0].word,
      rows: rs,
      n: rs.reduce((s, r) => s + r.n, 0),
      days: new Set(rs.flatMap((r) => r.dayKeys)).size,
      last: Math.max(...rs.map((r) => r.last)),
      fixed: rs.every((r) => r.fixedAt !== undefined),
    }
  })
}

export type MissSort = 'most' | 'recent' | 'days'

export interface MissFilter {
  skill: MissSkill | 'all'
  /** 몇 번 이상 틀린 단어만 (1 = 모두) */
  min: number
  /** 고친 단어 빼기 */
  hideFixed: boolean
  /** 이 철자 실수 유형이 있는 단어만 */
  kind: SpellKind | null
  sort: MissSort
}

/** 쓴 답 하나의 종류. 같은 단어의 다른 꼴(accomplished 자리에 accomplish)은 철자를 틀린 것이 아니라 따로 센다 (12/27) */
function typedKind(r: MistakeRow, typed: string): SpellKind {
  const a = answerOf(r, typed)
  return wrongKind(r.word, typed, a) === 'form' ? 'form' : classifySpelling(typed, a)
}

/** 철자 · 듣기에서 쓴 답이 어떤 실수였나 (한 단어에 여럿일 수 있음) */
export function kindsOf(r: MistakeRow): Set<SpellKind> {
  if (r.skill === 'meaning') return new Set()
  return new Set([...r.typed.map((t) => typedKind(r, t)), ...r.confusedWith.map((t) => classifySpelling(t, r.word.lemma, true))])
}

export function viewMistakes(rows: MistakeRow[], f: MissFilter): WordMiss[] {
  const rs = rows.filter((r) => (f.skill === 'all' || r.skill === f.skill) && (!f.kind || kindsOf(r).has(f.kind)))
  const order: Record<MissSort, (a: WordMiss, b: WordMiss) => number> = {
    most: (a, b) => b.n - a.n || b.days - a.days || b.last - a.last,
    recent: (a, b) => b.last - a.last,
    days: (a, b) => b.days - a.days || b.n - a.n || b.last - a.last,
  }
  return groupByWord(rs)
    .filter((g) => g.n >= f.min && !(f.hideFixed && g.fixed))
    .sort(order[f.sort])
}

/* ---------------- 철자 실수 나누기 ---------------- */

export type SpellKind = 'form' | 'double' | 'suffix' | 'silent' | 'vowel' | 'swap' | 'missing' | 'extra' | 'confuse' | 'other'

export const SPELL_KIND: Record<SpellKind, { label: string; tip: string }> = {
  form: { label: '같은 단어의 다른 꼴', tip: '철자는 맞아요. 과거형인지 복수인지, 빈칸 앞뒤를 보고 꼴을 맞춰요' },
  double: { label: '겹글자 빠뜨림, 더함', tip: 'committee처럼 겹친 글자를 빼먹거나 더 넣어요' },
  suffix: { label: '끝부분 헷갈림', tip: '-ance/-ence, -able/-ible, -er/-or처럼 소리가 같은 끝을 바꿔 써요' },
  silent: { label: '소리 안 나는 글자', tip: 'knee의 k, debt의 b, wrist의 w처럼 안 읽는 글자를 빠뜨려요' },
  vowel: { label: '모음 바꿔 씀', tip: 'separate, definite처럼 약하게 읽는 모음을 다른 모음으로 써요' },
  swap: { label: '글자 순서', tip: 'receive의 ei, friend의 ie처럼 붙은 두 글자 순서를 바꿔요' },
  missing: { label: '글자 하나 빠뜨림', tip: '천천히 소리 내며 음절마다 끊어 써 보면 줄어요' },
  extra: { label: '글자 하나 더 씀', tip: '비슷한 다른 단어 철자가 섞이지 않았는지 봐요' },
  confuse: { label: '비슷한 다른 단어로 고름', tip: 'adapt, adopt처럼 철자가 가까운 짝을 뜻으로 구분해요' },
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
    const pairs = [...r.typed.map((t) => ({ t, a: answerOf(r, t), c: false })), ...r.confusedWith.map((t) => ({ t, a: r.word.lemma, c: true }))]
    for (const { t, a, c } of pairs) {
      const kind = c ? 'confuse' : typedKind(r, t)
      const x = by.get(kind) ?? { kind, n: 0, examples: [] }
      x.n++
      // 같은 실수를 두 번 했어도 예는 한 번만
      if (x.examples.length < 3 && !x.examples.some((e) => e.typed === t && e.answer === a)) x.examples.push({ typed: t, answer: a })
      by.set(kind, x)
    }
  }
  const last = (k: SpellKind) => (k === 'other' ? 1 : 0)
  return [...by.values()].sort((a, b) => b.n - a.n || last(a.kind) - last(b.kind))
}
