import type { Word } from '@/data/types'

/*
 * 단어의 꼴 표 (12/11 문장 만들기 1단계에서 해석 연습 `features/translate/round.ts` 안쪽 함수를 꺼냄).
 * formsOf · buildFormMap 은 해석 연습 때와 한 글자도 다르지 않다 — 해석 연습이 같은 문장을 고르는지는
 * wordForms.test.ts 의 지문 시험이 지킨다. 문장 만들기는 여기에 꼴 종류(formKinds)를 더해 쓴다.
 */

// 문장에서 배운 단어로 치지 않을 품사 (관사·대명사·전치사 같은 기능어)
export const FUNCTION_POS = new Set(['det', 'pron', 'prep', 'conj', 'exclam', 'num'])

/** 단어의 흔한 변화형 (복수·3인칭·과거·-ing·비교급 + 불규칙 변화) */
export function formsOf(w: Word): string[] {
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
export function buildFormMap(learned: Word[]): Map<string, Word> {
  const map = new Map<string, Word>()
  const ws = learned.filter((w) => w.level !== 'A1' && !FUNCTION_POS.has(w.pos) && w.lemma.length > 2)
  for (const w of ws) {
    const l = w.lemma.toLowerCase()
    if (!map.has(l)) map.set(l, w)
  }
  for (const w of ws) for (const f of formsOf(w)) if (!map.has(f)) map.set(f, w)
  return map
}

/* ---------------- 꼴 종류 (문장 만들기, 12/11) ---------------- */

/** 표제어와 다른 꼴: 복수 · 3인칭 단수 · 과거 · -ing · 과거분사 · 비교급/최상급 */
export type FormKind = 'pl' | '3sg' | 'past' | 'ing' | 'pp' | 'comp'

/** 꼴 표 한 칸: 이 모양이 어느 단어의 어떤 꼴인가 (kind 가 없으면 표제어 그대로) */
export interface FormEntry {
  id: string
  lemma: string
  /** 그 단어의 품사들 */
  pos: string[]
  kind?: FormKind
  /** 같은 모양이 과거이기도 하고 과거분사이기도 함 (made, decided): 앞말(have/be)로 가른다 */
  ppToo?: true
}

/**
 * 단어 하나의 꼴과 종류. 모양은 formsOf 와 같은 규칙으로 만들되 종류를 붙인다.
 * -s/-es/-ies: 품사가 명사만이면 pl, 동사만이면 3sg, 둘 다면 pl (문서 3.3) · -ed: past(+pp) · -ing: ing ·
 * 불규칙: verb [과거, 과거분사] · plural [복수] · compare [비교급, 최상급]. 영·미 다른 철자(forms)는 표제어로 본다
 */
export function formKinds(w: Word): [string, FormKind | undefined, boolean?][] {
  const l = w.lemma.toLowerCase()
  if (l.includes(' ')) return []
  const pos = new Set([w.pos, ...(w.posList ?? [])])
  const out: [string, FormKind | undefined, boolean?][] = [[l, undefined]]
  // 기능어(I · a · this …)와 한 글자 말은 꼴을 만들지 않는다 (I + s = is 처럼 엉뚱한 꼴이 생긴다)
  if (l.length < 2 || [...pos].every((p) => FUNCTION_POS.has(p))) return out
  const add = (f: string, k: FormKind | undefined, pp?: boolean) => {
    if (f && !out.some(([x, kk]) => x === f && kk === k)) out.push([f, k, pp])
  }
  const last = l.at(-1) ?? ''
  const cons = /[^aeiou]y$/.test(l)
  const isN = pos.has('n')
  const isV = pos.has('v')
  const sKind: FormKind = isV && !isN ? '3sg' : 'pl'
  const irrV = w.irr?.kind === 'verb'
  if (/(s|x|z|ch|sh)$/.test(l)) add(l + 'es', sKind)
  else if (cons) add(l.slice(0, -1) + 'ies', sKind)
  else add(l + 's', sKind)
  // go → goes, do → does (formsOf 는 gos 만 만든다. 해석 연습 동작을 바꾸지 않으려고 여기에만 더함)
  if (isV && /[^aeiou]o$/.test(l)) add(l + 'es', '3sg')
  if (isV) {
    const regPast = !irrV
    if (last === 'e') {
      if (regPast) add(l + 'd', 'past', true)
      add(l.slice(0, -1) + 'ing', 'ing')
    } else if (cons) {
      if (regPast) add(l.slice(0, -1) + 'ied', 'past', true)
      add(l + 'ing', 'ing')
    } else {
      if (regPast) add(l + 'ed', 'past', true)
      add(l + 'ing', 'ing')
      if (/^[^aeiou]*[aeiou][bdgmnprt]$/.test(l)) {
        if (regPast) add(l + last + 'ed', 'past', true)
        add(l + last + 'ing', 'ing')
      }
    }
  }
  if (pos.has('adj')) {
    if (last === 'e') (add(l + 'r', 'comp'), add(l + 'st', 'comp'))
    else if (cons) (add(l.slice(0, -1) + 'ier', 'comp'), add(l.slice(0, -1) + 'iest', 'comp'))
    else (add(l + 'er', 'comp'), add(l + 'est', 'comp'))
  }
  const irr = w.irr?.forms ?? []
  if (w.irr?.kind === 'verb') {
    const past = (irr[0] ?? '').split('/').map((x) => x.trim().toLowerCase())
    const pp = (irr[1] ?? '').split('/').map((x) => x.trim().toLowerCase())
    for (const f of past) add(f, 'past', pp.includes(f) || undefined)
    for (const f of pp) if (!past.includes(f)) add(f, 'pp')
  } else if (w.irr?.kind === 'plural') for (const f of irr) for (const x of f.split('/')) add(x.trim().toLowerCase(), 'pl')
  else if (w.irr?.kind === 'compare') for (const f of irr) for (const x of f.split('/')) add(x.trim().toLowerCase(), 'comp')
  const irrSet = new Set(irr.flatMap((f) => f.split('/')).map((x) => x.trim().toLowerCase()))
  for (const f of w.forms ?? []) if (!irrSet.has(f.toLowerCase())) add(f.toLowerCase(), undefined)
  return out
}

/**
 * 모든 단어의 모양 → 꼴 표 칸들 (문장 만들기). 해석 연습의 buildFormMap 과 달리 A1·기능어도 넣고,
 * 한 모양에 여러 단어가 걸리면 모두 남긴다 (표제어 그대로인 칸을 앞에).
 */
export function buildFormIndex(words: Word[]): Map<string, FormEntry[]> {
  const map = new Map<string, FormEntry[]>()
  for (const w of words) {
    const pos = [...new Set([w.pos, ...(w.posList ?? [])])]
    for (const [f, kind, pp] of formKinds(w)) {
      const e: FormEntry = { id: w.id, lemma: w.lemma.toLowerCase(), pos }
      if (kind) e.kind = kind
      if (pp) e.ppToo = true
      const xs = map.get(f)
      if (xs) xs.push(e)
      else map.set(f, [e])
    }
  }
  for (const xs of map.values()) xs.sort((a, b) => (a.kind ? 1 : 0) - (b.kind ? 1 : 0))
  return map
}

/* ---------------- 정답으로 받아 줄 다른 철자 (12/20 K1·K2·K5) ---------------- */

/** 영국식은 l 을 겹쳐 쓰는 동사 (travelled · cancelling). 규칙(…모음+l)으로 잡으면 controled · compeled 를 받게 되니 손으로 적는다 */
const L_DOUBLE = new Set(['cancel', 'travel', 'label', 'model', 'signal', 'level', 'channel', 'total', 'tunnel', 'fuel', 'dial', 'equal', 'quarrel', 'marvel', 'counsel', 'rival', 'pedal', 'shovel'])
/** 같은 칸의 「a/b」 이지만 뜻이나 쓰임이 갈려 서로 받지 않는 짝 (12/24 QA G2: born 자리에 borne, focuses(동사) 자리에 foci) */
const NOT_PAIRS = new Set(['born/borne', 'borne/born', 'foci/focuses', 'focuses/foci', 'indices/indexes', 'indexes/indices', 'media/mediums', 'mediums/media'])

/**
 * 이 꼴 자리에서 정답으로 받아 줄 다른 철자 (소문자, target 은 뺌). 받는 것은 둘뿐:
 *  - 같은 칸의 불규칙형 「a/b」 (burned/burnt). 다른 칸의 꼴(began 자리에 begun, good 자리에 better)은 넣지 않는다.
 *    표제어 자리(fish 자리에 fishes, spit 자리에 spat)와 be 의 was/were(주어 따라 갈림)는 빼고
 *  - 사람이 확인한 영·미 철자(forms 중 불규칙형이 아닌 것 = spelling-variants.json)의 같은 꼴 (flavours ↔ flavors)
 * misspell.ts 의 spellingVariants(넉넉한 규칙)는 틀린 보기 거르기에만 쓴다 — 여기서는 쓰지 않는다
 */
export function acceptAlts(w: Word, target: string): string[] {
  const t = target.toLowerCase()
  const lemma = w.lemma.toLowerCase()
  // 비교급(older/elder, farther/further)은 뜻이 갈려서 짝으로 받지 않는다 (12/24 QA G2)
  const groups = w.irr?.kind === 'compare' ? [] : (w.irr?.forms ?? []).map((g) => g.split('/').map((x) => x.trim().toLowerCase()))
  const irrAll = new Set((w.irr?.forms ?? []).flatMap((g) => g.split('/')).map((x) => x.trim().toLowerCase()))
  // t 가 들어 있는 칸마다 같이 들어 있는 꼴만 (12/24 QA G1: get 「got」·「got/gotten」에서 과거형 got 자리에 gotten 을 받았다.
  // 과거분사 gotten 자리의 got 은 그대로 받는다)
  const inT = groups.filter((g) => g.includes(t))
  const out = new Set<string>(t === lemma || lemma === 'be' ? [] : inT.flat().filter((x) => inT.every((g) => g.includes(x)) && !NOT_PAIRS.has(`${t}/${x}`)))
  // 영국식 겹 l (cancelled ↔ canceled, travelling ↔ traveling): 확인한 동사만 (12/24 QA G3: K1 뒤로 짝 표에 없어 틀렸다고 했다)
  if (L_DOUBLE.has(lemma))
    for (const end of ['ed', 'ing'])
      if (t === `${lemma}l${end}`) out.add(`${lemma}${end}`)
      else if (t === `${lemma}${end}`) out.add(`${lemma}l${end}`)
  // 표제어와 확인한 다른 철자마다 꼴 표를 만들고, target 과 같은 종류 · 같은 순번의 꼴을 짝으로 (띄어 쓴 표제어는 그대로 한 칸)
  const spells = [...new Set([lemma, ...(w.forms ?? []).map((f) => f.toLowerCase())])].filter((f) => f === lemma || !irrAll.has(f))
  const tables = spells.map((l) => {
    const xs = formKinds({ ...w, lemma: l, forms: [] })
    return xs.length ? xs : ([[l, undefined]] as ReturnType<typeof formKinds>)
  })
  const rankOf = (xs: ReturnType<typeof formKinds>, i: number) => xs.slice(0, i).filter(([, k]) => k === xs[i][1]).length
  const hit = tables.map((xs) => xs.findIndex(([f]) => f === t)).map((i, ti) => (i < 0 ? null : { kind: tables[ti][i][1], rank: rankOf(tables[ti], i) })).find(Boolean)
  if (hit && spells.length > 1)
    for (const xs of tables) {
      const same = xs.filter(([, k]) => k === hit.kind)
      const v = same[hit.rank] ?? same[0]
      if (v) out.add(v[0])
    }
  out.delete(t)
  return [...out]
}

/** 모든 단어의 「같은 자리에서 받아 줄 다른 철자」 짝 표 (문장 만들기 채점, 모양 → 다른 철자들) */
export function variantPairs(words: Word[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>()
  for (const w of words) {
    // 확인한 다른 철자도 a/b 불규칙형도 없는 단어는 짝이 없다 (대부분이라 건너뛴다)
    if (!w.forms?.length && !w.irr?.forms.some((g) => g.includes('/')) && !L_DOUBLE.has(w.lemma.toLowerCase())) continue
    const shapes = new Set([w.lemma, ...(w.forms ?? [])].map((f) => f.toLowerCase()).flatMap((l) => formKinds({ ...w, lemma: l, forms: [] }).map(([f]) => f).concat(l)))
    const lemma = w.lemma.toLowerCase()
    const irr = new Set((w.irr?.forms ?? []).flatMap((g) => g.split('/')).map((x) => x.trim().toLowerCase()))
    for (const f of shapes)
      for (const a of acceptAlts(w, f)) {
        // 문장 만들기는 짝을 양쪽으로 본다: 표제어와 같은 불규칙형(fishes → fish, spat → spit)은 거꾸로 fish 자리에 fishes 를 받게 되니 뺀다
        if (a === lemma && irr.has(a)) continue
        ;(map.get(f) ?? map.set(f, new Set()).get(f)!).add(a)
        // 거꾸로 짝은 a 가 이 단어의 꼴 표에 없을 때만 (있으면 a 자리의 짝은 a 를 부를 때 따로 정해진다.
        // 12/24 QA G1: gotten 자리의 got 을 거꾸로 넣어 got 자리에 gotten 을 받았다)
        if (!shapes.has(a)) (map.get(a) ?? map.set(a, new Set()).get(a)!).add(f)
      }
  }
  return map
}
