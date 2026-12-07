import { db, getKV, setKV } from '@/db/db'
import { plainExample } from '@/data/load'
import type { CardRow, Word } from '@/data/types'
import { dayKey } from '@/srs/streak'
import { shuffle } from '@/lib/utils'

/*
 * 해석 연습 한 판 고르기 (12/7)
 * - 배운 단어(배우는 중·아는 단어 중 뜻 카드가 열린 것)의 예문에서 10문장
 * - 배운 단어가 여럿 든 문장, 뜻 카드 복습일이 가까운 단어의 문장을 먼저
 * - 최근 몇 판에 본 문장은 빼고, 모자라면 「알아요」로 고른 단어(뜻 카드 없음) → 새 단어 예문 순서로 채운다
 * - 퀴즈 전용 문장(word.quiz)은 쓰지 않는다: 빈칸 퀴즈에서 처음 보는 문장이어야 해서
 * 스스로 매긴 이해도는 복습 일정(FSRS)에 넣지 않고 KV 에 기록만 남긴다
 */
export const ROUND = 10
/** 최근 몇 문장을 다시 안 낼지 (대략 세 판) */
const RECENT_MAX = ROUND * 3
const LOG_MAX = 3000
const RECENT_KEY = 'translateRecent'
export const LOG_KEY = 'translateLog'

export type Rating = 'all' | 'most' | 'lost'
export type Kind = 'learned' | 'known' | 'new'

/** 해석 연습 기록 한 줄: d = 날짜(YYYY-MM-DD), key = 문장 키, r = 스스로 매긴 이해도 */
export interface TranslateLogRow {
  d: string
  at: number
  key: string
  r: Rating
}

/** 문장 조각: word 가 있으면 밑줄 단어 (누르면 뜻) */
export interface Part {
  text: string
  word?: Word
}

export interface TQ {
  /** `${단어 id}|${문장 해시}` — 최근 문장 거르기와 기록에 쓴다 */
  key: string
  /** 이 문장을 가져온 단어 */
  word: Word
  /** 어느 단어의 문장인가: learned = 배운 단어(뜻 카드) · known = 거르기에서 「알아요」로 고른 단어 · new = 새 단어 */
  kind: Kind
  en: string
  ko: string
  parts: Part[]
  /** 문장 속 배운 단어 (밑줄 단어, 겹치지 않게) */
  words: Word[]
}

