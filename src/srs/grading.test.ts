import { describe, expect, it } from 'vitest'
import { easyCheck, gradeSelf, gradeTyped, recallCalibration } from './grading'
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

describe('gradeSelf strict — C5: 「바로 앎」 조이기', () => {
  it('첫 두 번의 답은 빨라도 Good', () => {
    expect(gradeSelf('good', 800, { reps: 0 })).toBe(Rating.Good)
    expect(gradeSelf('good', 800, { reps: 1 })).toBe(Rating.Good)
  })
  it('그 뒤로는 1.5초 안일 때만 Easy', () => {
    expect(gradeSelf('good', 1_500, { reps: 2 })).toBe(Rating.Easy)
    expect(gradeSelf('good', 2_000, { reps: 5 })).toBe(Rating.Good)
  })
  it('몰랐음·겨우는 그대로', () => expect(gradeSelf('hard', 500, { reps: 3 })).toBe(Rating.Hard))
})

describe('easyCheck — C5: Easy·Good 뒤 다음 복습 정답률', () => {
  const H = 3_600_000
  /** 카드 하나: (등급, 다음 답 맞음?) 쌍을 하루 간격으로 */
  const card = (id: string, pairs: [number, boolean][]) =>
    pairs.flatMap(([r, ok], i) => [
      { cardId: id, skill: 'meaning' as const, at: i * 48 * H, rating: r, correct: true },
      { cardId: id, skill: 'meaning' as const, at: i * 48 * H + 24 * H, rating: ok ? 3 : 1, correct: ok },
    ])
  it('같은 판 다시 보기(12시간 안)는 세지 않는다', () => {
    const ls = [
      { cardId: 'a', skill: 'meaning' as const, at: 0, rating: 4, correct: true },
      { cardId: 'a', skill: 'meaning' as const, at: 10 * 60_000, rating: 1, correct: false },
    ]
    expect(easyCheck(ls).easy.n).toBe(0)
  })
  it('Easy 뒤 정답률이 85% 밑이고 30번 넘게 봤으면 조인다', () => {
    const bad = Array.from({ length: 40 }, (_, i) => card(`c${i}`, [[4, i % 4 !== 0]])).flat() // 75%
    const r = easyCheck(bad)
    expect(r.easy.n).toBe(40)
    expect(r.easy.acc).toBeCloseTo(0.75)
    expect(r.strict).toBe(true)
  })
  it('기록이 적거나 정답률이 괜찮으면 그대로', () => {
    expect(easyCheck(Array.from({ length: 10 }, (_, i) => card(`c${i}`, [[4, false]])).flat()).strict).toBe(false)
    expect(easyCheck(Array.from({ length: 40 }, (_, i) => card(`c${i}`, [[4, i % 10 !== 0]])).flat()).strict).toBe(false)
  })
  it('철자·듣기 카드는 안 본다', () => {
    expect(easyCheck([{ cardId: 's', skill: 'spelling', at: 0, rating: 4, correct: true }, { cardId: 's', skill: 'spelling', at: 30 * H, rating: 1, correct: false }]).easy.n).toBe(0)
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

describe('recallCalibration — 예측 기억률 대 실제 (12/10 M2)', () => {
  const H = 3_600_000
  const l = (cardId: string, at: number, r: number | undefined, correct: boolean, hint = false) => ({ cardId, skill: 'meaning' as const, at, r, correct, hint })
  it('같은 판에서 몇 분 뒤 다시 본 답은 안 센다', () => {
    const logs = [
      l('a|meaning', 0, undefined, true), // 첫 답
      l('a|meaning', 48 * H, 0.82, false), // 이틀 뒤 복습: 틀림 → 센다
      l('a|meaning', 48 * H + 10 * 60_000, 0.99, true), // 10분 뒤 다시 → 안 센다
      l('b|meaning', 0, undefined, true),
      l('b|meaning', 30 * H, 0.95, true, true), // 힌트 → 안 센다
    ]
    const c = recallCalibration(logs)
    expect(c.answers).toHaveLength(1)
    expect(c.answers[0].r).toBe(0.82)
    expect(c.bands.find((b) => b.label === '0.8~0.9')).toMatchObject({ n: 1, actual: 0 })
    expect(c.bands.find((b) => b.label === '0.9 위')!.n).toBe(0)
  })
  it('앞 답은 넓은 기록에서 찾는다 (최근 기록 밖의 앞 답)', () => {
    const before = l('a|meaning', 0, undefined, true)
    const now = l('a|meaning', 20 * H, 0.9, true)
    expect(recallCalibration([now], [before, now]).answers).toHaveLength(1)
    const soon = l('a|meaning', 1 * H, 0.97, true)
    expect(recallCalibration([soon], [before, soon]).answers).toHaveLength(0)
  })
})
