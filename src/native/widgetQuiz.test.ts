import { describe, expect, it } from 'vitest'
import { quizAlt, shortKo } from './widgetQuiz'

const c = (id: string, pos: string, level: string, ko: string) => ({ id, pos, level, ko })

describe('위젯 뜻 고르기', () => {
  it('보기는 첫 뜻만 짧게', () => {
    expect(shortKo('꺼리는, 마지못한')).toBe('꺼리는')
    expect(shortKo('풍부한; 많은')).toBe('풍부한')
    expect(shortKo('아주아주아주아주아주아주 긴 뜻이에요')).toHaveLength(14)
  })

  it('오답은 같은 품사·같은 수준에서, 같은 뜻이나 서로 품는 뜻은 빼고, 날마다 같은 값', () => {
    const w = c('abundant#a', 'a', 'B2', '풍부한, 많은')
    const cands = [
      w,
      c('rich#a', 'a', 'B2', '풍부한'), // 같은 뜻 → 빼기
      c('plenty#a', 'a', 'B2', '풍부한 양의'), // 품는 뜻 → 빼기
      c('scarce#a', 'a', 'B2', '부족한, 드문'),
      c('brave#a', 'a', 'B2', '용감한'),
      c('calm#a', 'a', 'B2', '차분한'),
      c('run#v', 'v', 'B2', '달리다'), // 품사 다름
      c('tiny#a', 'a', 'A1', '아주 작은'), // 수준 다름 (같은 수준이 3개 넘으면 안 씀)
    ]
    const alt = quizAlt(w, cands, '2026-12-09')
    expect(['부족한', '용감한', '차분한']).toContain(alt)
    expect(quizAlt(w, cands, '2026-12-09')).toBe(alt)
    // 같은 품사가 없으면 아무 단어에서라도
    expect(quizAlt(c('go#v', 'v', 'A1', '가다'), [c('red#a', 'a', 'A1', '빨간')], 'd')).toBe('빨간')
    // 고를 게 없으면 빈 값
    expect(quizAlt(w, [w], 'd')).toBe('')
    // 뜻이 사실상 같은 단어가 뽑히면 다음 단어로, 모두 그러면 보기를 내지 않는다 (12/27)
    expect(quizAlt(w, cands, '2026-12-09', (id) => shortKo(cands.find((x) => x.id === id)!.ko) === alt)).not.toBe(alt)
    expect(quizAlt(w, cands, '2026-12-09', () => true)).toBe('')
  })
})

describe('shortKo — 괄호 (12/20 K11)', () => {
  it('괄호 안 구분자에서 자르지 않는다', () => {
    expect(shortKo('(돈·시간의) 여유가 있다')).toBe('(돈·시간의) 여유가 있다')
    expect(shortKo('꺼리는, 마지못한')).toBe('꺼리는')
  })
})
