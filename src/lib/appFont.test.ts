import { describe, expect, it } from 'vitest'
import { areaOf, FONT_AREAS, fontVars, toggleArea } from './appFont'

describe('앱 글꼴', () => {
  it('기본 글꼴이면 아무것도 바꾸지 않는다', () => {
    expect(fontVars({}, 'home')).toEqual({ sans: null, word: null })
    expect(fontVars({ font: 'pretendard' }, 'study')).toEqual({ sans: null, word: null })
    expect(fontVars({ font: 'my:지워진글꼴' }, 'study')).toEqual({ sans: null, word: null })
  })
  it('고른 곳에서만 쓴다', () => {
    const p = { font: 'dunggeunmo', fontAreas: ['study' as const] }
    expect(fontVars(p, 'study').sans).toMatch(/^'DungGeunMo App', 'Pretendard Variable'/)
    expect(fontVars(p, 'home').sans).toBeNull()
    expect(areaOf('mistakes-today')).toBe('practice')
  })
  it('영어 단어: 끄거나 영어가 없는 글꼴이면 원래 글꼴', () => {
    expect(fontVars({ font: 'pixel13' }, 'home').word).toMatch(/^'PixelKkwakchan13 App', 'Atkinson/)
    expect(fontVars({ font: 'pixel13', fontWord: false }, 'home').word).toBeNull()
    expect(fontVars({ font: 'nemo' }, 'home').word).toBeNull()
  })
  it('쓸 곳 켜고 끄기: 다 켜면 앱 전체, 마지막 하나는 남긴다', () => {
    const five = toggleArea(undefined, 'home')!
    expect(five).toEqual(FONT_AREAS.map((a) => a.key).filter((k) => k !== 'home'))
    expect(toggleArea(five, 'home')).toBeUndefined()
    expect(toggleArea(['study'], 'study')).toEqual(['study'])
  })
})
