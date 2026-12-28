import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { db } from '@/db/db'
import { Rating } from '@/srs/scheduler'
import { applyReview, introduceWord } from '@/srs/session'
import { word } from '@/srs/testkit'
import { loadWordMap, stepOf } from './wordMap'

const DAY = 86_400_000
it('내 단어 한눈에: 또렷한 것부터, 뺀 단어와 아직 안 본 단어 없이, 쉴수록 옅어진다', async () => {
  const now = Date.now()
  for (const [id, ago] of [['old#n', 30], ['fresh#n', 1], ['out#n', 1], ['unseen#n', 0]] as const) {
    const w = word({ id, lemma: id.slice(0, -2) })
    await db.words.put(w)
    if (!ago) continue
    await introduceWord(w, { now: new Date(now - (ago + 1) * DAY) })
    await applyReview((await db.cards.get(`${id}|meaning`))!, Rating.Good, true, 1000, new Date(now - ago * DAY))
  }
  await db.words.update('out#n', { status: 'suspended' })
  const ws = await loadWordMap(now)
  expect(ws.map((x) => x.word.lemma)).toEqual(['fresh', 'old'])
  for (const x of ws) expect(x.at(60)).toBeLessThan(x.at(0))
  expect([1, 0.95, 0.9, 0.8, 0.6, 0].map(stepOf)).toEqual([0, 0, 1, 2, 3, 4])
})
