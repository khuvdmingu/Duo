import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/db'
import { pickNewWords } from './session'
import { word } from './testkit'

/* 새 단어 고르기 (DB 를 읽는 함수라 fake-indexeddb 로) */

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear()])
})

describe('pickNewWords — D3: 같은 표제어는 같은 날 새 단어로 같이 안 낸다', () => {
  it('account#n 을 고르면 account#v 는 건너뛴다', async () => {
    await db.words.bulkPut([
      word({ id: 'account#n', lemma: 'account', priority: 1 }),
      word({ id: 'account#v', lemma: 'account', pos: 'v', priority: 2 }),
      word({ id: 'harbor#n', lemma: 'harbor', priority: 3 }),
    ])
    expect((await pickNewWords(3, 'normal', ['B2'], 'B2')).map((w) => w.id)).toEqual(['account#n', 'harbor#n'])
  })

  it('오늘 앞 판에서 account#n 을 냈으면 account#v 는 내일', async () => {
    await db.words.bulkPut([
      word({ id: 'account#n', lemma: 'account', status: 'learning', introducedAt: Date.now() }),
      word({ id: 'account#v', lemma: 'account', pos: 'v', priority: 1 }),
      word({ id: 'harbor#n', lemma: 'harbor', priority: 2 }),
    ])
    expect((await pickNewWords(3, 'normal', ['B2'], 'B2')).map((w) => w.id)).toEqual(['harbor#n'])
  })
})
