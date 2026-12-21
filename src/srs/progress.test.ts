import { describe, expect, it } from 'vitest'
import { autoNewTarget } from './progress'

describe('autoNewTarget — 자동 모드의 하루 새 단어 (12/22 Duet L2)', () => {
  it('목표 5일 전부터는, 지난 뒤에도 10개이고 「너무 많음」 경고를 안 띄운다', () => {
    for (const days of [5, 1, 0, -3]) expect(autoNewTarget(800, days)).toEqual({ value: 10, tooMuch: false })
  })
  it('그 전에는 필요한 만큼, 5~60개 사이', () => {
    expect(autoNewTarget(800, 6)).toEqual({ value: 60, tooMuch: true })
    expect(autoNewTarget(33, 10)).toEqual({ value: 33, tooMuch: false })
    expect(autoNewTarget(2, 40)).toEqual({ value: 5, tooMuch: false })
  })
  it('목표를 넘었으면 10개', () => {
    expect(autoNewTarget(0, 40)).toEqual({ value: 10, tooMuch: false })
  })
})
