import app from '@/data/oxford.generated.json'
import type { Word } from '@/data/types'

/*
 * 시험 전용 (compose·wordForms 시험에서만 쓴다): 앱 단어 파일을 Word 모양으로.
 * 꼴·토큰·채점에 쓰는 칸만 옮긴다 (load.ts 의 extraOf 와 같은 규칙: forms = 불규칙 변화형 + 영·미 다른 철자)
 */
interface Ox {
  id: string
  lemma: string
  pos: string[]
  alt?: string[]
  level: Word['level']
  examples?: Word['examples']
  quiz?: Word['examples']
  irr?: Word['irr']
  syn?: string[]
  collocations?: Word['collocations']
  sem?: number
  senses?: { ko: string }[]
}

let cache: Word[] | null = null
export function appWordsForTest(): Word[] {
  cache ??= ((app as unknown as { words: Ox[] }).words ?? []).map((o, i) => {
    const forms = [...(o.irr ? o.irr.forms.flatMap((f) => f.split('/')) : []), ...(o.alt ?? [])]
    const w: Word = {
      id: o.id, lemma: o.lemma, pos: o.pos[0], posList: o.pos, level: o.level, ko: o.senses?.[0]?.ko ?? '',
      examples: o.examples ?? [], source: 'oxford', status: 'learning', priority: i, addedAt: 0,
    }
    if (o.quiz) w.quiz = o.quiz
    if (o.irr) w.irr = o.irr
    if (forms.length) w.forms = forms
    if (o.syn) w.syn = o.syn
    if (o.collocations) w.collocations = o.collocations
    if (o.sem !== undefined) w.sem = o.sem
    return w
  })
  return cache
}
