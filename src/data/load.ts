import { db, getKV, setKV } from '@/db/db'
import { DEFAULT_SETTINGS, type Example, type Level, type Word } from './types'
import { SEED, SEED_VERSION } from './seed'
import { alignToApp, movePosAsk, slotsAfterLoad } from './senses'
import { basePriority } from '@/srs/progress'
import { moveSenseCards } from '@/srs/senseCards'

/** "뜻1; 뜻2; n:뜻3" → 대표 뜻 + 나머지 뜻(품사가 다르면 표시) */
export function parseSenses(text: string, pos: string): { ko: string; moreSenses?: Word['moreSenses'] } {
  const parts = text.split(';').map((s) => s.trim()).filter(Boolean)
  const senses = parts.map((p) => {
    const m = p.match(/^(n|v|adj|adv|prep|conj|pron|det|exclam|num|phr):\s*(.+)$/)
    return m ? { pos: m[1], ko: m[2] } : { pos, ko: p }
  })
  const [first, ...rest] = senses
  return { ko: first?.ko ?? '', moreSenses: rest.length ? rest.map((s) => (s.pos === pos ? { ko: s.ko } : s)) : undefined }
}

export function parseSeed(text: string): Word[] {
  const now = Date.now()
  return text
    .trim()
    .split('\n')
    .map((line, i) => {
      const [lemma, pos, level, senses, example, exampleKo] = line.split('|').map((s) => s.trim())
      return {
        id: `${lemma}#${pos}`,
        lemma,
        pos,
        level: level as Level,
        ...parseSenses(senses, pos),
        examples: example ? [{ en: example, ko: exampleKo || undefined }] : [],
        source: 'seed',
        status: 'new',
        priority: basePriority(level as Level, i, DEFAULT_SETTINGS.goalLevels),
        addedAt: now,
      } satisfies Word
    })
}

let seeding: Promise<void> | null = null

/** 처음 실행하거나 시작용 단어가 바뀌었을 때 없는 단어만 넣는다 (진도는 건드리지 않음) */
export function ensureSeed(): Promise<void> {
  seeding ??= db.transaction('rw', db.words, db.kv, async () => {
    const v = await getKV<number>('seedVersion', 0)
    if (v >= SEED_VERSION) return
    const words = parseSeed(SEED)
    const existing = new Map((await db.words.bulkGet(words.map((w) => w.id))).filter(Boolean).map((w) => [w!.id, w!]))
    await db.words.bulkAdd(words.filter((w) => !existing.has(w.id)))
    // 이미 있는 시작용 단어는 내용(뜻·예문·수준)만 새로 고치고 진도는 그대로 둔다
    for (const w of words) {
      const old = existing.get(w.id)
      if (old && old.source === 'seed') {
        // 내가 넣은 문장(user 표시)은 늘 남긴다. 그 밖엔 예전 규칙대로 (Duet B4)
        const userExamples = old.examples.filter((e) => !w.examples.some((x) => x.en === e.en) && (e.user || e.en !== old.examples.at(-1)?.en))
        // 단어장에서 직접 고친 뜻은 덮어쓰지 않는다 — ensureOxford 와 같은 규칙 (Duet B4)
        await db.words.update(w.id, { ...(old.userEdited ? {} : { ko: w.ko, moreSenses: w.moreSenses }), level: w.level, examples: [...userExamples, ...w.examples] })
      }
    }
    await setKV('seedVersion', SEED_VERSION)
  }).catch((e) => {
    // 실패를 쥐고 있지 않는다: 앱을 다시 켜지 않아도 다음에 부르면 또 해 본다 (12/28 Duet Q11)
    seeding = null
    throw e
  })
  return seeding
}

/** 예문에서 [목표 단어] 를 찾는다. 없으면 표제어 */
export function targetOf(example: string | undefined, lemma: string): { before: string; target: string; after: string } {
  if (example) {
    const m = example.match(/^(.*?)\[(.+?)\](.*)$/)
    if (m) return { before: m[1], target: m[2], after: m[3] }
  }
  return { before: '', target: lemma, after: '' }
}

