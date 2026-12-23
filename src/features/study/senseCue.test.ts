import { describe, expect, it } from 'vitest'
import { samePosGlosses } from './senseCue'

describe('다른 뜻 카드의 앞면 단서', () => {
  it('품사만으로 뜻이 정해지면 비어 있다', () => {
    expect(samePosGlosses({ pos: 'exclam', ko: '아니, 아니요', moreSenses: [{ ko: '어떤 ~도 없는', pos: 'det' }] }, 0)).toEqual([])
  })
  it('대표 뜻과 품사가 같으면 대표 뜻의 첫 낱말', () => {
    expect(samePosGlosses({ pos: 'n', ko: '주소', moreSenses: [{ ko: '연설' }] }, 0)).toEqual(['주소'])
  })
  it('품사가 같은 뜻만 모두, 괄호 풀이는 뗀다', () => {
    const right = { pos: 'adj', ko: '옳은, 맞는', moreSenses: [{ ko: '오른쪽의' }, { ko: '바로', pos: 'adv' }, { ko: '권리', pos: 'n' }, { ko: '오른쪽', pos: 'n' }] }
    expect(samePosGlosses(right, 0)).toEqual(['옳은'])
    expect(samePosGlosses(right, 1)).toEqual([])
    expect(samePosGlosses(right, 2)).toEqual(['오른쪽'])
    expect(samePosGlosses({ pos: 'n', ko: '사진', moreSenses: [{ ko: '(총이나 활 등으로 쏜) 한 발' }, { ko: '주사' }] }, 1)).toEqual(['사진', '한 발'])
  })
  it('첫 낱말이 답과 같은 뜻은 단서로 쓰지 않는다', () => {
    expect(samePosGlosses({ pos: 'n', ko: '오늘', moreSenses: [{ ko: '오늘, 요즘' }] }, 0)).toEqual([])
  })
  it('없는 뜻 번호면 비어 있다', () => {
    expect(samePosGlosses({ pos: 'n', ko: '주소' }, 0)).toEqual([])
  })
})
