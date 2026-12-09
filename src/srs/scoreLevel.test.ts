import { describe, expect, it } from 'vitest'
import { PLACEMENT_FAST, placementFastLevels } from './scoreLevel'

describe('placementFastLevels (어휘량 재기 → 빠른 거르기 수준)', () => {
  it('쉬운 수준부터 기준을 넘는 데까지만', () => {
    expect(placementFastLevels({ A1: 0.98, A2: 0.92, B1: 0.7, B2: 0.95 })).toEqual(['A1', 'A2'])
  })
  it('첫 수준이 기준 아래면 없음', () => {
    expect(placementFastLevels({ A1: PLACEMENT_FAST - 0.01, A2: 1 })).toEqual([])
  })
  it('기준과 같으면 들어간다', () => {
    expect(placementFastLevels({ A1: PLACEMENT_FAST })).toEqual(['A1'])
  })
})