/** 가리면 문장을 읽을 수 없는 흔한 말 (hideAnswer) */
const KEEP = new Set('a an the to of in on at by for from with as and or but if so than that this these those it its he him his she her they them their we us our you your i me my be is are was were been am do does did have has had not no will would can could may might must shall should who what which when where how there here all one up out'.split(' '))

/** 빈칸 문제에서 문장의 다른 자리에 그대로 보이는 정답도 가린다 (12/28: The ne__ for clean water is greater than the need for new phones) */
export function hideAnswer(t: { before: string; target: string; after: string }): { before: string; target: string; after: string } {
  const w = t.target.toLowerCase()
  if (KEEP.has(w) || !/^[a-z]/i.test(w)) return t
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu')
  return { ...t, before: t.before.replace(re, '____'), after: t.after.replace(re, '____') }
}

export function plainExample(example: string): string {
  return example.replace(/\[(.+?)\]/g, '$1')
}

/**
 * 직접 넣은 문장에서 단어를 찾아 [대괄호]로 표시한다 (활용형도: abandon → abandoned, study → studied, stop → stopping)
 * 12/20 Q1: 예전엔 어간으로 시작하는 첫 낱말을 잡아 be → [But], die → [did], age → [again] 이 됐다.
 * 규칙 활용형을 긴 것부터 정확히 맞추고, 못 찾을 때만 느슨하게(어간 4글자 이상일 때만) 찾는다
 */
export function markTarget(sentence: string, lemma: string): string {
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const l = lemma.toLowerCase()
  const last = l.at(-1) ?? ''
  const forms = new Set([l, `${l}s`, `${l}es`, `${l}ed`, `${l}ing`, `${l}er`, `${l}est`])
  if (l.endsWith('e')) for (const x of ['d', 's', 'r', 'st']) forms.add(l + x)
  if (l.endsWith('e') && !l.endsWith('ee')) forms.add(`${l.slice(0, -1)}ing`)
  if (l.endsWith('ie')) forms.add(`${l.slice(0, -2)}ying`)
  if (/[^aeiou]y$/.test(l)) for (const x of ['ies', 'ied', 'ier', 'iest']) forms.add(l.slice(0, -1) + x)
  if (/[^aeiou][aeiou][bdgklmnprt]$/.test(l)) for (const x of ['ed', 'ing', 'er', 'est']) forms.add(l + last + x)
  const exact = new RegExp(`\\b(${[...forms].sort((a, b) => b.length - a.length).map(esc).join('|')})\\b`, 'i')
  if (exact.test(sentence)) return sentence.replace(exact, '[$1]')
  // 불규칙형(began, went …)은 예전처럼 느슨하게. 어간이 짧으면 다른 낱말을 잡으니 하지 않는다
  const stem = l.replace(/e$/, '')
  if (stem.length < 4) return sentence
  const loose = new RegExp(`\\b(${esc(stem)}[a-z]*)\\b`, 'i')
  return loose.test(sentence) ? sentence.replace(loose, '[$1]') : sentence
}

/* ---------------- Oxford 5000 ---------------- */

/** 빌드가 만든 oxford.generated.json 의 한 단어 (Oxford 수준 + 단어 원본 DB) */
interface OxWord {
  id: string
  lemma: string
  pos: string[]
  /** 영·미 다른 철자 (12/10 Q3) */
  alt?: string[]
  level: Level
  list: '3000' | '5000'
  note?: string
  rank: number
  senses?: { ko: string; pos?: string; f?: 1 | 2 | 3 }[]
  /** 둘째 뜻 그림 (12/12) */
  senseImg?: Record<string, string>
  memeImg?: string
  examples?: Example[]
  quiz?: Example[]
  conf?: string[]
  sem?: number
  nn?: string[]
  tags?: string[]
  motion?: string
  imageStatus?: string
  img?: string
  /** 그림 단서 등급 0~2 (12/11) */
  cue?: number
  etym?: Word['etym']
  irr?: Word['irr']
  syn?: string[]
  ant?: string[]
  synKo?: string[]
  antKo?: string[]
  family?: string[]
  /** 같은 수준 평균보다 얼마나 흔한가 (Zipf 차, 12/9 C6) */
  fz?: number
  /** 한국어 외래어 (12/9) */
  loan?: Word['loan']
  /** 외우기 자료 (12/11): 기억 고리 · 연어 · 영영 풀이 */
  hook?: Word['hook']
  collocations?: Word['collocations']
  def?: string
  /** 두 컷 이야기 그림 (앞 컷, 뒤 컷) — 있으면 한 장 그림 대신 넘겨 보여 준다 (12/11) */
  story?: string[]
}

