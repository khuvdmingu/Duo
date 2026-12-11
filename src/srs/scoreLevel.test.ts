import { describe, expect, it } from 'vitest'
import { PLACEMENT_FAST, PLACEMENT_FAST_HALF, placementFastLevels } from './scoreLevel'

describe('placementFastLevels (어휘량 재기 → 빠른 거르기 수준)', () => {
  it('쉬운 수준부터 기준을 넘는 데까지, 그리고 못 미친 첫 수준 하나 (12/12: 흔한 절반만 통과할 수 있어서)', () => {
    expect(placementFastLevels({ A1: 0.98, A2: 0.92, B1: 0.8, B2: 0.95 })).toEqual(['A1', 'A2', 'B1'])
  })
  it('못 미친 첫 수준이 75% 밑이면 거기서 끝', () => {
    expect(placementFastLevels({ A1: 0.98, A2: 0.92, B1: PLACEMENT_FAST_HALF - 0.01, B2: 0.95 })).toEqual(['A1', 'A2'])
    expect(placementFastLevels({ A1: PLACEMENT_FAST_HALF - 0.01, A2: 1 })).toEqual([])
  })
  it('못 미친 수준은 하나만 넣는다', () => {
    expect(placementFastLevels({ A1: 0.9, A2: 0.8, B1: 0.8 })).toEqual(['A1', 'A2'])
    expect(placementFastLevels({ A1: PLACEMENT_FAST - 0.01, A2: 1 })).toEqual(['A1'])
  })
  it('기준과 같으면 들어간다', () => {
    expect(placementFastLevels({ A1: PLACEMENT_FAST })).toEqual(['A1'])
  })
})
