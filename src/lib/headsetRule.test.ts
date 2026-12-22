import { describe, expect, it } from 'vitest'
import { eveningSoundNow, muteWithoutHeadset } from './headsetRule'

const at = (hhmm: string) => new Date(`2026-12-22T${hhmm}:00`).getTime()

describe('저녁에는 소리 켜 두기', () => {
  it('켜지 않으면 밤에도 예전처럼 이어폰을 본다', () => {
    expect(muteWithoutHeadset({}, at('23:00'))).toBe(true)
    expect(muteWithoutHeadset({ eveningSoundFrom: 20 }, at('23:00'))).toBe(true)
  })
  it('고른 시각 정각부터 끄지 않는다', () => {
    const s = { eveningSound: true, eveningSoundFrom: 21 }
    expect(muteWithoutHeadset(s, at('20:59'))).toBe(true)
    expect(muteWithoutHeadset(s, at('21:00'))).toBe(false)
  })
  it('자정을 넘겨도 새벽 5시까지 이어지고, 5시부터는 다시 이어폰을 본다', () => {
    const s = { eveningSound: true, eveningSoundFrom: 21 }
    expect(muteWithoutHeadset(s, at('00:10'))).toBe(false)
    expect(muteWithoutHeadset(s, at('04:59'))).toBe(false)
    expect(muteWithoutHeadset(s, at('05:00'))).toBe(true)
    expect(muteWithoutHeadset(s, at('08:50'))).toBe(true)
  })
  it('시각을 고르지 않았으면 저녁 8시부터', () => {
    expect(eveningSoundNow({ eveningSound: true }, at('19:59'))).toBe(false)
    expect(eveningSoundNow({ eveningSound: true }, at('20:00'))).toBe(true)
  })
  it('「이어폰 없으면 소리 끄기」를 끈 사람은 언제나 끄지 않는다', () => {
    expect(muteWithoutHeadset({ soundByHeadset: false }, at('12:00'))).toBe(false)
  })
})