let oxLoading: Promise<void> | null = null

/** 뜻 목록 → 대표 뜻 + 나머지 뜻 (주품사와 같은 품사는 pos 를 적지 않는다) */
function sensesOf(o: OxWord): { ko: string; moreSenses?: Word['moreSenses'] } | null {
  const pos = o.pos[0]
  return o.senses?.length
    ? { ko: o.senses[0].ko, moreSenses: o.senses.length > 1 ? o.senses.slice(1).map((s) => ({ ko: s.ko, ...(s.pos && s.pos !== pos ? { pos: s.pos } : {}), ...(s.f ? { f: s.f } : {}) })) : undefined }
    : null
}

/** 글이 같은 앱 뜻의 쓰임 등급을 붙인다 (대표 뜻 자리의 등급은 새 단어 차례에만 쓰는 값이라 옮기지 않는다) */
function useGrade<T extends { ko: string; f?: 1 | 2 | 3 }>(s: T, app: NonNullable<OxWord['senses']>): T {
  const f = app.slice(1).find((a) => a.ko === s.ko)?.f
  return f ? { ...s, f } : s.f ? (({ f: _f, ...rest }) => rest as T)(s) : s
}

/** 앱용 단어 파일에서 오는 칸 (뜻·예문 말고 나머지 내용) */
function extraOf(o: OxWord) {
  return { sem: o.sem, nn: o.nn, conf: o.conf, quiz: o.quiz, oxList: o.list, posList: o.pos, tags: o.tags ?? [], motion: o.motion, image: o.img ? { src: o.img, kind: 'scene' as const, ...(typeof o.cue === 'number' ? { cue: o.cue } : {}) } : undefined, etym: o.etym, family: o.family, irr: o.irr, syn: o.syn, ant: o.ant, synKo: o.synKo, antKo: o.antKo, forms: formsOf(o), fz: o.fz, loan: o.loan, hook: o.hook, collocations: o.collocations, def: o.def, story: o.story, senseImg: o.senseImg, memeImg: o.memeImg }
}

/** 정답으로 받아 줄 다른 꼴: 불규칙 변화형 + 영·미 다른 철자 (12/10 Q3, data/lexicon/spelling-variants.json) */
function formsOf(o: OxWord): string[] | undefined {
  const xs = [...(o.irr ? o.irr.forms.flatMap((f) => f.split('/')) : []), ...(o.alt ?? [])]
  return xs.length ? xs : undefined
}

/** Dexie update 처럼: 값이 undefined 인 칸은 지운다 */
function clean<T extends object>(x: T): T {
  for (const k of Object.keys(x) as (keyof T)[]) if (x[k] === undefined) delete x[k]
  return x
}

/* ---------------- 백업 줄이기 (12/9 D4 가벼운 처방) ---------------- */

/**
 * 단어의 「내용」 칸: 앱용 단어 파일(oxford.generated.json)에서 다시 채울 수 있는 것.
 * 나머지(status·decision·screened·priority·introducedAt·snoozeUntil·mnemonic·userEdited·addedAt·source)는 내 진도.
 */
