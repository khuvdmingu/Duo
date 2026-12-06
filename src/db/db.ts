import Dexie, { type Table } from 'dexie'
import type { CardRow, LogRow, Word } from '@/data/types'

export interface KV {
  key: string
  value: unknown
}

class DuoDB extends Dexie {
  words!: Table<Word, string>
  cards!: Table<CardRow, string>
  logs!: Table<LogRow, number>
  kv!: Table<KV, string>

  constructor() {
    super('duo-vocab')
    this.version(1).stores({
      words: 'id, lemma, status, priority, level, source, introducedAt',
      cards: 'id, wordId, skill, due, unlocked',
      logs: '++id, at, cardId, wordId',
      kv: 'key',
    })
    // v2: 품사·태그로 찾을 수 있게 색인 추가 (기존 기록은 그대로)
    this.version(2).stores({
      words: 'id, lemma, status, priority, level, source, introducedAt, pos, *tags',
    })
  }
}

export const db = new DuoDB()

export async function getKV<T>(key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key)
  return row ? (row.value as T) : fallback
}

export async function setKV<T>(key: string, value: T): Promise<void> {
  await db.kv.put({ key, value })
}
