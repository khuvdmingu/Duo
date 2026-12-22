import { describe, expect, it } from 'vitest'
import { goalHead } from './goalText'

const o = { month: 1, day: 31, ratio: 0.8, known: 1000, target: 2198 }

describe('단기 목표 카드 글', () => {
  it('날짜가 남았으면 며칠 남았는지, 그날은 D-day', () => {
    expect(goalHead({ ...o, daysLeft: 40 })).toEqual({ title: '1월 31일까지 목표 단어 80%', dday: 'D-40', over: false })
    expect(goalHead({ ...o, daysLeft: 0 }).dday).toBe('D-day')
  })
  it('지났으면 「까지」와 D- 없이 어떻게 끝났는지', () => {
    expect(goalHead({ ...o, daysLeft: -1 })).toEqual({ title: '1월 31일 목표가 끝났어요', dday: null, over: true })
    expect(goalHead({ ...o, daysLeft: -30, known: 2198 }).title).toBe('1월 31일 목표를 채웠어요!')
  })
})
