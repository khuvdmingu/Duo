import { describe, expect, it } from 'vitest'
import { AWAY_MS, shouldRecount } from './freshDay'

describe('다시 열 때 다시 세기', () => {
  const now = 1_000_000_000
  it('날이 바뀌면 잠깐 내렸어도, 켜 둔 채였어도 다시 센다', () => {
    expect(shouldRecount({ day: '2026-12-22', today: '2026-12-23', hiddenAt: now - 5, now })).toBe(true)
    expect(shouldRecount({ day: '2026-12-22', today: '2026-12-23', hiddenAt: null, now })).toBe(true)
  })
  it('같은 날에는 10분 넘게 내려 두었을 때만', () => {
    expect(shouldRecount({ day: 'a', today: 'a', hiddenAt: now - AWAY_MS + 1, now })).toBe(false)
    expect(shouldRecount({ day: 'a', today: 'a', hiddenAt: now - AWAY_MS, now })).toBe(true)
    expect(shouldRecount({ day: 'a', today: 'a', hiddenAt: null, now })).toBe(false)
  })
})
