import { expect, it } from 'vitest'
import { aOrAn } from './tokens'

it('소리로 관사를 고른다 (Duet K12)', () => {
  for (const w of ['unimportant', 'uninteresting', 'hour', 'apple', '8', '80', '11', '18', '18,000', 'umbrella']) expect(aOrAn(w), w).toBe('an')
  for (const w of ['unanimous', 'university', 'union', 'unique', 'useful', 'one', '110', '180', '1,100,000', '7', 'book']) expect(aOrAn(w), w).toBe('a')
})
