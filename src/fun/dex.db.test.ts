import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { db, setKV } from '@/db/db'
import { introduceWord } from '@/srs/session'
import { word } from '@/srs/testkit'
import { loadDex } from './dex'

it('목표 단어 가운데 모은 수에는 목표 수준 단어만 센다 (12/28)', async () => {
  await setKV('settings', { goalLevels: ['B2'] })
  const ws = [word({ id: 'a#n', lemma: 'a', level: 'B2' }), word({ id: 'b#n', lemma: 'b', level: 'B2' }), word({ id: 'c#n', lemma: 'c', level: 'A1' }), word({ id: 'd#n', lemma: 'd', level: 'A1' })]
  await db.words.bulkPut(ws)
  for (const w of [ws[0], ws[2], ws[3]]) await introduceWord(w)
  await db.cards.where('skill').equals('meaning').modify((c) => {
    c.fsrs = { ...c.fsrs, reps: 3, stability: 9, stabilityFast: 7, difficulty: 5, lastReviewAt: new Date() }
  })
  const t = (await loadDex()).topics
  expect(t).toHaveLength(1)
  expect(t[0]).toMatchObject({ goalTotal: 2, goalGot: 1 })
  expect(t[0].cards).toHaveLength(3)
})
