import { db, setKV } from '@/db/db'
import type { AiNote, Word } from '@/data/types'
import type { MissSkill, WordMiss } from '@/srs/mistakes'

/*
 * 「Claude 에게 받은 외우는 법」 (12/22 사용자 요청): 자꾸 틀리는 단어를 모아 Claude 에게 묻고, 받은 답을 앱에 넣으면 카드에 그대로 나온다.
 * 앱 안에 AI 를 붙이지 않는다 (askClaude 와 같은 길: 질문을 공유하거나 복사). 그래서 「돌아오는 글」을 앱이 읽을 수 있어야 한다.
 *
 *   ① 고르기  pickForNotes   오답노트 자료에서 자꾸 틀리는 단어 (아직 안 고쳤고, 3번 넘게 틀렸거나 이틀 넘게 틀림)
 *   ② 묻기    buildNotesQuestion  단어 · 내 실수 · 답 양식을 한 글로. 양식은 JSON 하나 (Claude 앱의 코드 상자 복사 단추로 그대로 복사된다)
 *   ③ 읽기    readPackage → resolveNotes  받은 글에서 JSON 을 찾아 읽고 앱 단어와 잇는다. 답 전체를 붙여도, 따옴표가 둥글어도 읽는다
 *   ④ 넣기    saveNotes  Word.aiNote 에. 내 기록 쪽 칸이라 단어 자료를 다시 넣어도 남고 백업에 실린다
 *
 * 받은 글은 남이 쓴 글이다: 글자로만 그리고(HTML 로 넣지 않는다), 칸마다 길이를 자르고, 모르는 칸은 버린다.
 */

/** 양식 이름. 칸이 바뀌면 숫자를 올리고 readPackage 가 옛 이름도 읽게 한다 */
export const NOTES_FORMAT = 'notes-1'
/** 한 번에 묻는 단어 수: 답이 휴대폰에서 한 번에 복사될 길이 */
export const NOTES_BATCH = 15

const LIMIT = { tip: 140, why: 100, diff: 120, ox: 160, en: 200, ko: 120, w: 40, habit: 300 }

const POS: Record<string, string> = { n: '명사', v: '동사', adj: '형용사', adv: '부사', prep: '전치사', conj: '접속사', pron: '대명사', det: '한정사', num: '수사', int: '감탄사', modal: '조동사', phr: '구' }
const SKILL: Record<MissSkill, string> = { spelling: '철자', listening: '듣기', meaning: '뜻' }

/* ---------------- ① 고르기 ---------------- */

/** 그 단어를 다시 물을 만한가: 받은 요령이 없거나, 요령을 받은 뒤에도 또 틀렸다 */
const needsNote = (g: WordMiss) => !g.word.aiNote || g.last > g.word.aiNote.at

/**
 * 자꾸 틀리는 단어 고르기. 아직 안 고쳤고(오답노트 「고쳤어요」 전), 3번 넘게 틀렸거나 이틀 넘게 틀린 단어.
 * 요령을 받은 뒤로 안 틀린 단어는 뺀다. 순서: 요령이 아직 없는 단어 먼저, 여러 날 틀린 순, 많이 틀린 순.
 */
export function pickForNotes(groups: WordMiss[], n = NOTES_BATCH): { picked: WordMiss[]; total: number } {
  const all = groups
    .filter((g) => !g.fixed && (g.n >= 3 || g.days >= 2) && needsNote(g))
    .sort((a, b) => Number(!!a.word.aiNote) - Number(!!b.word.aiNote) || b.days - a.days || b.n - a.n || b.last - a.last)
  return { picked: all.slice(0, n), total: all.length }
}

/* ---------------- ② 묻기 ---------------- */

const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))]

