import { describe, expect, it } from 'vitest'
import { exampleAt, exampleKey, hasQuizSentence, quizExampleAt, quizExampleKey, senseExamples } from './WordDetail'
import { word } from '@/srs/testkit'

/* D2 (12/9): 예문마다 뜻 번호 s — 뜻 카드·빈칸은 대표 뜻 예문만, 다른 뜻 카드는 그 뜻 예문만 */
const abandon = word({
  lemma: 'abandon',
  pos: 'v',
  ko: '버리다',
  moreSenses: [{ ko: '포기하다' }],
  examples: [
    { en: 'They had to [abandon] the car.', s: 0 },
    { en: 'She [abandoned] her plan.', s: 1 },
    { en: 'The dog was [abandoned] by its owner.' }, // s 없음 = 대표 뜻
  ],
})

describe('예문 고르기', () => {
  it('대표 뜻 예문만 돌아가며 (s 없음 = 0)', () => {
    expect(senseExamples(abandon).map((x) => x.i)).toEqual([0, 2])
    expect(exampleAt(abandon, 0)?.en).toContain('car')
    expect(exampleAt(abandon, 1)?.en).toContain('dog')
    expect(exampleAt(abandon, 2)?.en).toContain('car')
  })
  it('다른 뜻 카드는 그 뜻 예문 (moreSenses[0] = 1번 뜻)', () => {
    expect(exampleAt(abandon, 0, 1)?.en).toContain('plan')
    expect(exampleAt(abandon, 0, 2)).toBeUndefined()
  })
  it('답 기록 이름은 원래 번호', () => {
    expect(exampleKey(abandon, 1)).toBe('e2')
    expect(exampleKey(abandon, 0, 1)).toBe('e1')
  })
  it('빈칸 퀴즈도 대표 뜻 예문만, 전용 문장과 번갈아', () => {
    const w = { ...abandon, quiz: [{ en: 'Q [abandon]' }] }
    expect(quizExampleAt(w, 0)?.en).toBe('Q [abandon]')
    expect(quizExampleAt(w, 1)?.en).toContain('dog')
    expect(quizExampleKey(w, 1)).toBe('e2')
    expect(quizExampleKey(abandon, 1)).toBe('e2')
  })
  it('대표 뜻 예문이 없으면 빈칸으로 안 낸다', () => {
    const only = word({ lemma: 'fine', examples: [{ en: 'Pay the [fine].', s: 1 }] })
    expect(hasQuizSentence(only)).toBe(false)
    expect(hasQuizSentence({ ...only, quiz: [{ en: 'a [fine] day' }] })).toBe(true)
    expect(exampleAt(only, 0)).toBeUndefined()
  })
})
