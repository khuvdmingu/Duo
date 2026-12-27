import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PREP_ART, prepArtOf } from '@/data/prepArt'
import { isPlaceSpot } from './prepSpot'
import { appWordsForTest } from './testdata'
import { buildLexicon, tokenize } from './tokens'

const lex = buildLexicon(appWordsForTest())
const spot = (en: string, prep: string) => {
  const R = tokenize(en, lex)
  return isPlaceSpot(R, R.findIndex((t) => t.k === prep))
}

describe('전치사 그림', () => {
  it('목록의 그림이 모두 있다', () => {
    const miss = PREP_ART.map(([p]) => p.replace(' ', '-')).filter((p) => !fs.existsSync(`public/img/preps/${p}.webp`))
    expect(miss).toEqual([])
  })
  it('towards 는 toward 그림을 쓰고, 자리가 아닌 전치사는 그림이 없다', () => {
    expect(prepArtOf('towards')).toBe('toward')
    expect(prepArtOf('In')).toBe('in')
    expect(prepArtOf('of')).toBeNull()
    expect(prepArtOf(undefined)).toBeNull()
  })
  it('곳을 말하는 자리에서만 그림을 보여 준다', () => {
    expect(spot('She put the keys on the kitchen table.', 'on')).toBe(true)
    expect(spot('He walked into the room.', 'into')).toBe(true)
    expect(spot('They walked to school together.', 'to')).toBe(true)
    for (const [en, p] of [
      ['The shop opens on Monday.', 'on'], ['It depends on the school.', 'on'], ['Tourism is the key to the city.', 'to'], ['He made his money by building schools.', 'by'],
      ['She paused to drink some water.', 'to'], ['We went there by train.', 'by'], ['I left my coat on the bus.', 'on'],
    ]) expect(spot(en, p), en).toBe(false)
  })
})
