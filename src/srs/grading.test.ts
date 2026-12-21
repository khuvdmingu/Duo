import { describe, expect, it } from 'vitest'
import { acceptTyped, capFirstGrade, easyCheck, firstEasyStats, gradeSelf, gradeTyped, recallCalibration } from './grading'
import { Rating } from './scheduler'
import { word } from './testkit'
import { acceptAlts } from '@/lib/wordForms'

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

describe('capFirstGrade — 첫 답은 빨라도 「알았음」까지만 (12/10 P1)', () => {
  it('뜻·다른 뜻 카드는 복습 0·1번째 답', () => {
    expect(capFirstGrade('meaning', 0, Rating.Easy)).toBe(Rating.Good)
    expect(capFirstGrade('meaning', 1, Rating.Easy)).toBe(Rating.Good)
    expect(capFirstGrade('sense', 1, Rating.Easy)).toBe(Rating.Good)
    expect(capFirstGrade('meaning', 2, Rating.Easy)).toBe(Rating.Easy)
  })
  it('빈칸·듣기 카드는 첫 답만', () => {
    expect(capFirstGrade('spelling', 0, Rating.Easy)).toBe(Rating.Good)
    expect(capFirstGrade('listening', 0, Rating.Easy)).toBe(Rating.Good)
    expect(capFirstGrade('listening', 1, Rating.Easy)).toBe(Rating.Easy)
  })
  it('「바로 앎」 말고는 그대로', () => {
    for (const g of [Rating.Again, Rating.Hard, Rating.Good]) expect(capFirstGrade('meaning', 0, g)).toBe(g)
  })
})

describe('easyCheck — 뒤집기 카드 기록만 (12/10)', () => {
  it('「빈칸으로」 모드의 쓰기 답(fill)은 안 센다', () => {
    const H = 3_600_000
    const logs = [
      { cardId: 'a|meaning', skill: 'meaning' as const, at: 0, rating: Rating.Easy, correct: true, fmt: 'fill' as const },
      { cardId: 'a|meaning', skill: 'meaning' as const, at: 48 * H, rating: Rating.Good, correct: false, fmt: 'fill' as const },
      { cardId: 'b|meaning', skill: 'meaning' as const, at: 0, rating: Rating.Easy, correct: true, fmt: 'card' as const },
      { cardId: 'b|meaning', skill: 'meaning' as const, at: 48 * H, rating: Rating.Good, correct: true, fmt: 'card' as const },
      { cardId: 'c|meaning', skill: 'meaning' as const, at: 0, rating: Rating.Easy, correct: true }, // 12/9 전 기록 (꼴 없음)
      { cardId: 'c|meaning', skill: 'meaning' as const, at: 48 * H, rating: Rating.Good, correct: true },
    ]
    expect(easyCheck(logs).easy).toEqual({ n: 2, acc: 1 })
  })
})

describe('firstEasyStats — 첫 답 「바로 앎」 크기 (12/10 P1 리포트)', () => {
  const D = 86_400_000
  it('첫 답 중 「바로 앎」 비율과 한 달 넘게 뒤로 간 카드', () => {
    const now = 100 * D
    const logs = [
      { cardId: 'a#n|meaning', skill: 'meaning' as const, at: 90 * D, rating: Rating.Easy },
      { cardId: 'b#n|meaning', skill: 'meaning' as const, at: 90 * D, rating: Rating.Good, capped: true },
      { cardId: 'c#n|meaning', skill: 'meaning' as const, at: 90 * D, rating: Rating.Good },
      { cardId: 'k#n|meaning', skill: 'meaning' as const, at: 90 * D, rating: Rating.Easy },
    ]
    const card = (wordId: string, due: number) => ({ id: `${wordId}|meaning`, wordId, skill: 'meaning' as const, due, fsrs: { reps: 1, lapses: 0 } })
    const s = firstEasyStats(logs, [card('a#n', 144 * D), card('c#n', 95 * D), card('k#n', 144 * D)], new Set(['k#n']), now)
    expect(s).toEqual({ first: 4, easy: 3, far: 1 })
  })
})

