import { describe, expect, it } from 'vitest'
import { widgetDday } from './widget'

describe('위젯 D-day 값 (12/27)', () => {
  const now = new Date(2026, 11, 27, 0, 30)
  it('시험일이 남았으면 시험까지, 지났거나 없으면 목표일까지', () => {
    expect(widgetDday({ examDate: '2027-01-10', goalDate: '2027-01-31' }, now)).toEqual({ dday: 14, ddayLabel: 'DET 시험까지' })
    expect(widgetDday({ examDate: '2026-12-20', goalDate: '2027-01-31' }, now)).toEqual({ dday: 35, ddayLabel: '목표일까지' })
    expect(widgetDday({ goalDate: '2027-01-31' }, now)).toEqual({ dday: 35, ddayLabel: '목표일까지' })
  })
  it('둘 다 지났거나 없으면 남은 날을 비운다', () => {
    expect(widgetDday({ goalDate: '2026-12-01' }, now).dday).toBeNull()
    expect(widgetDday({}, now).dday).toBeNull()
  })
  it('자정을 넘기면 하루 줄어든다 (끝 화면이 날짜와 같이 보내야 하는 까닭)', () => {
    const before = widgetDday({ examDate: '2027-01-10' }, new Date(2026, 11, 26, 23, 50)).dday
    const after = widgetDday({ examDate: '2027-01-10' }, new Date(2026, 11, 27, 0, 10)).dday
    expect(before).toBe(15)
    expect(after).toBe(14)
  })
})