const CONTENT_KEYS = ['lemma', 'pos', 'level', 'ko', 'moreSenses', 'examples', 'sem', 'nn', 'conf', 'quiz', 'oxList', 'posList', 'tags', 'motion', 'image', 'etym', 'family', 'irr', 'syn', 'ant', 'synKo', 'antKo', 'forms', 'fz', 'loan', 'hook', 'collocations', 'def', 'story', 'senseImg', 'memeImg'] as const
type ContentKey = (typeof CONTENT_KEYS)[number]

/** 앱용 단어 파일의 한 단어가 DB 에 새로 들어갈 때의 내용 칸 (ensureOxford 와 같은 모양) */
function contentOf(o: OxWord): Partial<Pick<Word, ContentKey>> {
  const s = sensesOf(o)
  return clean({ lemma: o.lemma, pos: o.pos[0], level: o.level, ...extraOf(o), ko: s?.ko ?? '', moreSenses: s?.moreSenses, examples: o.examples ?? [] })
}

/** 앱 단어 자료의 이 단어: 원래 뜻·예문·그림 (단어장 고치기와 「원본으로 되돌리기」). 앱 자료에 뜻이 없는 단어면 null */
export async function originalOf(id: string): Promise<(Partial<Word> & Pick<Word, 'ko' | 'examples'>) | null> {
  const o = (await appWordMap()).get(id)
  return o?.senses?.length ? { ko: '', examples: [], ...contentOf(o) } : null
}

let appWords: Promise<Map<string, OxWord>> | null = null
/** 앱용 단어 파일 (id → 단어) */
export function appWordMap(): Promise<Map<string, OxWord>> {
  if (!appWords) {
    const p = import('./oxford.generated.json').then((m) => new Map(((m as unknown as { default: { words: OxWord[] } }).default.words ?? []).map((w) => [w.id, w])))
    // 한 번 실패를 영영 쥐고 있지 않게 (Duet B7): 예전엔 배포 뒤 옛 조각을 못 읽으면 그 세션 내내 백업·내보내기·복원이 다 실패했다
    p.catch(() => {
      if (appWords === p) appWords = null
    })
    appWords = p
  }
  return appWords
}

/** 백업에 담는 줄인 단어: 앱 파일과 같은 내용 칸은 빼고, 앱 파일엔 있는데 이 단어엔 없는 칸은 _none 에 적는다 */
export type SlimWord = Partial<Word> & Pick<Word, 'id'> & { _none?: string[] }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * 백업 줄이기: 내 진도 칸 + 앱 파일과 다른 내용 칸만 남긴다 (직접 넣은 단어는 통째로).
 * 단어장에서 고친 뜻, 「단어 넣기」로 더한 문장처럼 내가 바꾼 내용은 앱 파일과 달라서 남는다.
 * sensed = 「다른 뜻」 카드가 있는 단어: 뜻 목록을 통째로 남긴다 (12/27). 카드는 뜻의 차례만 적고 있어서, 뜻 순서가 바뀐 새 판에
 * 되돌리면 새 목록으로 채워져 카드가 다른 뜻을 가리켰다. 옛 목록이 있어야 ensureOxford 가 제 뜻을 찾아 옮긴다
 */
export function slimWords(words: Word[], app: Map<string, OxWord>, sensed: ReadonlySet<string> = new Set()): SlimWord[] {
  return words.map((w) => {
    const o = app.get(w.id)
    if (!o || w.source === 'user') return w
    const c = contentOf(o) as Record<string, unknown>
    const out: Record<string, unknown> = {}
    const whole = (k: string) => (k === 'ko' || k === 'moreSenses') && (sensed.has(w.id) || !!w.userEdited)
    for (const [k, v] of Object.entries(w)) if (!(CONTENT_KEYS as readonly string[]).includes(k) || whole(k) || !same(v, c[k])) out[k] = v
    const none = Object.keys(c).filter((k) => !(k in w))
    if (none.length) out._none = none
    return out as SlimWord
  })
}