describe('acceptTyped — 쓰기 답 판정 (12/10 Q3)', () => {
  it('영·미 다른 철자 (forms) 를 받는다', () => {
    expect(acceptTyped('color', 'colour', ['color'])).toBe(true)
    expect(acceptTyped('colour', 'colour', ['color'])).toBe(true)
    expect(acceptTyped('colr', 'colour', ['color'])).toBe(false)
    // 빈칸: 앞 절반을 보여 주고 나머지만 쓰기 — colo + r
    expect(acceptTyped('r', 'colour', ['color'], 'colo')).toBe(true)
    expect(acceptTyped('ur', 'colour', ['color'], 'colo')).toBe(true)
  })
  it('띄어쓰기·하이픈은 지우고 견준다', () => {
    expect(acceptTyped('icecream', 'ice cream')).toBe(true)
    expect(acceptTyped('wifi', 'Wi-Fi')).toBe(true)
    expect(acceptTyped('percent', 'per cent')).toBe(true)
    expect(acceptTyped('T shirt', 't-shirt')).toBe(true)
    expect(acceptTyped('', 'ice cream')).toBe(false)
  })
  it('빈 칸·딴 단어는 틀림', () => {
    expect(acceptTyped('  ', 'abandon')).toBe(false)
    expect(acceptTyped('abandom', 'abandon')).toBe(false)
  })
})

describe('gradeSlider — 엄격 모드도 (Duet L8)', () => {
  it('엄격 모드가 아니면 85 이상은 바로 앎', async () => {
    const { gradeSlider } = await import('./grading')
    expect(gradeSlider(90)).toBe(4)
    expect(gradeSlider(90, 5000)).toBe(4)
  })
  it('엄격 모드: 복습 2번 넘고 1.5초 안일 때만 바로 앎, 아니면 알았음', async () => {
    const { gradeSlider } = await import('./grading')
    expect(gradeSlider(90, 1000, { reps: 3 })).toBe(4)
    expect(gradeSlider(90, 2000, { reps: 3 })).toBe(3)
    expect(gradeSlider(90, 1000, { reps: 1 })).toBe(3)
    expect(gradeSlider(10, 1000, { reps: 3 })).toBe(1)
  })
})

describe('acceptTyped — 앞뒤 문장부호 (12/20 K3)', () => {
  it('끝 마침표·쉼표·따옴표는 무시하고, 낱말 안의 아포스트로피는 남긴다', () => {
    expect(acceptTyped('abandon.', 'abandon')).toBe(true)
    expect(acceptTyped('don.', 'abandon', [], 'aban')).toBe(true)
    expect(acceptTyped('"abandon",', 'abandon')).toBe(true)
    expect(acceptTyped("don't", "don't")).toBe(true)
    expect(acceptTyped('dont', "don't")).toBe(false)
  })
})

describe('acceptTyped — 이 자리의 꼴만 받는다 (12/20 K2·K5)', () => {
  const begin = word({ lemma: 'begin', pos: 'v', irr: { kind: 'verb', forms: ['began', 'begun'] }, forms: ['began', 'begun'] })
  const go = word({ lemma: 'go', pos: 'v', irr: { kind: 'verb', forms: ['went', 'gone'] }, forms: ['went', 'gone'] })
  const good = word({ lemma: 'good', pos: 'adj', irr: { kind: 'compare', forms: ['better', 'best'] }, forms: ['better', 'best'] })
  const flavour = word({ lemma: 'flavour', pos: 'n', forms: ['flavor'] })
  const colour = word({ lemma: 'colour', pos: 'n', forms: ['color'] })
  it('빈칸: began 자리에 begun, good 자리에 better 는 틀림', () => {
    expect(acceptTyped('gun', 'began', acceptAlts(begin, 'began'), 'be')).toBe(false)
    expect(acceptTyped('gan', 'begin', acceptAlts(begin, 'begin'), 'be')).toBe(false)
    expect(acceptTyped('better', 'good', acceptAlts(good, 'good'))).toBe(false)
    expect(acceptTyped('gan', 'began', acceptAlts(begin, 'began'), 'be')).toBe(true)
  })
  it('듣기: go 를 듣고 went 는 틀림', () => {
    expect(acceptTyped('went', 'go', acceptAlts(go, 'go'))).toBe(false)
  })
  it('변화형 빈칸도 영·미 철자를 받는다', () => {
    expect(acceptTyped('ors', 'flavours', acceptAlts(flavour, 'flavours'), 'flav')).toBe(true)
    expect(acceptTyped('flavors', 'flavours', acceptAlts(flavour, 'flavours'), 'flav')).toBe(true)
    expect(acceptTyped('r', 'colour', acceptAlts(colour, 'colour'), 'colo')).toBe(true)
    expect(acceptTyped('flavor', 'flavours', acceptAlts(flavour, 'flavours'), 'flav')).toBe(false)
  })
})