/** Claude 에게 보낼 글: 단어와 내 실수, 쓰는 법, 답 양식 */
export function buildNotesQuestion(gs: WordMiss[]): string {
  const item = (g: WordMiss, i: number) => {
    const w = g.word
    // 빈칸이 바뀐 꼴이었으면 정답도 적는다: prefered (정답 preferred)
    const typed = uniq(g.rows.flatMap((r) => r.typed.map((t) => (r.answers?.[t] ? `${t} (정답 ${r.answers[t]})` : t))))
    const confused = uniq(g.rows.flatMap((r) => r.confusedWith))
    const mixed = uniq(g.rows.flatMap((r) => r.mixed.map((m) => (m.lemma ? `${m.ko.split(/[;,]/)[0]}(${m.lemma})` : m.ko.split(/[;,]/)[0]))))
    return [
      `${i + 1}. id: ${w.id}`,
      `   ${w.lemma} (${POS[w.pos] ?? w.pos}${w.level ? `, ${w.level}` : ''}), 뜻: ${w.ko}`,
      `   ${g.n}번 틀림 (${g.rows.map((r) => `${SKILL[r.skill]} ${r.n}`).join(', ')})${g.days > 1 ? `, ${g.days}일에 걸쳐` : ''}`,
      ...(typed.length ? [`   내가 쓴 철자: ${typed.join(', ')}`] : []),
      ...(confused.length ? [`   대신 고른 비슷한 단어: ${confused.join(', ')}`] : []),
      ...(mixed.length ? [`   헷갈린 뜻: ${mixed.join(', ')}`] : []),
      ...(w.hook ? [`   앱에 이미 있는 요령: ${w.hook.ko}`] : []),
      ...(w.mnemonic ? [`   내가 적어 둔 메모: ${w.mnemonic}`] : []),
      // 받은 뒤에 또 틀렸을 때만 「보고도 또 틀렸어요」 (12/24 QA M4: 받은 뒤로 안 틀린 단어에도 그렇게 적었다)
      ...(w.aiNote ? [g.last > w.aiNote.at ? `   전에 받은 요령(이걸 보고도 또 틀렸어요, 다른 방법으로): ${w.aiNote.tip}` : `   전에 받은 요령: ${w.aiNote.tip}`] : []),
    ].join('\n')
  }
  return [
    'DET 135점을 준비하고 있어요. 단어 앱에서 자꾸 틀리는 단어들이에요. 단어마다 더 쉽게 외우는 법을 만들어 주세요.',
    '답은 앱에 그대로 붙여 넣어 카드에 띄울 거예요. 맨 아래 양식을 꼭 지켜 주세요.',
    '',
    '[단어]',
    ...gs.map(item),
    '',
    '[쓰는 법] 모두 한국어로, 짧게.',
    `- tip (꼭): 외우는 요령 한 줄, 60자 안. 내 실수에 맞춰 주세요. 철자를 틀렸으면 틀린 자리를 짚는 쪼개기나 글자 요령, 뜻을 헷갈렸으면 두 말을 가르는 기준, 듣기를 틀렸으면 소리 요령.`,
    '- why: 내가 왜 틀리는 것 같은지 한 줄, 40자 안.',
    '- vs: 헷갈린 단어가 있을 때만. 그 단어 w 와 차이 diff 한 줄. 많아야 2개.',
    '- ox: 틀리기 쉬운 쓰임이 있을 때만. 맞는 영어 문장 o 와 틀린 영어 문장 x, 짧게.',
    '- ex: DET 에 나올 법한 영어 예문 en 하나와 해석 ko.',
    '- 어원은 확실할 때만 쓰고, 지어내지 마세요. 소리로 만든 연상이면 tip 끝에 (소리 놀이)라고 붙여 주세요.',
    '- 「앱에 이미 있는 요령」과 「전에 받은 요령」은 되풀이하지 말고 다른 방법으로.',
    '- habit: 목록 전체에서 보이는 내 실수 버릇을 한두 문장으로.',
    '',
    '[답 양식] 아래 모양의 JSON 하나만 코드 상자에 담아 주세요. id 는 위에 적힌 그대로, 없는 칸은 빼세요. 코드 상자 밖에는 아무것도 쓰지 않아도 돼요.',
    '```json',
    `{"duo":"${NOTES_FORMAT}","notes":[{"id":"단어 id","tip":"…","why":"…","vs":[{"w":"…","diff":"…"}],"ox":{"o":"…","x":"…"},"ex":{"en":"…","ko":"…"}}],"habit":"…"}`,
    '```',
  ].join('\n')
}

/* ---------------- ③ 읽기 ---------------- */

export interface RawNote {
  key: string
  tip: string
  why?: string
  vs?: { w: string; diff: string }[]
  ox?: { o: string; x: string }
  ex?: { en: string; ko: string }
}

