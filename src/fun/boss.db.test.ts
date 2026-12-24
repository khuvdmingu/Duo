import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, getKV, setKV } from '@/db/db'
import type { CardRow, Word } from '@/data/types'
import type { QueueItem } from '@/srs/session'
import { log, word } from '@/srs/testkit'
import { BOSS_HP, loadBoss, type BossState } from './boss'

/*
 * 보스전: 판을 시작할 때 보스 고르기 (12/24 QA). 오늘 복습에 있는지, 따로 낼지, 기다릴지
 */
const NOW = new Date(2026, 11, 24, 10)
const DAY = 86_400_000
const opts = { quiz: 'auto' as const, silent: false, quick: false, hasSentence: () => true }

const card = (wordId: string, skill: CardRow['skill'], due: number): CardRow =>
  ({ id: `${wordId}|${skill}`, wordId, skill, unlocked: 1, due, fsrs: { reps: 4, lapses: 2, stability: 2, difficulty: 7 } }) as unknown as CardRow
const item = (c: CardRow, w: Word): QueueItem => ({ kind: 'review', card: c, word: w, notBefore: 0 })

/** 이틀에 걸쳐 세 번 틀린 단어 하나 */
async function seed(): Promise<Word> {
  const w = word({ lemma: 'criterion', status: 'learning', ko: '기준' })
  await db.words.put(w)
  await db.logs.bulkAdd([
    log({ wordId: w.id, at: NOW.getTime() - 3 * DAY, correct: false, rating: 1 }),
    log({ wordId: w.id, at: NOW.getTime() - 2 * DAY, correct: false, rating: 1 }),
    log({ wordId: w.id, at: NOW.getTime() - 2 * DAY + 60_000, correct: false, rating: 1 }),
  ])
  return w
}

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
})

describe('loadBoss', () => {
  it('오늘 복습에 그 단어의 카드가 있으면 그 카드가 보스다 (따로 내지 않는다)', async () => {
    const w = await seed()
    const c = card(w.id, 'meaning', NOW.getTime() - DAY)
    await db.cards.put(c)
    const f = await loadBoss([item(c, w)], opts, NOW)
    expect(f?.word.id).toBe(w.id)
    expect(f?.extra).toBeNull()
    expect(await getKV<BossState | null>('boss', null)).toMatchObject({ id: w.id, hp: BOSS_HP })
  })

  it('복습일이 아직 아니면 채점 없는 문제를 따로 낸다', async () => {
    const w = await seed()
    await db.cards.put(card(w.id, 'meaning', NOW.getTime() + 3 * DAY))
    const f = await loadBoss([], opts, NOW)
    expect(f?.extra).toMatchObject({ kind: 'review', practice: true, card: { id: `${w.id}|boss`, skill: 'meaning' } })
  })

  it('복습일이 됐는데 이번 판에 못 든 카드가 있으면 그 카드가 오는 판을 기다린다', async () => {
    const w = await seed()
    await db.cards.put(card(w.id, 'meaning', NOW.getTime() - DAY))
    expect(await loadBoss([], opts, NOW)).toBeNull()
  })

  it('줄에 미뤄 둔 듣기 카드만 있으면(소리 끔) 따로 낸다', async () => {
    const w = await seed()
    const meaning = card(w.id, 'meaning', NOW.getTime() + 3 * DAY)
    const listening = card(w.id, 'listening', NOW.getTime() - DAY)
    await db.cards.bulkPut([meaning, listening])
    await setKV('boss', { id: w.id, hp: 1, tries: 2 } satisfies BossState)
    const f = await loadBoss([item(listening, w)], { ...opts, silent: true }, NOW)
    // 소리를 껐으니 듣기 대신 빈칸에 쓰기로 묻는다
    expect(f?.extra).toMatchObject({ practice: true, card: { skill: 'spelling' } })
    // 소리가 켜져 있으면 그 듣기 카드가 곧 보스다
    expect((await loadBoss([item(listening, w)], opts, NOW))?.extra).toBeNull()
  })

  it('줄에 「다른 뜻」 카드만 있으면 보스 카드로 치지 않는다', async () => {
    const w = await seed()
    const sense = { ...card(w.id, 'sense', NOW.getTime() - DAY), id: `${w.id}|sense0`, sense: 0 } as CardRow
    await db.cards.bulkPut([card(w.id, 'meaning', NOW.getTime() + 3 * DAY), sense])
    expect((await loadBoss([item(sense, w)], opts, NOW))?.extra).toMatchObject({ practice: true })
  })

  it('오늘 이미 본 단어, 1분 퀴즈에서는 붙지 않는다', async () => {
    const w = await seed()
    await db.cards.put(card(w.id, 'meaning', NOW.getTime() + 3 * DAY))
    expect(await loadBoss([], { ...opts, quick: true }, NOW)).toBeNull()
    await db.logs.add(log({ wordId: w.id, at: NOW.getTime() - 60_000 }))
    expect(await loadBoss([], opts, NOW)).toBeNull()
  })
})
