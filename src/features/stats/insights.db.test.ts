import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { db, setKV } from '@/db/db'
import { word } from '@/srs/testkit'
import { loadInsights } from './insights'

describe('수준별 학습 현황 (Duet T12)', () => {
  it('칸을 다 더하면 전체와 같고, 거르기에서 「모름」 한 단어는 알 것 같은 단어로 세지 않는다', async () => {
    const at = Date.now()
    const base = { level: 'B2', source: 'oxford' } as const
    await db.words.bulkPut([
      word({ ...base, id: 'a#n', status: 'learning', decision: { kind: 'learn', at, via: 'intro' } }),
      // 「알아요」 했다가 확인에서 틀림
      word({ ...base, id: 'b#n', status: 'learning', introducedAt: at, decision: { kind: 'known', at, via: 'check', check: { at, ok: false } } }),
      word({ ...base, id: 'c#n', status: 'known', decision: { kind: 'known', at, via: 'check' } }),
      word({ ...base, id: 'd#n', status: 'new' }),
      word({ ...base, id: 'e#n', status: 'new', screened: { at, ok: false } }),
    ])
    await setKV('placements', [{ at, levels: { B2: 1 } }])
    const r = (await loadInsights()).levels.find((x) => x.level === 'B2')!
    expect(r).toEqual({ level: 'B2', total: 5, learned: 2, knewBefore: 1, likelyKnown: 1, unknown: 1 })
    expect(r.learned + r.knewBefore + r.likelyKnown + r.unknown).toBe(r.total)
  })
})
