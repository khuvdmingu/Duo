import { describe, expect, it } from 'vitest'
import { composeSummary, reportLines } from './stats'
import { freshState } from './skill'
import type { ComposeLogRow } from './round'

/* 통계 카드 · 리포트 문단 (문서 8.5) */
const row = (p: Partial<ComposeLogRow>): ComposeLogRow => ({ at: 0, d: '2026-12-11', key: 'k', lv: 3, res: 'ok', ms: 10_000, stake: ['order', 'art'], ...p })

describe('문장 만들기 통계', () => {
  const log: ComposeLogRow[] = [
    row({}),
    row({ res: 'near', diffs: [['art', 'drop']] }),
    row({ res: 'soft', diffs: [['art', 'the', 0]] }),
    row({ res: 'self', diffs: [['order', 'move']] }),
    row({ hint: true, res: 'miss', diffs: [['art', 'drop']] }),
    row({ d: '2026-11-01', res: 'miss', diffs: [['art', 'drop'], ['order', 'move']] }),
    row({ d: '2026-08-01', res: 'miss', diffs: [['art', 'drop']] }),
  ]
  const sum = composeSummary({ ...freshState(), items: 7, rounds: 1 }, log, '2026-12-11')

  it('지점별 맞힌 비율: 최근 30일과 그 전 30일, 힌트·self 는 뺀다, 무른 차이는 맞음', () => {
    const art = sum.gps.find((g) => g.gp === 'art')!
    expect(art.now).toEqual({ n: 3, ok: 2 })
    expect(art.prev).toEqual({ n: 1, ok: 0 })
    expect(sum.gps.find((g) => g.gp === 'order')!.now).toEqual({ n: 3, ok: 3 })
  })

  it('자주 틀린 갈래 · 무른 차이 · self · 힌트 수', () => {
    expect(sum.top).toEqual([{ gp: 'art', sub: 'drop', n: 1 }])
    expect(sum.soft).toBe(1)
    expect(sum.self).toBe(1)
    expect(sum.hint).toBe(1)
    expect(sum.pace).toEqual([{ lv: 3, sec: 10, n: 4 }])
  })

  it('리포트 문단', () => {
    const L = reportLines(sum, freshState(), Date.now()).join('\n')
    expect(L).toContain('## 문장 만들기')
    expect(L).toContain('관사 67%(3)')
    expect(L).toContain('관사 · 빠뜨림 1번')
    expect(reportLines(composeSummary(freshState(), [], '2026-12-11'), freshState(), 0)).toContain('- 아직 안 했음')
  })
})
