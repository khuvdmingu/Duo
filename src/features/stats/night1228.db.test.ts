import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import type { LogRow } from '@/data/types'
import { db } from '@/db/db'
import { word } from '@/srs/testkit'
import { loadInsights } from './insights'
import { loadStats } from './stats'

it('헷갈리는 철자에서 틀린 것은 장수와 정답률, 답한 시간에 섞이지 않는다 (12/28)', async () => {
  const at = Date.now()
  await db.words.put(word({ id: 'a#n', status: 'learning' }))
  const row = (x: Partial<LogRow>) => ({ wordId: 'a#n', skill: 'spelling', at, ...x }) as LogRow
  await db.logs.bulkAdd([
    ...Array.from({ length: 10 }, () => row({ correct: true, rating: 3, ms: 6000, fmt: 'type' })),
    ...Array.from({ length: 12 }, () => row({ correct: false, rating: 1, ms: 0, fmt: 'confuse' })),
  ])
  const s = await loadStats()
  expect(s.days.at(-1)).toMatchObject({ cards: 10, correct: 10 })
  expect(s.skills.find((x) => x.skill === 'spelling')).toMatchObject({ cards: 10, correct: 10, medianMs: 6000 })
  expect(s.totalCards).toBe(10)
  expect((await loadInsights()).reviewAcc).toMatchObject({ ok: 10, n: 10 })
})
