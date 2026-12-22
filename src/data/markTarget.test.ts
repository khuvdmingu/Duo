import { describe, expect, it } from 'vitest'
import { markTarget } from './load'

/** 12/20 Q1: 짧은 표제어가 앞에 나온 다른 낱말을 [목표]로 잡던 것 */
describe('markTarget', () => {
  it.each([
    ['But you should be careful.', 'be', 'But you should [be] careful.'],
    ['I did not want to die.', 'die', 'I did not want to [die].'],
    ['She is dying.', 'die', 'She is [dying].'],
    ['We met again at the age of ten.', 'age', 'We met again at the [age] of ten.'],
    ['Let us use it.', 'use', 'Let us [use] it.'],
    ['She studied hard.', 'study', 'She [studied] hard.'],
    ['We were stopping.', 'stop', 'We were [stopping].'],
    ['He abandoned the car.', 'abandon', 'He [abandoned] the car.'],
    ['The making of it', 'make', 'The [making] of it'],
    ['Abandonment is hard.', 'abandon', '[Abandonment] is hard.'],
    ['He began.', 'begin', 'He began.'],
  ])('%s / %s', (s, l, want) => expect(markTarget(s, l)).toBe(want))
})
