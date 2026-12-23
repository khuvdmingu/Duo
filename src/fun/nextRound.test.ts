import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, setKV } from '@/db/db'
import { buildQueue } from '@/srs/session'
import { word } from '@/srs/testkit'
import type { Word } from '@/data/types'
import tagDefs from '../../data/lexicon/tags.json'
import { NEXT_TOPICS, chooseNext, isTired, planOf, topicBundles } from './nextRound'

const NAMES = ['harbor', 'mammal', 'glacier', 'orchard', 'volcano', 'meadow', 'thunder', 'swamp', 'pebble', 'canyon', 'juice', 'zebra']
const ws = (topic: string, n: number, from = 0): Word[] => NAMES.slice(from, from + n).map((l, i) => word({ id: `${l}${topic}#n`, lemma: `${l}${topic}`, tags: [topic], priority: i, status: 'new' }))
const ctx = { todayLex: new Set<string>(), recent: [], round: 10 }

describe('다음 판 고르기', () => {
  it('주제 이름은 단어 자료의 주제와 빠짐없이 맞는다', () => {
    expect(Object.keys(NEXT_TOPICS).sort()).toEqual(tagDefs.topics.map((t) => t.key).sort())
  })

  it('정한 개수를 채운 주제만 묶음이 된다', () => {
    const b = topicBundles([...ws('nature', 10), ...ws('work', 4)], 6, ctx)
    expect([...b.keys()]).toEqual(['nature'])
    expect(b.get('nature')).toHaveLength(6)
    expect(topicBundles(ws('nature', 10), 4, ctx).size).toBe(0) // 다섯 개보다 적게 남았으면 내지 않는다
  })

  it('셋을 채운다: 복습이 첫째, 새 단어 묶음 둘까지, 모자라면 가벼운 코너', () => {
    const bundles = new Map([['nature', ws('nature', 5)], ['work', ws('work', 5)], ['daily', ws('daily', 5)]])
    const light = ['reading', 'confuse', 'compose'] as const
    const all = chooseNext({ due: 32, bundles, light, recent: [] })
    expect(all.map((c) => c.kind)).toEqual(['review', 'new', 'new'])
    expect(all[0]).toEqual({ kind: 'review', reviews: 10 })
    expect(chooseNext({ due: 0, bundles, light, recent: [] }).map((c) => c.kind)).toEqual(['new', 'new', 'go'])
    const none = chooseNext({ due: 0, bundles: new Map(), light, recent: [] })
    expect(new Set(none.map((c) => (c.kind === 'go' ? c.to : ''))).size).toBe(3)
  })

  it('방금 보여 준 주제는 뒤로 미룬다', () => {
    const bundles = new Map([['nature', ws('nature', 5)], ['work', ws('work', 5)], ['daily', ws('daily', 5)]])
    for (let i = 0; i < 20; i++) {
      const t = chooseNext({ due: 1, bundles, light: [], recent: ['nature'] }).flatMap((c) => (c.kind === 'new' ? [c.topic] : []))
      expect(t.sort()).toEqual(['daily', 'work'])
    }
  })

  it('늦은 밤이나 많이 틀린 판 뒤에는 새 단어를 권하지 않는다', () => {
    expect(isTired({ cards: 20, correct: 18, hour: 14 })).toBe(false)
    expect(isTired({ cards: 20, correct: 11, hour: 14 })).toBe(true)
    expect(isTired({ cards: 5, correct: 1, hour: 14 })).toBe(false)
    expect(isTired({ cards: 5, correct: 5, hour: 23 })).toBe(true)
  })
})

describe('고른 판 만들기', () => {
  beforeEach(async () => {
    await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear()])
    await setKV('settings', {})
  })
  it('보여 준 바로 그 단어들만 새 단어로 나온다', async () => {
    const all = ws('nature', 12)
    await db.words.bulkPut(all)
    const ids = [all[7].id, all[3].id, all[11].id]
    const q = await buildQueue(Date.now(), { plan: planOf({ kind: 'new', topic: 'nature', ids, sample: [], reviews: 0 }) })
    expect(q.flatMap((x) => (x.kind === 'intro' ? [x.word.id] : [])).sort()).toEqual([...ids].sort())
    expect(await buildQueue(Date.now(), { plan: planOf({ kind: 'review', reviews: 10 }) })).toEqual([])
  })
})
