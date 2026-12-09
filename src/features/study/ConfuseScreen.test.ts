import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/db'
import { word } from '@/srs/testkit'
import { buildMeaningRound } from './ConfuseScreen'
import type { CardRow } from '@/data/types'

/* C4-3 (12/9): 비슷한 뜻 구분 — 둘 다 자리 잡은 단어끼리, 해석이 있는 대표 뜻 예문, 뜻이 겹치는 말은 보기에서 빼기 */
const meaningCard = (wordId: string, stability: number): CardRow => ({ id: `${wordId}|meaning`, wordId, skill: 'meaning', unlocked: 1, due: 0, fsrs: { stability } as CardRow['fsrs'] })

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear()])
})

describe('buildMeaningRound', () => {
  it('자리 잡은 가까운 단어끼리 문제를 만든다 (뜻 토막이 겹치는 말은 빼고)', async () => {
    await db.words.bulkPut([
      word({ id: 'abandon#v', lemma: 'abandon', pos: 'v', ko: '버리다', status: 'learning', nn: ['quit#v', 'discard#v'], examples: [{ en: 'They had to [abandon] the car.', ko: '그들은 차를 버려야 했다.' }] }),
      word({ id: 'quit#v', lemma: 'quit', pos: 'v', ko: '그만두다', status: 'known', examples: [] }),
      word({ id: 'discard#v', lemma: 'discard', pos: 'v', ko: '버리다, 폐기하다', status: 'known', examples: [] }),
    ])
    await db.cards.put(meaningCard('abandon#v', 10))
    const qs = await buildMeaningRound()
    const q = qs.find((x) => x.word.id === 'abandon#v')!
    expect(q.options.map((o) => o.lemma).sort()).toEqual(['abandon', 'quit'])
    expect(q.ex.ko).toBe('그들은 차를 버려야 했다.')
  })

  it('아직 자리 잡지 않은 단어(안정도 7일 밑)는 안 낸다', async () => {
    await db.words.bulkPut([
      word({ id: 'abandon#v', lemma: 'abandon', pos: 'v', ko: '버리다', status: 'learning', nn: ['quit#v'], examples: [{ en: 'They had to [abandon] the car.', ko: '차를 버려야 했다.' }] }),
      word({ id: 'quit#v', lemma: 'quit', pos: 'v', ko: '그만두다', status: 'learning', examples: [] }),
    ])
    await db.cards.bulkPut([meaningCard('abandon#v', 10), meaningCard('quit#v', 3)])
    expect(await buildMeaningRound()).toEqual([])
  })
})
