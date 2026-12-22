import { describe, expect, it } from 'vitest'
import { spellAdvice } from './spellDiff'

describe('spellAdvice: 무엇을 고치면 맞는지 (12/21)', () => {
  it.each([
    ['theraphy', 'therapy', 'p 뒤의 h를 빼요'],
    ['terapy', 'therapy', 't 뒤에 h가 빠졌어요'],
    ['adress', 'address', 'd를 두 번 써요'],
    ['untill', 'until', 'l은 한 번만 써요'],
    ['seperate', 'separate', 'p 뒤는 e가 아니라 a예요'],
    ['calender', 'calendar', 'd 뒤는 e가 아니라 a예요'],
    ['nowledge', 'knowledge', '맨 앞에 k가 빠졌어요'],
    ['recieve', 'receive', 'i와 e의 자리가 바뀌었어요'],
    ['grammer', 'grammar', 'm 뒤는 e가 아니라 a예요'],
    ['familar', 'familiar', 'l 뒤에 i가 빠졌어요'],
    ['acomodate', 'accommodate', 'c를 두 번 써요. m을 두 번 써요'],
    ['Therapy', 'therapy', '정답과 0글자 달라요'],
    ['banana', 'therapy', '정답과 6글자 달라요'],
    ['icecreem', 'ice cream', '정답과 2글자 달라요'],
  ])('%s / %s', (t, a, want) => expect(spellAdvice(t, a)).toBe(want))
})
