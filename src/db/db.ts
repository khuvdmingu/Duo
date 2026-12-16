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

/**
 * 단어 전체 한 벌 (읽기 전용, 12/14). 홈은 열릴 때마다 단어 5천여 개를 예닐곱 번 통째로 읽었다(목표 · 등급 · 거를 단어 수 · 위젯 …).
 * 한 번 읽은 것을 잠깐(3초) 같이 쓰고, 단어가 하나라도 바뀌면(넣기 · 고치기 · 지우기) 바로 버린다.
 * 돌려받은 배열과 단어는 고치지 않는다 — 거른(filter) 다음에 정렬 · 가공한다. 저장할 단어는 db.words 에서 다시 읽는다.
 * Dexie 거래(transaction) 안에서는 부르지 않는다 (words 가 그 거래에 없으면 실패한다)
 */
let wordsSnap: { at: number; p: Promise<Word[]> } | null = null
export function allWords(): Promise<Word[]> {
  if (!wordsSnap || Date.now() - wordsSnap.at > 3000) {
    const snap = { at: Date.now(), p: db.words.toArray() as Promise<Word[]> }
    snap.p.catch(() => {
      if (wordsSnap === snap) wordsSnap = null
    })
    wordsSnap = snap
  }
  return wordsSnap.p
}
function dropWordsSnap(): void {
  wordsSnap = null
}
db.words.hook('creating', dropWordsSnap)
db.words.hook('updating', dropWordsSnap)
db.words.hook('deleting', dropWordsSnap)

export async function getKV<T>(key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key)
  return row ? (row.value as T) : fallback
}

export async function setKV<T>(key: string, value: T): Promise<void> {
  await db.kv.put({ key, value })
}
