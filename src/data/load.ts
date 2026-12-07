import { db, getKV, setKV } from '@/db/db'
import { DEFAULT_SETTINGS, type Example, type Level, type Word } from './types'
import { SEED, SEED_VERSION } from './seed'
import { basePriority } from '@/srs/progress'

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
        const userExamples = old.examples.filter((e) => !w.examples.some((x) => x.en === e.en) && e.en !== old.examples.at(-1)?.en)
        await db.words.update(w.id, { ko: w.ko, moreSenses: w.moreSenses, level: w.level, examples: [...userExamples, ...w.examples] })
      }
    }
    await setKV('seedVersion', SEED_VERSION)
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

export function plainExample(example: string): string {
  return example.replace(/\[(.+?)\]/g, '$1')
}

/** 직접 넣은 문장에서 단어를 찾아 [대괄호]로 표시한다 (활용형도: abandon → abandoned) */
export function markTarget(sentence: string, lemma: string): string {
  const stem = lemma.toLowerCase().replace(/e$/, '')
  const re = new RegExp(`\\b(${stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[a-z]*)\\b`, 'i')
  return re.test(sentence) ? sentence.replace(re, '[$1]') : sentence
}

/* ---------------- Oxford 5000 ---------------- */

/** 빌드가 만든 oxford.generated.json 의 한 단어 (Oxford 수준 + 단어 원본 DB) */
interface OxWord {
  id: string
  lemma: string
  pos: string[]
  level: Level
  list: '3000' | '5000'
  note?: string
  rank: number
  senses?: { ko: string; pos?: string }[]
  examples?: Example[]
  quiz?: Example[]
  conf?: string[]
  sem?: number
  nn?: string[]
  tags?: string[]
  motion?: string
  imageStatus?: string
  img?: string
  etym?: Word['etym']
  irr?: Word['irr']
  syn?: string[]
  ant?: string[]
  synKo?: string[]
  antKo?: string[]
  family?: string[]
}

let oxLoading: Promise<void> | null = null

/** 직접 고친 단어의 원래 뜻·예문 (말해보카 「원본으로 되돌리기」). Oxford 단어가 아니면 null */
export async function originalOf(id: string): Promise<Pick<Word, 'ko' | 'moreSenses' | 'examples'> | null> {
  const mod = (await import('./oxford.generated.json')) as unknown as { default: { words: OxWord[] } }
  const o = mod.default.words.find((w) => w.id === id)
  if (!o?.senses?.length) return null
  const pos = o.pos[0]
  return {
    ko: o.senses[0].ko,
    moreSenses: o.senses.length > 1 ? o.senses.slice(1).map((s) => (s.pos && s.pos !== pos ? s : { ko: s.ko })) : undefined,
    examples: o.examples ?? [],
  }
}

/**
 * 빌드할 때 만든 Oxford 단어 파일(oxford.generated.json)을 DB 에 넣는다.
 * 이미 있는 단어는 수준·뜻·예문만 고치고 진도(상태·카드)는 그대로 둔다.
 */
const LOADER_REV = 'r5'

export function ensureOxford(): Promise<void> {
  oxLoading ??= (async () => {
    const mod = (await import('./oxford.generated.json')) as unknown as { default: { version: string; words: OxWord[] } }
    const data = mod.default
    if (!data.words?.length) return
    // LOADER_REV: 넣는 칸이 늘면 올려서 한 번 더 넣는다 (r2 = oxList, 12/7)
    const version = `${data.version}·${LOADER_REV}`
    if ((await getKV<string>('oxfordVersion', '')) === version) return
    const now = Date.now()
    await db.transaction('rw', db.words, db.kv, async () => {
      const existing = new Map((await db.words.bulkGet(data.words.map((w) => w.id))).filter(Boolean).map((w) => [w!.id, w!]))
      const adds: Word[] = []
      for (const o of data.words) {
        const pos = o.pos[0]
        const content = o.senses?.length
          ? { ko: o.senses[0].ko, moreSenses: o.senses.length > 1 ? o.senses.slice(1).map((s) => (s.pos && s.pos !== pos ? s : { ko: s.ko })) : undefined }
          : null
        const ex: Example[] = o.examples ?? []
        const extra = { sem: o.sem, nn: o.nn, conf: o.conf, quiz: o.quiz, oxList: o.list, posList: o.pos, tags: o.tags ?? [], motion: o.motion, image: o.img ? { src: o.img, kind: 'scene' as const } : undefined, etym: o.etym, family: o.family, irr: o.irr, syn: o.syn, ant: o.ant, synKo: o.synKo, antKo: o.antKo, forms: o.irr ? o.irr.forms.flatMap((f) => f.split('/')) : undefined }
        const old = existing.get(o.id)
        if (old) {
          const keepUser = old.examples.filter((e) => !ex.some((x) => x.en === e.en))
          await db.words.update(o.id, {
            level: o.level,
            ...extra,
            source: old.source === 'user' ? 'user' : 'oxford',
            // 아직 안 배운 시작용 단어는 Oxford 단어와 같은 순서 규칙(수준별로 고르게 섞음)을 따른다
            ...(old.status === 'new' && old.source === 'seed' ? { priority: basePriority(o.level, o.rank, DEFAULT_SETTINGS.goalLevels) } : {}),
            // 직접 적은 뜻은 덮어쓰지 않는다
            ...(content && !old.userEdited && !(old.source === 'user' && old.ko) ? content : {}),
            examples: content && !old.userEdited ? [...(old.source === 'seed' ? [] : keepUser), ...ex] : old.examples,
          })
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
      if (adds.length) await db.words.bulkAdd(adds)
      // 시작용 단어 중 Oxford 에 품사만 다르게 들어 있는 것(force#v ↔ force#n)은 아직 안 배웠으면 겹치지 않게 뺀다
      const oxLemmas = new Set(data.words.map((w) => w.lemma))
      const dupSeeds = (await db.words.where('source').equals('seed').toArray()).filter((w) => oxLemmas.has(w.lemma) && w.status === 'new')
      for (const w of dupSeeds) await db.words.update(w.id, { status: 'suspended' })
      await setKV('oxfordVersion', version)
    })
  })()
  return oxLoading
}
