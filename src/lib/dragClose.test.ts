import { describe, expect, it } from 'vitest'
import { closesOnRelease } from './dragClose'

describe('끌어내려 닫기', () => {
  it('살짝 스치거나 조금 끌다 놓으면 닫히지 않는다', () => {
    expect(closesOnRelease(10, 700, 2)).toBe(false)
    expect(closesOnRelease(80, 700, 0)).toBe(false)
  })
  it('많이 끌면 천천히 놓아도 닫힌다', () => {
    expect(closesOnRelease(150, 700, 0)).toBe(true)
  })
  it('낮은 창은 높이의 3분의 1 못 미쳐도 닫힌다', () => {
    expect(closesOnRelease(100, 300, 0)).toBe(true)
    expect(closesOnRelease(80, 300, 0)).toBe(false)
  })
  it('짧아도 빠르게 튕기면 닫힌다', () => {
    expect(closesOnRelease(40, 700, 0.8)).toBe(true)
  })
  it('많이 끌었어도 도로 올리며 놓으면 닫히지 않는다', () => {
    expect(closesOnRelease(200, 700, -0.5)).toBe(false)
  })
})
