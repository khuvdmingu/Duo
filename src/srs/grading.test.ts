import { describe, expect, it } from 'vitest'
import { gradeSelf, gradeTyped } from './grading'
import { Rating } from './scheduler'

describe('gradeSelf (뜻 카드 스스로 채점)', () => {
  it('몰랐음·겨우는 그대로', () => {
    expect(gradeSelf('again', 500)).toBe(Rating.Again)
    expect(gradeSelf('hard', 500)).toBe(Rating.Hard)
  })
  it('알았음: 2.5초 안이면 Easy, 넘으면 Good', () => {
    expect(gradeSelf('good', 2_500)).toBe(Rating.Easy)
    expect(gradeSelf('good', 2_501)).toBe(Rating.Good)
  })
})

describe('gradeTyped (철자·듣기 자동 채점)', () => {
  it('틀리면 Again, 빠르면 Easy, 느리면 Hard', () => {
    expect(gradeTyped('spelling', false, 1000)).toBe(Rating.Again)
    expect(gradeTyped('spelling', true, 3000)).toBe(Rating.Easy)
    expect(gradeTyped('spelling', true, 8000)).toBe(Rating.Good)
    expect(gradeTyped('spelling', true, 13000)).toBe(Rating.Hard)
  })
})