/**
 * 다시 채우지 못한 단어 (12/9): 줄인 백업을 만든 뒤 앱 단어 파일에서 이 id 가 빠지거나 바뀌면
 * 표제어·뜻·예문이 비어 들어온다. 그대로 넣으면 그 단어 카드가 나올 때 학습 화면이 멈추니 되돌리기에서 뺀다
 */
export const brokenWord = (w: Partial<Word>) => typeof w.lemma !== 'string' || !w.lemma || typeof w.ko !== 'string' || !Array.isArray(w.examples)

/** 백업에서 되돌릴 때: 줄인 단어를 앱 파일 내용으로 다시 채운다 (예전 백업처럼 통째로 든 단어는 그대로) */
export function hydrateWords(words: SlimWord[], app: Map<string, OxWord>): Word[] {
  return words.map((w) => {
    const o = app.get(w.id)
    if (!o || w.source === 'user') {
      const { _none: _, ...rest } = w
      return rest as Word
    }
    const merged: Record<string, unknown> = { ...contentOf(o), ...w }
    for (const k of w._none ?? []) delete merged[k]
    delete merged._none
    return merged as unknown as Word
  })
}

/**
 * 빌드할 때 만든 Oxford 단어 파일(oxford.generated.json)을 DB 에 넣는다.
 * 이미 있는 단어는 수준·뜻·예문만 고치고 진도(상태·카드)는 그대로 둔다.
 * 12/9 (D4): 한 단어씩 update 하던 것을 메모리에서 합쳐 bulkPut 한 번으로 (앱을 올린 뒤 첫 실행이 빨라짐).
 */
const LOADER_REV = 'r9'

/** 빌드할 때 심는 단어 파일의 판 (vite.config.ts). 시험·옛 빌드에는 없다 */
declare const __OX_VERSION__: string | undefined

