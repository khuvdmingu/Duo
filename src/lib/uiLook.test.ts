import { describe, expect, it } from 'vitest'
import { iosTextBase } from './uiLook'
import { rootFontPct } from './textScale'

describe('iOS 화면 모양의 글자 배율', () => {
  it('아이폰 기본 본문 17pt 가 우리 기준 16 의 17/16 배', () => {
    expect(iosTextBase(17)).toBeCloseTo(17 / 16)
  })

  it('값을 못 얻는 곳(안드로이드, PC)은 아이폰 기본값으로 본다', () => {
    expect(iosTextBase(null)).toBeCloseTo(17 / 16)
    expect(iosTextBase(undefined)).toBeCloseTo(17 / 16)
    expect(iosTextBase(0)).toBeCloseTo(17 / 16)
  })

  it('폰 글자 크기 설정(14~23pt)을 따르고, 더 큰 접근성 크기는 23pt 로 본다', () => {
    expect(iosTextBase(14)).toBeCloseTo(14 / 16)
    expect(iosTextBase(23)).toBeCloseTo(23 / 16)
    expect(iosTextBase(53)).toBeCloseTo(23 / 16)
    expect(iosTextBase(9)).toBeCloseTo(14 / 16)
  })
})

describe('html 글자 크기', () => {
  it('기본 모양은 앱 글자 크기 그대로', () => {
    expect(rootFontPct(100, 1)).toBe(100)
    expect(rootFontPct(90, 1)).toBe(90)
    expect(rootFontPct(150, 1)).toBe(150)
  })

  it('iOS 모양은 17/16 을 곱한다', () => {
    expect(rootFontPct(100, 17 / 16)).toBe(106.25)
    expect(rootFontPct(115, 17 / 16)).toBeCloseTo(122.19, 1)
  })

  it('화면을 확인해 둔 범위(85~160%)를 넘지 않는다', () => {
    expect(rootFontPct(150, 23 / 16)).toBe(160)
    expect(rootFontPct(90, 14 / 16)).toBe(85)
  })
})
