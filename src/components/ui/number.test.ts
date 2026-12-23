import { describe, expect, it } from 'vitest'
import { stepTo } from './number'

describe('숫자 칸 단추', () => {
  it('눈금에 맞춰 올리고 내린다', () => {
    expect(stepTo(117, 1, 5, 10, 160)).toBe(120)
    expect(stepTo(117, -1, 5, 10, 160)).toBe(115)
    expect(stepTo(120, 1, 5, 10, 160)).toBe(125)
    expect(stepTo(120, -1, 5, 10, 160)).toBe(115)
  })
  it('끝을 넘지 않는다', () => {
    expect(stepTo(160, 1, 5, 10, 160)).toBe(160)
    expect(stepTo(0, -1, 1, 0, 60)).toBe(0)
    expect(stepTo(58, 1, 5, 0, 60)).toBe(60)
  })
})