export function ensureOxford(): Promise<void> {
  oxLoading ??= (async () => {
    // 5MB 단어 파일을 읽기 전에 판부터 견준다 (12/14): 예전엔 앱을 켤 때마다 파일을 읽고 푼 뒤에야 견줘서 「준비 중…」이 길었다.
    // 개발 서버는 켤 때의 판을 쥐고 있으니, 단어 파일을 다시 만들면 서버를 다시 켠다
    const built = typeof __OX_VERSION__ === 'string' ? __OX_VERSION__ : ''
    if (built && (await getKV<string>('oxfordVersion', '')) === `${built}·${LOADER_REV}`) return
    const mod = (await import('./oxford.generated.json')) as unknown as { default: { version: string; words: OxWord[] } }
    const data = mod.default
    if (!data.words?.length) return
    // LOADER_REV: 넣는 칸이 늘면 올려서 한 번 더 넣는다 (r2 = oxList, 12/7 · r8 = 뜻을 고친 단어의 그림·예문 번호 바로잡기, 12/24 · r9 = 안 배운 단어의 차례를 수준 안 빈도순으로 다시 매기기, 12/31)
    const version = `${data.version}·${LOADER_REV}`
    if ((await getKV<string>('oxfordVersion', '')) === version) return
    const now = Date.now()
    await db.transaction('rw', db.words, db.kv, db.cards, db.logs, async () => {
      const senseWords = new Set((await db.cards.where('skill').equals('sense').toArray()).map((c) => c.wordId))
      const existing = new Map((await db.words.bulkGet(data.words.map((w) => w.id))).filter(Boolean).map((w) => [w!.id, w!]))
      const adds: Word[] = []
      const puts: Word[] = []
      for (const o of data.words) {
        const pos = o.pos[0]
        const content = sensesOf(o)
        const ex: Example[] = o.examples ?? []
        const extra = extraOf(o)
        const old = existing.get(o.id)
        if (old) {
          // 내가 넣은 문장만 남긴다 (12/10 K1: 예전엔 「새 자료에 없는 옛 예문」 전부라, 원본에서 고쳐진 옛 예문이 내 문장처럼 맨 앞에 쌓였다).
          // 직접 넣은 문장은 user 표시, 그 전 것은 해석(ko)이 없다 — 원본 예문은 모두 해석이 있다
          const keepUser = old.examples.filter((e) => (e.user || !e.ko) && !ex.some((x) => x.en === e.en))
          // 직접 적은 뜻은 덮어쓰지 않는다
          const ownSenses = !content || !!old.userEdited || (old.source === 'user' && !!old.ko)
          const next: Word = clean({
            ...old,
            level: o.level,
            ...extra,
            source: old.source === 'user' ? 'user' : 'oxford',
            // 아직 안 배운 단어는 앱 자료의 차례를 따른다 (12/31: 수준 안 빈도순으로 바꾸면서 Oxford 단어도 다시 매긴다. 예전엔 시작용 단어만 매겨,
            // 차례를 바꿔도 이미 깔린 폰에서는 옛 차례가 남았다). 직접 넣었거나 「맨 앞으로」 옮긴 단어(priority 가 음수)는 그대로
            ...(old.status === 'new' && old.source !== 'user' && old.priority >= 0 ? { priority: basePriority(o.level, o.rank, DEFAULT_SETTINGS.goalLevels) } : {}),
            ...(ownSenses ? {} : content),
            examples: content && !old.userEdited ? [...(old.source === 'seed' ? keepUser.filter((e) => e.user) : keepUser), ...ex] : old.examples,
          })
          // 내 뜻 목록을 지킨 단어는 그림·예문 번호를 그 목록에 맞춘다 (12/24 V1: 예전엔 앱 번호 그대로 다시 씌워, 지운 뜻의 그림이 다른 뜻 옆에 떴다)
          if (content && ownSenses) clean(Object.assign(next, alignToApp(next, contentOf(o))))
          // 내 뜻 목록에도 쓰임 등급은 붙인다: 글이 같은 뜻을 앱 자료에서 찾는다 (12/31)
          if (ownSenses && next.moreSenses?.length && o.senses?.some((s) => s.f)) next.moreSenses = next.moreSenses.map((s) => useGrade(s, o.senses!))
          // 앱 자료에서 뜻 글이 바뀌었으면 「다른 품사 한 번 묻기」 기록도 새 글을 따라간다 (12/24 QA)
          if (old.posAsk?.length) next.posAsk = movePosAsk(old.posAsk, old, next, slotsAfterLoad(old, next, contentOf(o)))
          puts.push(next)
          // 앱 자료에서 뜻의 순서나 개수가 바뀌었으면 「다른 뜻」 카드도 따라 옮긴다. 이제 없는 뜻을 가리키는 카드는 뺀다
          if (senseWords.has(o.id)) await moveSenseCards(o.id, slotsAfterLoad(old, next, contentOf(o)))
        } else {
          adds.push({
            id: o.id,
            lemma: o.lemma,
            pos,
            ...extra,
            level: o.level,
            ko: content?.ko ?? '',
            moreSenses: content?.moreSenses,
            examples: ex,
            source: 'oxford',
            status: 'new',
            priority: basePriority(o.level, o.rank, DEFAULT_SETTINGS.goalLevels),
            addedAt: now,
          })
        }
      }
      if (puts.length) await db.words.bulkPut(puts)
      if (adds.length) await db.words.bulkAdd(adds)
      // 시작용 단어 중 Oxford 에 품사만 다르게 들어 있는 것(force#v ↔ force#n)은 아직 안 배웠으면 겹치지 않게 뺀다
      const oxLemmas = new Set(data.words.map((w) => w.lemma))
      const dupSeeds = (await db.words.where('source').equals('seed').toArray()).filter((w) => oxLemmas.has(w.lemma) && w.status === 'new')
      if (dupSeeds.length) await db.words.bulkPut(dupSeeds.map((w) => ({ ...w, status: 'suspended' as const })))
      await setKV('oxfordVersion', version)
    })
  })()
  // 실패한 넣기를 쥐고 있지 않는다 (Duet B7): 다음에 부르면 다시 해 본다
  const p = oxLoading
  p.catch(() => {
    if (oxLoading === p) oxLoading = null
  })
  return oxLoading
}
