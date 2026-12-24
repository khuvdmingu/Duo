import type { Example, PosAsked, Word } from './types'

/*
 * 뜻 번호 맞추기 (12/24, Duet V1)
 *
 * 뜻 그림(senseImg)·예문(s)·「다른 뜻」 카드(sense0…)는 뜻을 「몇 번째」로만 가리킨다. 그래서 뜻을 지우거나 순서를 바꾸면
 * 뜻 글만 바뀌고 번호는 그대로라, 그림이 다른 뜻 옆에 뜨고 카드가 엉뚱한 뜻을 물었다.
 * 뜻 목록을 바꾸는 곳(단어장 고치기·원본으로 되돌리기·단어 넣기·앱 단어 자료 다시 넣기)은 모두 여기서 옛 번호 → 새 번호를 구해 같이 옮긴다.
 *
 * 뜻 자리: 0 = 대표 뜻(ko), 1 = moreSenses[0] … (예문 s·senseImg 와 같은 번호. 카드의 sense 는 여기서 1 을 뺀 값)
 */

export type Senses = Pick<Word, 'ko' | 'moreSenses'>
interface Slot {
  ko: string
  pos?: string
}

/** 옛 뜻 자리 → 새 뜻 자리. 없어진 뜻은 undefined */
export type SlotMap = (number | undefined)[]

/** 뜻 토막 (쉼표로 나뉜 같은 뜻의 말, 괄호 뺌) */
export const koParts = (ko: string) => ko.split(/[,;]/).map((s) => s.replace(/\([^)]*\)/g, '').trim()).filter(Boolean)

