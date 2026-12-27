import { expect, it } from 'vitest'
import { typoDistance } from './spellDiff'

it('나란한 두 글자가 뒤바뀐 것은 한 번 틀린 것 (Duet K6)', () => {
  expect(typoDistance('recieve', 'receive')).toBe(1)
  expect(typoDistance('Wierd ', 'weird')).toBe(1)
  expect(typoDistance('becuase', 'because')).toBe(1)
  expect(typoDistance('receive', 'receive')).toBe(0)
  expect(typoDistance('deceive', 'receive')).toBe(1)
  expect(typoDistance('table', 'chair')).toBeGreaterThan(3)
})
