import { DEFAULT_SETTINGS, type Level, type LogRow, type Settings, type Word } from '@/data/types'

/*
 * 시험용 작은 도구 (src/srs/*.test.ts 에서만 쓴다). 앱 코드는 이 파일을 읽지 않는다.
 */

let n = 0
export function word(p: Partial<Word> & { lemma?: string; level?: Level | null } = {}): Word {
  n++
  const lemma = p.lemma ?? `word${n}`
  const pos = p.pos ?? 'n'
  return {
    id: p.id ?? `${lemma}#${pos}`,
    lemma,
    pos,
    level: p.level === undefined ? 'B2' : p.level,
    ko: '뜻',
    examples: [],
    source: 'oxford',
    status: 'new',
    priority: n,
    addedAt: 0,
    ...p,
  }
}

export function log(p: Partial<LogRow> & { wordId: string; at: number }): LogRow {
  return { cardId: `${p.wordId}|${p.skill ?? 'meaning'}`, skill: 'meaning', rating: 3, correct: true, ms: 3000, ...p }
}

export const settings = (p: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...p })
