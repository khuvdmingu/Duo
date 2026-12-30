import { allWords } from '@/db/db'
import { KNOWN_STABILITY_DAYS, type CardRow, type PosAsked, type Word } from '@/data/types'

/*
 * 품사가 여러 개인 단어 (12/23, docs/handoff/pos-senses.md)
 *
 * 단어 자료에서 품사가 갈리는 꼴은 둘이다.
 *  - 한 줄 안의 다른 품사 뜻: charge#n 「요금」 + 동사 뜻 「청구하다」 (moreSenses[i].pos)
 *  - 같은 표제어의 다른 줄: address#n 「주소」 / address#v 「다루다」 (id 가 다르다)
 *
 * 여기서 정하는 것 (화면도 DB 쓰기도 없는 규칙만. DB 를 쓰는 쪽은 posAsk.ts)
 *  ① 뜻 카드 앞면에 품사를 보일 단어: 품사가 둘 이상 (posFront)
 *  ② 대표 뜻이 단단해진 뒤 한 번 물어볼 것: 나머지 뜻 (pickPosAsk 의 sense).
 *     12/31 「대표 뜻 먼저」(srs/depth.ts): 나머지 뜻을 배우는 때(2단계)에만 묻고, 같은 품사의 다른 뜻도 묻는다. 자주 쓰는 뜻부터, 드문 뜻은 건너뛴다
 *  ③ 빈칸 문장으로 돌려 낼 다른 품사 예문: 뜻 줄기가 같거나, 안다고 확인된 뜻 (fillSenses)
 *  ④ 같은 표제어의 다른 품사 줄인데 뜻 줄기가 같은 것: 한 번 물어 알면 「원래 앎」으로 (pickPosAsk 의 twin)
 *
 * 「뜻 줄기가 같다」는 한글 뜻 끝의 「하다, 적인, 의」 같은 말을 떼고 견주는 어림이다 (대답 / 대답하다).
 * 틀리게 묶여도 잃는 것은 「한 번 묻기」 한 번뿐이라 어림으로 둔다. 자료에 사람이 확인한 표시를 넣는 길은 인계 문서 4장
 */

/** 한글 뜻 끝에서 떼는 말 (긴 것부터) */
const SUFFIXES = ['하게하다', '시키다', '해지다', '스럽게', '스러운', '적으로', '하다', '되다', '지다', '적인', '로운', '롭게', '하게', '이다', '적', '한', '된', '히', '의', '인', '게']

/** 뜻 글을 풀이 낱말로: 쉼표, 가운뎃점, 슬래시로 나누고 괄호와 물결표, 띄어쓰기를 뗀다 */
const glossParts = (ko: string): string[] =>
  ko
    .replace(/\([^)]*\)|\[[^\]]*\]/g, '')
    .split(/[,;·/]/)
    .map((p) => p.replace(/[~…\s]/g, ''))
    .filter(Boolean)

/** 풀이 낱말의 줄기: 끝말을 떼고 두 글자 넘게 남을 때만 뗀다 (「의」만 남는 일을 막는다) */
export function koStem(part: string): string {
  for (const s of SUFFIXES) if (part.endsWith(s) && part.length - s.length >= 2) return part.slice(0, -s.length)
  return part
}

/** 두 뜻 글이 품사만 바꾼 같은 뜻인가 (대답 / 대답하다, 어른 / 성인의 는 다름) */
export function sameStem(a: string, b: string): boolean {
  const xs = glossParts(a).map(koStem)
  const ys = glossParts(b).map(koStem)
  return xs.some((x) => ys.some((y) => x === y || (Math.min(x.length, y.length) >= 2 && (x.startsWith(y) || y.startsWith(x)))))
}

/* ---------------- 같은 표제어의 다른 줄 ---------------- */

type Row = Pick<Word, 'id' | 'pos' | 'status' | 'source'>
let index: Map<string, Row[]> | null = null
let loading: Promise<void> | null = null

/** Oxford 단어와 품사만 달리 겹쳐서 빼 둔 시작용 단어는 줄로 치지 않는다 (load.ts ensureOxford) */
const counts = (w: Row) => !(w.source === 'seed' && w.status === 'suspended')

/** 표제어별 품사 색인을 읽는다 (학습 화면을 열 때 한 번. 카드 앞면이 기다리지 않고 바로 그리게) */
export function loadPosIndex(): Promise<void> {
  loading ??= allWords()
    .then((ws) => {
      const m = new Map<string, Row[]>()
      for (const w of ws) (m.get(w.lemma) ?? m.set(w.lemma, []).get(w.lemma)!).push({ id: w.id, pos: w.pos, status: w.status, source: w.source })
      index = m
    })
    .finally(() => {
      loading = null
    })
  return loading
}
export const posIndexReady = (): boolean => !!index

