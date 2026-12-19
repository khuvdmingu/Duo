import { describe, expect, it } from 'vitest'
import { earnRarity, startRarity } from './Pack'
import type { Word } from '@/data/types'

/* 카드 팩 수준 맞히기 (12/19): 반짝이는 운이 아니라 맞혀서 */
describe('카드 팩 수준 맞히기', () => {
  it('팩을 열 때는 모두 보통 카드', () => {
    const ws = [{ id: 'a' }, { id: 'b' }] as Word[]
    expect(startRarity(ws)).toEqual({ a: 'plain', b: 'plain' })
  })
  it('정확히 맞히면 반짝이, C1 을 맞히면 황금, 틀리거나 넘기면 보통', () => {
    expect(earnRarity('B2', 'B2')).toBe('shine')
    expect(earnRarity('C1', 'C1')).toBe('gold')
    expect(earnRarity('B1', 'B2')).toBe('plain')
    expect(earnRarity(null, 'B2')).toBe('plain')
    expect(earnRarity('B2', null)).toBe('plain')
  })
})