export interface NotesPackage {
  items: RawNote[]
  /** 요령이 비었거나 단어 이름이 없어 버린 줄 */
  dropped: { key: string; why: string }[]
  habit?: string
  /** 양식을 못 읽었을 때 화면에 보일 글 */
  error?: string
}

/** 받은 글 한 칸 다듬기: 제어 글자와 마크다운 표시를 지우고 한 줄로, 길면 자른다 */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== 'string' && typeof v !== 'number') return ''
  const s = String(v)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[*`]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  // 글자 단위로 자른다 (12/24 QA M9: 이모지 반쪽이 남아 끝에 「�」가 보였다)
  const cs = [...s]
  return cs.length > max ? `${cs.slice(0, max - 1).join('').trimEnd()}…` : s
}

/** 둥근 따옴표와 끝에 남은 쉼표 고치기 (휴대폰 자판이나 복사 과정에서 바뀐 것) */
const repair = (s: string) =>
  s
    .replace(/[\u201c\u201d\u201e\u201f\u2033]/g, '"')
    .replace(/,\s*([}\]])/g, '$1')

/** 글에서 JSON 후보를 순서대로: 코드 상자 안 → 처음 { 부터 마지막 } → 처음 [ 부터 마지막 ] */
function jsonCandidates(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(/```[a-zA-Z]*\s*([\s\S]*?)```/g)) out.push(m[1])
  const cut = (open: string | RegExp, close: string) => {
    const a = typeof open === 'string' ? text.indexOf(open) : text.search(open)
    const b = text.lastIndexOf(close)
    if (a >= 0 && b > a) out.push(text.slice(a, b + 1))
  }
  // 앞말에 { 가 있어도 양식의 첫머리부터 (12/24 QA M2: 「아래 {양식}」 같은 말 때문에 [ ] 로만 읽혀 버릇 한 줄을 잃었다)
  cut(/\{\s*["\u201c]duo["\u201d]/, '}')
  cut('{', '}')
  cut('[', ']')
  return out
}

/** 묻는 글에 넣은 빈 양식(「단어 id」, 「…」)을 그대로 붙인 것인가 */
const isTemplate = (notes: unknown[]) => notes.length > 0 && notes.every((n) => isObj(n) && (n.id === '단어 id' || n.tip === '…'))

function tryParse(s: string): unknown {
  for (const t of [s, repair(s)]) {
    try {
      return JSON.parse(t.trim())
    } catch {
      /* 다음 후보 */
    }
  }
  return undefined
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

function rawNote(v: unknown): RawNote | { key: string; why: string } {
  if (!isObj(v)) return { key: '?', why: '줄 모양이 달라요' }
  const key = cleanText(v.id ?? v.w ?? v.word ?? v.lemma, 60)
  if (!key) return { key: '?', why: '단어 이름이 없어요' }
  const tip = cleanText(v.tip, LIMIT.tip)
  if (!tip) return { key, why: '요령(tip)이 비어 있어요' }
  const vs = (Array.isArray(v.vs) ? v.vs : isObj(v.vs) ? [v.vs] : [])
    .filter(isObj)
    .map((x) => ({ w: cleanText(x.w ?? x.word, LIMIT.w), diff: cleanText(x.diff, LIMIT.diff) }))
    .filter((x) => x.w && x.diff)
    .slice(0, 2)
  const ox = isObj(v.ox) ? { o: cleanText(v.ox.o, LIMIT.ox), x: cleanText(v.ox.x, LIMIT.ox) } : null
  const ex = isObj(v.ex) ? { en: cleanText(v.ex.en, LIMIT.en), ko: cleanText(v.ex.ko, LIMIT.ko) } : null
  const why = cleanText(v.why, LIMIT.why)
  return { key, tip, ...(why ? { why } : {}), ...(vs.length ? { vs } : {}), ...(ox?.o && ox.x ? { ox } : {}), ...(ex?.en ? { ex } : {}) }
}

/** 받은 글 읽기 (앱 단어와 잇기 전). Claude 답 전체를 붙여도, 코드 상자만 복사해도 된다 */
export function readPackage(text: string): NotesPackage {
  if (!text.trim()) return { items: [], dropped: [] }
  let list: unknown[] | null = null
  let habit = ''
  for (const c of jsonCandidates(text)) {
    const v = tryParse(c)
    const notes = Array.isArray(v) ? v : isObj(v) && Array.isArray(v.notes) ? v.notes : null
    // 답과 함께 묻는 글의 빈 양식까지 붙여 넣었으면 양식은 건너뛴다 (12/24 QA M2: 빈 양식이 먼저 읽혀 「…」를 버릇으로 넣었다)
    if (!notes || isTemplate(notes)) continue
    list = notes
    if (isObj(v)) habit = cleanText(v.habit, LIMIT.habit)
    break
  }
  if (!list) return { items: [], dropped: [], error: '양식을 읽지 못했어요. Claude 답에서 코드 상자의 복사 단추를 누르거나, 답 전체를 복사해서 붙여 넣어 주세요.' }
  const items: RawNote[] = []
  const dropped: NotesPackage['dropped'] = []
  for (const v of list.slice(0, 200)) {
    const r = rawNote(v)
    if ('tip' in r) items.push(r)
    else dropped.push(r)
  }
  return { items, dropped, ...(habit ? { habit } : {}) }
}

/** 받은 글이 가리키는 단어를 찾으려고 DB 에서 꺼낼 표제어 (id 의 # 앞, 소문자) */
export const lemmaOfKey = (key: string) => key.split('#')[0].trim().toLowerCase()

export interface ResolvedNotes {
  notes: { word: Word; note: AiNote }[]
  skipped: { key: string; why: string }[]
  habit?: string
  error?: string
}

/**
 * 읽은 줄을 앱 단어와 잇는다. id 가 그대로 맞으면 그 단어, 아니면 표제어로 찾는다 (Claude 가 id 대신 단어만 적었을 때).
 * 표제어가 같은 단어가 여럿이면(account 명사 · 동사): 방금 물어본 단어(asked) → 배우는 중인 단어 → 첫 단어.
 * 같은 단어가 두 번 나오면 뒤의 것.
 */
export function resolveNotes(pkg: NotesPackage, words: Word[], now = Date.now(), asked: ReadonlySet<string> = new Set()): ResolvedNotes {
  const byId = new Map(words.map((w) => [w.id, w]))
  const byLemma = new Map<string, Word[]>()
  for (const w of words) byLemma.set(w.lemma.toLowerCase(), [...(byLemma.get(w.lemma.toLowerCase()) ?? []), w])
  const out = new Map<string, { word: Word; note: AiNote }>()
  const skipped = [...pkg.dropped]
  for (const { key, ...rest } of pkg.items) {
    const same = byLemma.get(lemmaOfKey(key)) ?? []
    const word = byId.get(key) ?? same.find((w) => asked.has(w.id)) ?? same.find((w) => w.status === 'learning') ?? same[0]
    if (!word) {
      skipped.push({ key, why: '앱에 없는 단어예요' })
      continue
    }
    out.set(word.id, { word, note: { at: now, ...rest } })
  }
  return { notes: [...out.values()], skipped, ...(pkg.habit ? { habit: pkg.habit } : {}), ...(pkg.error ? { error: pkg.error } : {}) }
}

/* ---------------- ④ 넣기 ---------------- */

/** 「내 실수 버릇」 한두 줄 (오답노트 맨 위에 보여 준다) */
export interface AiHabit {
  at: number
  text: string
}
export const HABIT_KEY = 'aiHabit'
/** 방금 물어본 단어 id (받은 답에 id 가 빠졌을 때 품사를 가리려고) */
export const ASKED_KEY = 'aiNotesAsked'

/** 단어에 넣기. 넣은 단어 수를 돌려준다 */
export async function saveNotes(r: ResolvedNotes): Promise<number> {
  await db.transaction('rw', db.words, async () => {
    for (const { word, note } of r.notes) await db.words.update(word.id, { aiNote: note })
  })
  if (r.habit) await setKV(HABIT_KEY, { at: Date.now(), text: r.habit } satisfies AiHabit)
  return r.notes.length
}

/** 받은 요령 지우기 (단어 상세에서) */
export async function clearNote(wordId: string): Promise<void> {
  await db.words.update(wordId, { aiNote: undefined })
}