/** 같은 표제어의 다른 줄이 가진 품사 (색인을 아직 못 읽었으면 빈 목록) */
export function siblingPosOf(word: Pick<Word, 'id' | 'lemma' | 'pos'>): string[] {
  const rows = index?.get(word.lemma) ?? []
  return [...new Set(rows.filter((r) => r.id !== word.id && r.pos !== word.pos && counts(r)).map((r) => r.pos))]
}

/* ---------------- ① 앞면 품사 표시 ---------------- */

export interface PosFront {
  /** 지금 묻는 품사 */
  pos: string
  /** 이 단어가 더 쓰이는 품사 */
  others: string[]
}

const real = (p: string | undefined): p is string => !!p && p !== 'x'

/**
 * 뜻 카드 앞면에 품사를 보일 단어인가: 품사가 둘 이상일 때만.
 * 하나뿐인 단어에까지 보이면 품사가 뜻의 단서가 되기만 하고, 「이 표가 보이면 품사가 더 있다」는 신호가 사라진다
 */
export function posFront(word: Pick<Word, 'pos' | 'posList' | 'moreSenses'>, siblingPos: string[] = []): PosFront | null {
  if (!real(word.pos)) return null
  const all = [...(word.posList ?? []), ...(word.moreSenses ?? []).map((s) => s.pos), ...siblingPos]
  const others = [...new Set(all.filter(real))].filter((p) => p !== word.pos)
  return others.length ? { pos: word.pos, others } : null
}

/* ---------------- ②④ 한 번 묻기 ---------------- */

export const senseKey = (ko: string): string => `s:${ko}`
export const twinKey = (wordId: string): string => `w:${wordId}`

export type PosAsk =
  /** 이 단어의 나머지 뜻 (moreSenses[sense]). same: 대표 뜻과 품사가 같은 뜻 (12/31) */
  | { kind: 'sense'; key: string; sense: number; pos: string; ko: string; same?: boolean }
  /** 같은 표제어의 다른 품사 줄 (뜻 줄기가 같고 아직 안 배운 단어) */
  | { kind: 'twin'; key: string; word: Word }

/** 하루, 한 판에 묻는 수의 위 끝: 복습 사이에 끼는 물음이라 적게 */
export const POS_ASK_PER_DAY = 6
export const POS_ASK_PER_SESSION = 3
/** 나머지 뜻을 배우는 때(2단계)의 위 끝: 새 단어가 줄어든 자리에서 뜻을 넓히는 때라 조금 더 묻는다 */
export const DEEP_ASK_PER_DAY = 10
export const DEEP_ASK_PER_SESSION = 4

/** 뜻의 쓰임 등급: 1 자주 · 2 가끔 · 3 드묾. 등급이 없는 뜻(직접 적은 뜻)은 가끔으로 본다 */
export const useOf = (s: { f?: 1 | 2 | 3 }): 1 | 2 | 3 => s.f ?? 2

/**
 * 물어볼 만큼 대표 뜻이 단단한가: 「익힘」과 같은 기준(두 번 넘게 답했고 안정도 7일).
 * 「알아요」로 뺀 단어는 확인을 맞혀 졸업한 때부터 (복습 횟수는 한 번이지만 안다고 확인된 단어다)
 */
export const ripeForAsk = (c: Pick<CardRow, 'skill' | 'fsrs' | 'grad'>): boolean =>
  c.skill === 'meaning' && (c.fsrs.reps >= 2 || !!c.grad) && c.fsrs.stability >= KNOWN_STABILITY_DAYS

const askedKeys = (word: Pick<Word, 'posAsk'>): Set<string> => new Set((word.posAsk ?? []).map((a: PosAsked) => a.k))

/**
 * 이 단어에서 지금 물어볼 것 하나 (없으면 null). 한 번 물은 것은 답이 무엇이든 다시 묻지 않는다.
 * siblings: 같은 표제어의 다른 줄. senseCards: 이미 「다른 뜻」 카드가 있는 뜻 번호.
 * opts.senses: 나머지 뜻도 묻나 (false 면 품사만 다른 같은 뜻의 줄만 묻는다. 1단계)
 */
