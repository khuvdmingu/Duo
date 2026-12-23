import { describe, expect, it } from 'vitest'
import { awayText, clampKey, dayText, joinTime, minuteItems, monthCells, monthKey, monthText, parseDay, shiftMonth, splitTime, timeText } from './calendar'

const today = new Date(2026, 11, 23, 15, 40)

describe('달력 칸', () => {
  it('늘 42칸이고 1일이 제 요일 자리에 온다', () => {
    for (const [y, m] of [[2026, 11], [2027, 0], [2027, 1], [2028, 1], [2026, 1]] as const) {
      const c = monthCells(y, m)
      expect(c).toHaveLength(42)
      const at = c.findIndex(Boolean)
      expect(at).toBe(new Date(y, m, 1).getDay())
      expect(c.filter(Boolean)).toHaveLength(new Date(y, m + 1, 0).getDate())
      expect(c[at]).toBe(`${monthKey(y, m)}-01`)
    }
  })
  it('없는 날은 받지 않는다', () => {
    expect(parseDay('2027-02-30')).toBeNull()
    expect(parseDay('')).toBeNull()
    expect(parseDay(undefined)).toBeNull()
    expect(parseDay('2028-02-29')?.getDate()).toBe(29)
  })
  it('달을 옮길 때 없는 날이면 마지막 날로', () => {
    expect(shiftMonth('2027-01-31', 1)).toBe('2027-02-28')
    expect(shiftMonth('2027-01-31', -2)).toBe('2026-11-30')
    expect(shiftMonth('2026-12-23', 1)).toBe('2027-01-23')
  })
  it('끝을 넘으면 끝으로', () => {
    expect(clampKey('2027-01-01', undefined, '2026-12-23')).toBe('2026-12-23')
    expect(clampKey('2026-01', '2026-03', '2026-12')).toBe('2026-03')
    expect(clampKey('2026-05-05')).toBe('2026-05-05')
  })
})

describe('날짜와 시각 글', () => {
  it('날짜', () => {
    expect(dayText('2027-01-31')).toBe('2027년 1월 31일 (일)')
    expect(dayText('2026-12-23', true, today)).toBe('12월 23일 (수)')
    expect(dayText('2025-12-23', true, today)).toBe('2025년 12월 23일 (화)')
    expect(monthText('2025-01')).toBe('2025년 1월')
    expect(monthText(undefined)).toBe('')
  })
  it('오늘부터 며칠', () => {
    expect(awayText('2026-12-23', today)).toBe('오늘이에요')
    expect(awayText('2026-12-24', today)).toBe('내일이에요')
    expect(awayText('2026-12-22', today)).toBe('어제예요')
    expect(awayText('2027-01-31', today)).toBe('39일 뒤예요')
    expect(awayText('2026-12-20', today)).toBe('3일 전이에요')
  })
  it('시각: 하루 모든 분이 갔다가 그대로 돌아온다', () => {
    for (let i = 0; i < 1440; i++) {
      const t = `${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`
      const { pm, h, min } = splitTime(t)
      expect(joinTime(pm, h, min)).toBe(t)
    }
    expect(timeText('21:00')).toBe('오후 9:00')
    expect(timeText('00:05')).toBe('오전 12:05')
    expect(timeText('12:30')).toBe('오후 12:30')
  })
  it('분 간격에 안 맞는 지금 값도 바퀴에 있다', () => {
    expect(minuteItems(0)).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55])
    expect(minuteItems(3)).toHaveLength(13)
    expect(minuteItems(3)[1]).toBe(3)
  })
})
