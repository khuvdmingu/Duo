import { db, getKV, setKV } from '@/db/db'
import { DEFAULT_SETTINGS, type Level, type Word } from './types'
import { SEED, SEED_VERSION } from './seed'
import { basePriority } from '@/srs/progress'

/** "뜻1; 뜻2; n:뜻3" → 대표 뜻 + 나머지 뜻(품사가 다르면 표시) */
export function parseSenses(text: string, pos: string): { ko: string; moreSenses?: Word['moreSenses'] } {
  const parts = text.split(';').map((s) => s.trim()).filter(Boolean)
  const senses = parts.map((p) => {
    const m = p.match(/^(n|v|adj|adv|prep|conj|phr):\s*(.+)$/)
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