/** 짧은 문자열 해시 (FNV-1a) */
function hash(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

export function sentenceKey(wordId: string, en: string): string {
  return `${wordId}|${hash(plainExample(en))}`
}

// 문장에서 배운 단어로 치지 않을 품사 (관사·대명사·전치사 같은 기능어)
const FUNCTION_POS = new Set(['det', 'pron', 'prep', 'conj', 'exclam', 'num'])

/** 단어의 흔한 변화형 (복수·3인칭·과거·-ing·비교급 + 불규칙 변화) */
function formsOf(w: Word): string[] {
  const l = w.lemma.toLowerCase()
  if (l.includes(' ')) return []
  const out = new Set([l])
  const pos = new Set([w.pos, ...(w.posList ?? [])])
  const last = l.at(-1) ?? ''
  const cons = /[^aeiou]y$/.test(l)
  // 복수·3인칭
  if (/(s|x|z|ch|sh)$/.test(l)) out.add(l + 'es')
  else if (cons) out.add(l.slice(0, -1) + 'ies')
  else out.add(l + 's')
  if (pos.has('v')) {
    if (last === 'e') {
      out.add(l + 'd')
      out.add(l.slice(0, -1) + 'ing')
    } else if (cons) {
      out.add(l.slice(0, -1) + 'ied')
      out.add(l + 'ing')
    } else {
      out.add(l + 'ed')
      out.add(l + 'ing')
      // stop → stopped (짧은 단어 끝 자음 겹침)
      if (/^[^aeiou]*[aeiou][bdgmnprt]$/.test(l)) {
        out.add(l + last + 'ed')
        out.add(l + last + 'ing')
      }
    }
  }
  if (pos.has('adj')) {
    if (last === 'e') {
      out.add(l + 'r')
      out.add(l + 'st')
    } else if (cons) {
      out.add(l.slice(0, -1) + 'ier')
      out.add(l.slice(0, -1) + 'iest')
    } else {
      out.add(l + 'er')
      out.add(l + 'est')
    }
  }
  for (const f of w.irr?.forms ?? []) for (const x of f.split('/')) out.add(x.trim().toLowerCase())
  for (const f of w.forms ?? []) out.add(f.toLowerCase())
  return [...out].filter(Boolean)
}

/**
 * 모양 → 배운 단어. 표제어 그대로인 것을 먼저 넣어 변화형보다 앞서게.
 * A1 단어(how·become 같은 기본 말)와 기능어는 밑줄·점수에서 뺀다: 어느 문장에나 있어서 고르기가 그쪽으로 쏠린다
 */
function buildFormMap(learned: Word[]): Map<string, Word> {
  const map = new Map<string, Word>()
  const ws = learned.filter((w) => w.level !== 'A1' && !FUNCTION_POS.has(w.pos) && w.lemma.length > 2)
  for (const w of ws) {
    const l = w.lemma.toLowerCase()
    if (!map.has(l)) map.set(l, w)
  }
  for (const w of ws) for (const f of formsOf(w)) if (!map.has(f)) map.set(f, w)
  return map
}

/** 예문을 조각으로: [대괄호] 는 이 문장의 단어, 나머지는 배운 단어인지 하나씩 찾는다 */
function splitParts(en: string, source: Word, forms: Map<string, Word>): Part[] {
  const out: Part[] = []
  const push = (text: string, word?: Word) => {
    if (!text) return
    const prev = out.at(-1)
    if (!word && prev && !prev.word) prev.text += text
    else out.push(word ? { text, word } : { text })
  }
  for (const seg of en.split(/(\[[^\]]+\])/g)) {
    const m = seg.match(/^\[([^\]]+)\]$/)
    if (m) {
      push(m[1], source)
      continue
    }
    for (const tok of seg.split(/([A-Za-z][A-Za-z'’-]*)/g)) {
      if (!/^[A-Za-z]/.test(tok)) {
        push(tok)
        continue
      }
      // company's → company
      const low = tok.toLowerCase().replace(/['’]s$/, '')
      push(tok, forms.get(low))
    }
  }
  return out
}

function wordsIn(parts: Part[]): Word[] {
  const seen = new Map<string, Word>()
  for (const p of parts) if (p.word && !seen.has(p.word.id)) seen.set(p.word.id, p.word)
  return [...seen.values()]
}

export interface TRound {
  qs: TQ[]
  /** 배운 단어가 모자라 채운 문장 수: 「알아요」로 고른 단어 · 새 단어 */
  filled: { known: number; new: number }
  /** 밑줄 단어의 다른 뜻 (단어 id → 「보고서 · …」). report 를 동사로 배웠는데 문장에선 명사일 때처럼 */
  more: Record<string, string>
}

/** 한 판(10문장) 고르기 */
export async function buildRound(): Promise<TRound> {
  const recent = new Set(await getKV<string[]>(RECENT_KEY, []))
  const cards = await db.cards.where('skill').equals('meaning').filter((c) => c.unlocked === 1).toArray()
  const cardOf = new Map<string, CardRow>(cards.map((c) => [c.wordId, c]))
  const learned = (await db.words.bulkGet([...cardOf.keys()])).filter(
    (w): w is Word => !!w && (w.status === 'learning' || w.status === 'known'),
  )
  const forms = buildFormMap(learned)

  const candidate = (w: Word, kind: Kind) =>
    w.examples
      .filter((e) => e.en && e.ko)
      .map((e) => {
        const parts = splitParts(e.en, w, forms)
        const words = wordsIn(parts)
        const q: TQ = { key: sentenceKey(w.id, e.en), word: w, kind, en: plainExample(e.en), ko: e.ko!, parts, words }
        return q
      })

  // 단어마다 가장 좋은 문장 하나 (배운 단어가 많은 문장, 최근에 안 본 문장)
  const bestOf = (qs: TQ[], allowRecent: boolean) => {
    const ok = qs.filter((q) => allowRecent || !recent.has(q.key))
    if (!ok.length) return undefined
    const learnedIn = (q: TQ) => q.words.filter((x) => cardOf.has(x.id)).length
    return shuffle(ok).sort((a, b) => learnedIn(b) - learnedIn(a))[0]
  }

  // 1) 배운 단어: 복습일이 가까운 순서로 점수를 주고, 배운 단어가 둘 이상 든 문장을 더 앞으로
  const byDue = [...learned].filter((w) => w.examples.length).sort((a, b) => cardOf.get(a.id)!.due - cardOf.get(b.id)!.due)
  const scored = (allowRecent: boolean) =>
    byDue
      .map((w, rank) => {
        const q = bestOf(candidate(w, 'learned'), allowRecent)
        if (!q) return null
        const n = q.words.filter((x) => cardOf.has(x.id)).length
        const dueBonus = 1 - rank / Math.max(1, byDue.length)
        return { q, score: Math.min(n, 4) * 1.5 + dueBonus + Math.random() * 0.4 }
      })
      .filter((x): x is { q: TQ; score: number } => !!x)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.q)

  const picked: TQ[] = scored(false).slice(0, ROUND)
  const used = new Set(picked.map((q) => q.word.id))

  // 2) 모자라면 채우기: 「알아요」로 고른 단어(뜻 카드 없음, 문장 속에서 다시 확인) → 새 단어.
  //    다음에 배울 순서 앞쪽 300개 중에서, 배운 단어가 든 문장 먼저
  const filled = { known: 0, new: 0 }
  const fill = async (kind: 'known' | 'new', ok: (w: Word) => boolean) => {
    if (picked.length >= ROUND) return
    const ws = (await db.words.filter((w) => !cardOf.has(w.id) && !used.has(w.id) && ok(w) && w.examples.some((e) => e.ko)).toArray())
      .sort((a, b) => a.priority - b.priority)
      .slice(0, 300)
    const pool = ws
      .map((w, rank) => {
        const q = bestOf(candidate(w, kind), false)
        if (!q) return null
        const n = q.words.filter((x) => x.id !== w.id).length
        return { q, score: Math.min(n, 3) * 1.5 + (1 - rank / ws.length) + Math.random() * 0.6 }
      })
      .filter((x): x is { q: TQ; score: number } => !!x)
      .sort((a, b) => b.score - a.score)
    for (const { q } of pool) {
      if (picked.length >= ROUND) break
      picked.push(q)
      used.add(q.word.id)
      filled[kind]++
    }
  }
  await fill('known', (w) => w.status !== 'suspended' && (w.status === 'known' || w.screened?.ok === true))
  await fill('new', (w) => w.status === 'new')

  // 3) 그래도 모자라면 최근에 본 배운 단어 문장도
  if (picked.length < ROUND)
    for (const q of scored(true)) {
      if (picked.length >= ROUND) break
      if (used.has(q.word.id)) continue
      picked.push(q)
      used.add(q.word.id)
    }

  // 밑줄 단어의 다른 뜻: 같은 철자의 다른 품사 단어 뜻을 먼저, 그다음 나머지 뜻
  const shown = new Map(picked.flatMap((q) => q.words).map((w) => [w.id, w]))
  const sibs = await db.words.where('lemma').anyOf([...new Set([...shown.values()].map((w) => w.lemma))]).toArray()
  const more: Record<string, string> = {}
  for (const w of shown.values()) {
    const extra = [...sibs.filter((x) => x.lemma === w.lemma && x.id !== w.id).map((x) => x.ko), ...(w.moreSenses ?? []).map((s) => s.ko)]
    const uniq = [...new Set(extra.filter((k) => k && k !== w.ko))].slice(0, 3)
    if (uniq.length) more[w.id] = uniq.join(' · ')
  }

  return { qs: shuffle(picked), filled, more }
}

// 빠르게 연달아 매겨도 기록이 섞이지 않게 차례로 쓴다
let saving: Promise<void> = Promise.resolve()

/** 이해도 기록 + 최근 문장 목록에 넣기 (복습 일정은 건드리지 않음) */
export function saveRating(key: string, r: Rating): Promise<void> {
  saving = saving
    .then(async () => {
      const now = Date.now()
      const log = await getKV<TranslateLogRow[]>(LOG_KEY, [])
      log.push({ d: dayKey(new Date(now)), at: now, key, r })
      await setKV(LOG_KEY, log.slice(-LOG_MAX))
      const recent = (await getKV<string[]>(RECENT_KEY, [])).filter((k) => k !== key)
      recent.push(key)
      await setKV(RECENT_KEY, recent.slice(-RECENT_MAX))
    })
    .catch(() => {})
  return saving
}
