import Dexie, { type Table } from 'dexie'
import type { CardRow, FilterBatch, LogRow, Word } from '@/data/types'

export interface KV {
  key: string
  value: unknown
}

class DuoDB extends Dexie {
  words!: Table<Word, string>
  cards!: Table<CardRow, string>
  logs!: Table<LogRow, number>
  kv!: Table<KV, string>
  batches!: Table<FilterBatch, string>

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
    // v3 (12/8): 빠른 거르기 기록 — 수준을 한꺼번에 거른 한 번씩 (재기로 수준이 낮아지면 이 기록으로 되돌린다)
    this.version(3).stores({
      batches: 'id, at, level, state',
    })
    // v4 (12/9 B3): 표 모양은 그대로. 「원래 앎」 확인을 통과한 카드를 옮기는 단계를 걸어 둔다.
    // 실제 옮기기는 앱이 켜진 뒤 자동 백업을 먼저 하고 돌린다 (src/db/migrate.ts)
    this.version(4)
      .stores({})
      .upgrade(async (tx) => {
        const row = (await tx.table('kv').get('pendingMigrations')) as KV | undefined
        const list = new Set([...((row?.value as string[] | undefined) ?? []), 'b3-graduate'])
        await tx.table('kv').put({ key: 'pendingMigrations', value: [...list] })
      })
    // v5 (12/10): 쓰는 곳 없는 단어 색인(priority·level·*tags)을 뺀다 — 단어 5천여 줄을 넣을 때마다 같이 고쳐지던 것.
    // pos 는 홈이 쓴다. 그리고 카드 없는 「배우는 중」 단어(미아) 되살리기를 건다 (F3, src/db/migrate.ts)
    this.version(5)
      .stores({ words: 'id, lemma, status, source, introducedAt, pos' })
      .upgrade(async (tx) => {
        const row = (await tx.table('kv').get('pendingMigrations')) as KV | undefined
        const list = new Set([...((row?.value as string[] | undefined) ?? []), 'f3-orphans'])
        await tx.table('kv').put({ key: 'pendingMigrations', value: [...list] })
      })
  }
}

/** 폰 기록 옮기기 단계 이름 (src/db/migrate.ts). 새 단계는 끝에 더하고 Dexie 버전을 올린다 */
export const MIGRATIONS = ['b3-graduate', 'f3-orphans'] as const
export type MigrationName = (typeof MIGRATIONS)[number]

export const db = new DuoDB()

export async function getKV<T>(key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key)
  return row ? (row.value as T) : fallback
}

export async function setKV<T>(key: string, value: T): Promise<void> {
  await db.kv.put({ key, value })
}