export function pickPosAsk(word: Word, siblings: Word[], senseCards: Iterable<number> = [], opts: { senses?: boolean } = {}): PosAsk | null {
  const asked = askedKeys(word)
  const have = new Set(senseCards)
  const sibs = siblings.filter((s) => s.id !== word.id && counts(s))
  const sibPos = new Set(sibs.map((s) => s.pos))
  // 자주 쓰는 뜻부터 (등급이 같으면 적힌 순서: 뜻 목록이 이미 많이 쓰이는 순이다). 드문 뜻은 묻지 않는다 (12/31)
  const more = opts.senses === false ? [] : (word.moreSenses ?? []).map((s, i) => ({ s, i })).sort((a, b) => useOf(a.s) - useOf(b.s) || a.i - b.i)
  for (const { s, i } of more) {
    if (useOf(s) >= 3) continue
    const other = real(s.pos) && s.pos !== word.pos
    // 그 품사가 따로 줄로 있으면(address#v) 그 줄이 맡는다
    if (other && sibPos.has(s.pos!)) continue
    if (have.has(i) || asked.has(senseKey(s.ko))) continue
    // 품사만 바꾼 같은 뜻(대답 / 대답하다)은 묻지 않는다: 대표 뜻을 알면 아는 뜻이다.
    // 대표 뜻이 아닌 뜻과만 줄기가 같은 것(strike 「치다」 + 「파업하다」의 명사 「파업」)은 묻는다 (12/25 결정 「가」, fillSenses 와 같은 기준)
    if (sameStem(word.ko, s.ko)) continue
    return { kind: 'sense', key: senseKey(s.ko), sense: i, pos: other ? s.pos! : word.pos, ko: s.ko, ...(other ? {} : { same: true }) }
  }
  for (const sib of sibs) {
    if (sib.pos === word.pos || sib.status !== 'new' || !sib.ko) continue
    if (asked.has(twinKey(sib.id)) || !sameStem(word.ko, sib.ko)) continue
    return { kind: 'twin', key: twinKey(sib.id), word: sib }
  }
  return null
}

/**
 * 「한 번 묻기」에서 몰라서 만든 「다른 뜻」 카드인가 (직접 「+ 이 뜻도 외우기」로 만든 카드와 가른다).
 * 물어서 만든 카드의 기록은 ok 가 false 이거나, 그 뒤 자리 잡아 okAt 이 붙어 있다. 물었을 때 안 뜻(ok, okAt 없음)에는 카드가 없다
 */
export function askMade(word: Pick<Word, 'moreSenses' | 'posAsk'> | undefined, sense: number | undefined): boolean {
  const s = sense === undefined ? undefined : word?.moreSenses?.[sense]
  if (!s) return false
  const k = senseKey(s.ko)
  return !!word?.posAsk?.some((a) => a.k === k && (!a.ok || a.okAt !== undefined))
}

/** 물은 결과를 단어의 기록에 더한다 (같은 것을 다시 적으면 새 것으로 바꾼다) */
export function withPosAsk(word: Pick<Word, 'posAsk'>, key: string, ok: boolean, at: number): PosAsked[] {
  return [...(word.posAsk ?? []).filter((a) => a.k !== key), { k: key, at, ok }]
}

/**
 * 「다른 뜻」 카드가 자리 잡았다: 그 뜻을 「아는 뜻」으로 적는다.
 * 물었을 때 몰라서 만든 카드면 물은 시각(at)은 그대로 두고 자리 잡은 시각(okAt)을 더한다
 * (12/25: at 을 새로 쓰면, 물은 날까지 되돌릴 때 그 카드를 못 찾아 남겼다. srs/reset.ts)
 */
export function withPosLearned(word: Pick<Word, 'posAsk'>, key: string, at: number): PosAsked[] {
  const old = (word.posAsk ?? []).find((a) => a.k === key)
  return [...(word.posAsk ?? []).filter((a) => a.k !== key), old && !old.ok ? { k: key, at: old.at, ok: true, okAt: at } : { k: key, at, ok: true }]
}

/* ---------------- ③ 빈칸 문장 돌려 내기 ---------------- */

/**
 * 빈칸 문장으로 내도 되는 다른 품사 뜻 번호 (moreSenses 색인).
 * 빈칸 카드는 한글 뜻을 보고 단어를 쓰는 카드라, 모르는 뜻을 단서로 내면 철자를 알아도 틀린다. 그래서
 *  - 대표 뜻과 품사만 바꾼 같은 뜻(대답 / 대답하다)은 바로 낸다
 *  - 뜻이 다른 것은 안다고 확인된 뒤에만: 「한 번 묻기」에서 알았거나, 그 뜻 카드가 자리 잡았을 때 (posAsk 의 ok)
 * 대표 뜻이 아닌 같은 품사 뜻과만 줄기가 같은 것(strike 「치다」 + 「파업하다」의 명사 「파업」)도 뜻이 다른 쪽이다 (12/24).
 * 예전엔 이것도 바로 냈는데, 같은 품사의 다른 뜻은 앱이 따로 묻지 않아서 배운 적 없는 뜻이 단서로 나갔다.
 * 그 품사가 따로 줄로 있으면 그 줄의 빈칸 카드가 맡는다
 */
export function fillSenses(word: Pick<Word, 'pos' | 'ko' | 'moreSenses' | 'posAsk'>, siblingPos: string[] = []): number[] {
  const more = word.moreSenses ?? []
  if (!more.some((s) => real(s.pos) && s.pos !== word.pos)) return []
  const ok = new Set((word.posAsk ?? []).filter((a) => a.ok).map((a) => a.k))
  return more.flatMap((s, i) => {
    if (!real(s.pos) || s.pos === word.pos || siblingPos.includes(s.pos)) return []
    return ok.has(senseKey(s.ko)) || sameStem(word.ko, s.ko) ? [i] : []
  })
}