/** 뜻 목록을 자리 순서대로. from 이 있으면(직접 고친 단어) 처음 뜻 글로 */
export function slotsOf(w: Senses & Partial<Pick<Word, 'pos' | 'senseFrom'>>, from = false): Slot[] {
  const all = [{ ko: w.ko, pos: w.pos }, ...(w.moreSenses ?? []).map((s) => ({ ko: s.ko, pos: s.pos ?? w.pos }))]
  return from && w.senseFrom ? all.map((s, i) => ({ ...s, ko: w.senseFrom![i] ?? s.ko })) : all
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim()

/**
 * 두 뜻 목록에서 같은 뜻끼리 짝짓기
 * 1) 글자와 품사가 같음 2) 글자가 같음 3) 뜻 토막이 겹침(「오류, 버그」 → 「버그」)
 * 4) byPlace: 다른 말로 바꿔 적은 뜻. 대표 뜻이거나 뜻 개수가 같을 때, 둘 다 짝이 없는 같은 자리
 * 5) 다른 뜻에 합쳐진 뜻(「벌레」·「버그」 → 「벌레, 버그」)은 합쳐진 자리로
 * to: 옛 자리 → 새 자리 · owner: 새 자리 → 그 자리의 원래 뜻(합쳐진 뜻 말고)
 */
export function matchSenses(before: Slot[], after: Slot[], byPlace = true): { to: SlotMap; owner: SlotMap } {
  const to: SlotMap = before.map(() => undefined)
  const owner: SlotMap = after.map(() => undefined)
  const link = (i: number, j: number) => {
    to[i] = j
    owner[j] = i
  }
  const pass = (same: (a: Slot, b: Slot) => boolean) =>
    before.forEach((a, i) => {
      if (to[i] !== undefined) return
      const j = after.findIndex((b, x) => owner[x] === undefined && same(a, b))
      if (j >= 0) link(i, j)
    })
  pass((a, b) => norm(a.ko) === norm(b.ko) && a.pos === b.pos)
  pass((a, b) => norm(a.ko) === norm(b.ko))
  const beforeParts = before.map((a) => koParts(a.ko))
  const afterParts = after.map((b) => koParts(b.ko))
  before.forEach((_, i) => {
    if (to[i] !== undefined) return
    let best = -1
    let most = 0
    after.forEach((_b, j) => {
      const n = owner[j] === undefined ? beforeParts[i].filter((p) => afterParts[j].includes(p)).length : 0
      if (n > most) [best, most] = [j, n]
    })
    if (best >= 0) link(i, best)
  })
  if (byPlace)
    before.forEach((_, i) => {
      if (to[i] === undefined && i < after.length && owner[i] === undefined && (i === 0 || before.length === after.length)) link(i, i)
    })
  before.forEach((_, i) => {
    if (to[i] !== undefined || !beforeParts[i].length) return
    const j = afterParts.findIndex((ps) => beforeParts[i].every((p) => ps.includes(p)))
    if (j >= 0) to[i] = j
  })
  return { to, owner }
}

/** 그림과 퀴즈 문장처럼 뜻 하나에 딸린 칸. senseImg 말고는 모두 대표 뜻의 것 */
const HEAD_KEYS = ['image', 'story', 'motion', 'memeImg', 'quiz'] as const
type Pics = Pick<Word, (typeof HEAD_KEYS)[number] | 'senseImg'>

/**
 * 뜻 자리마다 앱 자료의 어느 뜻에서 왔는지(owner)에 맞춰 그림을 놓는다.
 * - 대표 뜻이 앱의 대표 뜻이면 그림·이야기·퀴즈 문장을 그대로, 다른 뜻이 대표가 되었으면 그 뜻의 그림만 (앱 대표 뜻의 이야기와 문장은 안 맞으니 뺀다)
 * - 앱에 없던 뜻은 그림이 없다
 */
function picsAt(app: Partial<Word>, owner: SlotMap): Pics {
  const picOf = (k: number | undefined) => (k === undefined ? undefined : k === 0 ? (app.image?.src ?? app.story?.at(-1)) : app.senseImg?.[k])
  const senseImg: Record<string, string> = {}
  owner.forEach((k, j) => {
    const src = j > 0 ? picOf(k) : undefined
    if (src) senseImg[j] = src
  })
  const own = owner[0] === 0
  const src = own ? undefined : picOf(owner[0])
  return {
    image: own ? app.image : src ? { src, kind: 'scene' } : undefined,
    story: own ? app.story : undefined,
    motion: own ? app.motion : undefined,
    memeImg: own ? app.memeImg : undefined,
    quiz: own ? app.quiz : undefined,
    senseImg: Object.keys(senseImg).length ? senseImg : undefined,
  }
}

/** 값이 undefined 인 칸은 지운다 (백업은 「없는 칸」을 보고 앱 자료로 다시 채우지 않는다, load.ts slimWords) */
function clean<T extends object>(x: T): T {
  for (const k of Object.keys(x) as (keyof T)[]) if (x[k] === undefined) delete x[k]
  return x
}

/** 내가 넣은 문장 (load.ts 와 같은 기준: user 표시, 그 전 것은 해석이 없다) */
const mine = (e: Example) => !!e.user || !e.ko
const at = (e: Example, s: number): Example => ((e.s ?? 0) === s ? e : { ...e, s })

/** 「다른 품사 한 번 묻기」 기록의 열쇠 (srs/pos.ts senseKey 와 같은 꼴) */
const askKey = (ko: string) => `s:${ko}`

/**
 * 뜻 글을 바꿔 적으면 「다른 품사 한 번 묻기」 기록(posAsk)의 열쇠도 새 글로 옮긴다. 열쇠가 뜻 글이라서다
 * (12/24 QA: 옛 글로 남아, 이미 안다고 답한 뜻을 다시 묻고 그 뜻의 예문이 빈칸 문제에서 빠졌다).
 * 없어진 뜻의 기록은 그대로 둔다: 그 뜻을 다시 적으면 이어진다
 */
export function movePosAsk(asked: PosAsked[] | undefined, before: Senses, after: Senses, to: SlotMap): PosAsked[] | undefined {
  if (!asked?.length) return asked
  const renamed = new Map<string, string>()
  ;(before.moreSenses ?? []).forEach((s, i) => {
    const j = to[i + 1]
    const ko = j !== undefined && j > 0 ? after.moreSenses?.[j - 1]?.ko : undefined
    if (ko && ko !== s.ko) renamed.set(askKey(s.ko), askKey(ko))
  })
  if (!renamed.size) return asked
  // 두 뜻이 한 줄로 합쳐지면 열쇠가 겹친다: 나중에 답한 것 하나만 남긴다
  const byKey = new Map<string, PosAsked>()
  for (const a of asked) {
    const k = renamed.get(a.k) ?? a.k
    const had = byKey.get(k)
    if (!had || had.at <= a.at) byKey.set(k, { ...a, k })
  }
  return [...byKey.values()]
}

/**
 * 뜻 목록을 바꾼 단어: 그림·예문도 뜻을 따라간다. to 는 「다른 뜻」 카드를 옮길 때 쓴다 (srs/senseCards.ts)
 * - 지운 뜻의 앱 예문은 빠지고, 내가 넣은 문장은 대표 뜻으로 남긴다
 * - 지웠던 앱 뜻을 다시 적으면 그림과 예문도 돌아온다
 * app: 앱 단어 자료의 이 단어 (직접 넣은 단어는 없음 → 그림 칸은 그대로 둔다)
 */
export function editSenses(old: Word, next: Senses, app?: Partial<Word>): { word: Word; to: SlotMap } {
  const before = slotsOf(old)
  const from = slotsOf(old, true)
  const after = slotsOf({ pos: old.pos, ko: next.ko, moreSenses: next.moreSenses })
  const { to, owner } = matchSenses(before, after)
  const senseFrom = after.map((s, j) => (owner[j] === undefined ? s.ko : from[owner[j]!].ko))
  const examples = old.examples.flatMap((e) => {
    const s = to[e.s ?? 0]
    return s !== undefined ? [at(e, s)] : mine(e) ? [at(e, 0)] : []
  })
  const word: Word = { ...old, ko: next.ko, moreSenses: next.moreSenses, examples, userEdited: true, senseFrom, posAsk: movePosAsk(old.posAsk, old, next, to) }
  if (!app) return { word: clean(word), to }
  const inApp = matchSenses(slotsOf(app as Word), slotsOf(word, true), false).owner
  inApp.forEach((k, j) => {
    if (k === undefined || owner[j] !== undefined) return
    for (const e of app.examples ?? []) if ((e.s ?? 0) === k && !examples.some((x) => x.en === e.en)) examples.push(at(e, j))
  })
  return { word: clean({ ...word, ...picsAt(app, inApp) }), to }
}

/** 직접 고친 뜻·예문·그림을 앱 자료 그대로 되돌린다. 바꿔 적은 뜻은 처음 뜻 글로 짝지어 「다른 뜻」 카드도 제 뜻으로 돌아간다 */
export function revertSenses(w: Word, app: Partial<Word> & Pick<Word, 'ko' | 'examples'>): { word: Word; to: SlotMap } {
  const word: Word = { ...w, ...(Object.fromEntries([...HEAD_KEYS, 'senseImg', 'moreSenses', 'senseFrom'].map((k) => [k, undefined])) as Pics), ...app, userEdited: false }
  const to = matchSenses(slotsOf(w, true), slotsOf(word)).to
  word.posAsk = movePosAsk(w.posAsk, w, word, to)
  return { word: clean(word), to }
}

/**
 * 앱 단어 자료를 다시 넣을 때, 뜻을 직접 고쳐 앱 뜻을 덮지 않는 단어의 그림·예문 맞추기.
 * 12/24 전에 고친 단어(senseFrom 없음)는 번호가 이미 어긋나 있을 수 있어 예문 번호도 앱 자료와 견줘 바로잡는다
 */
export function alignToApp(w: Word, app: Partial<Word>): Pics & Pick<Word, 'examples' | 'senseFrom'> {
  const appSlots = slotsOf(app as Word)
  const { to, owner } = matchSenses(appSlots, slotsOf(w, true), false)
  if (w.senseFrom) return { ...picsAt(app, owner), examples: w.examples, senseFrom: w.senseFrom }
  const byText = [...owner]
  // 앱의 대표 뜻이 목록 어디에도 없으면, 대표 뜻을 다른 말로 바꿔 적은 것으로 본다
  if (owner[0] === undefined && to[0] === undefined) owner[0] = 0
  const examples = w.examples.flatMap((e) => {
    const a = app.examples?.find((x) => x.en === e.en)
    const s = e.s ?? 0
    const k = a ? to[a.s ?? 0] : undefined
    if (k !== undefined) return [at(e, k)]
    // 앱 예문인데 그 뜻이 목록에 없음: 그 자리가 다른 앱 뜻의 자리면 지운 뜻의 예문이고, 아니면 바꿔 적은 뜻의 예문이다
    if (s < owner.length && !(a && byText[s] !== undefined)) return [e]
    return mine(e) ? [at(e, 0)] : []
  })
  return { ...picsAt(app, owner), examples, senseFrom: slotsOf(w).map((s, j) => (owner[j] === undefined ? s.ko : appSlots[owner[j]!].ko)) }
}

/**
 * 앱 단어 자료를 다시 넣은 뒤 「다른 뜻」 카드가 갈 자리.
 * 목록에 없는 번호를 든 카드는 12/24 전에 뜻을 지우며 남은 것이다. 고치기 전, 곧 앱 목록의 번호로 보고 제 뜻을 찾아 준다
 */
export function slotsAfterLoad(old: Word, next: Word, app: Partial<Word>): SlotMap {
  const { to } = matchSenses(slotsOf(old), slotsOf(next))
  const appTo = matchSenses(slotsOf(app as Word), slotsOf(next, true), false).to
  return [...to, ...appTo.slice(to.length)]
}

/** 겹치는 두 뜻 글을 한 줄로: 한쪽이 다른 쪽을 품으면 긴 쪽 그대로, 아니면 적은 말 뒤에 없는 토막만 */
function joinKo(typed: string, old: string): string {
  const a = koParts(typed)
  const b = koParts(old)
  if (a.every((p) => b.includes(p))) return old
  return [typed, ...b.filter((p) => !a.includes(p))].join(', ')
}

/**
 * 이미 있는 단어에 뜻을 적어 넣을 때(단어 추가) 뜻 목록 합치기: 적은 뜻이 대표 뜻이 되고 원래 뜻은 하나도 지우지 않는다.
 * 같은 품사의 원래 뜻과 토막이 겹치면(「의회」 + 「의회, 의원」) 같은 뜻으로 보고 한 줄로 합친다
 */
export function addSenses(old: Senses, typed: Senses): Senses {
  const olds = [{ ko: old.ko }, ...(old.moreSenses ?? [])]
  const typedParts = koParts(typed.ko)
  const overlaps = (s: Slot) => !s.pos && koParts(s.ko).some((p) => typedParts.includes(p))
  const exact = olds.findIndex((s: Slot) => !s.pos && norm(s.ko) === norm(typed.ko))
  const hit = exact >= 0 ? exact : olds.findIndex(overlaps)
  const ko = hit >= 0 ? joinKo(typed.ko, olds[hit].ko) : typed.ko
  const seen = new Set([ko])
  // 원래 대표 뜻은 다른 뜻들 뒤로
  const more = [...olds.filter((_, i) => i > 0 && i !== hit), ...(hit === 0 ? [] : [olds[0]]), ...(typed.moreSenses ?? [])].filter((s) => {
    if (!s.ko || seen.has(s.ko)) return false
    seen.add(s.ko)
    return true
  })
  return { ko, moreSenses: more.length ? more : undefined }
}
