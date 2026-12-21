import { describe, expect, it } from 'vitest'
import { adaptOrder, fitModel, FREQ_COEF, FREQ_FIT_MIN, knowProb, wordDifficulty } from './model'
import { log, settings, word } from './testkit'
import type { Word } from '@/data/types'

const DAY = 86_400_000
const T0 = Date.UTC(2026, 11, 1)

/** 수준이 섞인 단어 묶음: 알아요 몇 개 + 외울게요 몇 개 */
function base() {
  const known = Array.from({ length: 20 }, (_, i) =>
    word({ lemma: `known${i}`, level: i % 2 ? 'B1' : 'B2', status: 'known', decision: { kind: 'known', at: T0, via: 'intro' } }),
  )
  const learn = Array.from({ length: 10 }, (_, i) =>
    word({ lemma: `learn${i}`, level: 'B2', status: 'learning', decision: { kind: 'learn', at: T0, via: 'intro' } }),
  )
  return [...known, ...learn]
}

describe('fitModel — B1: 방금 본 단어를 맞힌 것을 「원래 알던 것」으로 세지 않는다', () => {
  it('외울게요 30개를 바퀴 끝 떠올리기에서 모두 맞혀도 θ 가 오르지 않는다', () => {
    const words = base()
    const before = fitModel(words, [], [], settings())

    const fresh = Array.from({ length: 30 }, (_, i) =>
      word({ lemma: `fresh${i}`, level: 'C1', status: 'learning', decision: { kind: 'learn', at: T0 + DAY, via: 'intro' } }),
    )
    // 몇 분 뒤 떠올리기에서 모두 맞힘 (뜻 카드 첫 답)
    const logs = fresh.map((w, i) => log({ wordId: w.id, at: T0 + DAY + 600_000 + i * 1000, correct: true, rating: 3 }))
    const after = fitModel([...words, ...fresh], logs, [], settings())

    // 「외울게요」 = 모르는 단어라는 관찰만 들어가니 θ 는 그대로이거나 내려가야 한다
    expect(after.theta).toBeLessThanOrEqual(before.theta + 1e-9)
  })

  it('외울게요 단어의 떠올리기 결과는 맞든 틀리든 θ 에 영향이 없다', () => {
    const fresh = Array.from({ length: 30 }, (_, i) =>
      word({ lemma: `fresh${i}`, level: 'C1', status: 'learning', decision: { kind: 'learn', at: T0, via: 'intro' } }),
    )
    const words = [...base(), ...fresh]
    const right = fresh.map((w, i) => log({ wordId: w.id, at: T0 + i, correct: true }))
    const wrong = fresh.map((w, i) => log({ wordId: w.id, at: T0 + i, correct: false, rating: 1 }))
    expect(fitModel(words, right, [], settings()).theta).toBeCloseTo(fitModel(words, wrong, [], settings()).theta, 9)
  })

  it('알아요 단어의 첫 뜻 답은 확인(decision.check)으로만 한 번 센다', () => {
    const w = word({ lemma: 'checked', status: 'known', decision: { kind: 'known', at: T0, via: 'intro', check: { at: T0 + 3 * DAY, ok: true } } })
    const words = [...base(), w]
    const withLog = fitModel(words, [log({ wordId: w.id, at: T0 + 3 * DAY, correct: true })], [], settings())
    const noLog = fitModel(words, [], [], settings())
    expect(withLog.theta).toBeCloseTo(noLog.theta, 9)
  })

  it('고른 것이 없는 옛 단어는 예전처럼 첫 뜻 답을 센다', () => {
    const old = Array.from({ length: 20 }, (_, i) => word({ lemma: `old${i}`, level: 'C1', status: 'learning' }))
    const words = [...base(), ...old]
    const right = fitModel(words, old.map((w, i) => log({ wordId: w.id, at: T0 + i, correct: true })), [], settings())
    const wrong = fitModel(words, old.map((w, i) => log({ wordId: w.id, at: T0 + i, correct: false, rating: 1 })), [], settings())
    expect(right.theta).toBeGreaterThan(wrong.theta)
  })
})

describe('fitModel — D3: 같은 표제어의 품사 줄은 한 단어로 센다', () => {
  it('account#n·account#v 를 둘 다 「알아요」 해도 한 단어를 「알아요」 한 것과 θ 가 같다', () => {
    const k = { kind: 'known' as const, at: T0, via: 'check' as const }
    // 품사 묶음 보정(pos:n·pos:v)이 끼지 않게 묶음을 만들지 않는 품사(prep·det)로 무게만 본다
    const a = word({ id: 'round#prep', lemma: 'round', pos: 'prep', level: 'C1', status: 'known', decision: k })
    const b = word({ id: 'round#det', lemma: 'round', pos: 'det', level: 'C1', status: 'known', decision: k })
    const one = fitModel([...base(), a], [], [], settings())
    const two = fitModel([...base(), a, b], [], [], settings())
    const old = fitModel([...base(), a, { ...b, lemma: 'round2' }], [], [], settings()) // 예전처럼 두 단어로 셌다면
    expect(two.theta).toBeCloseTo(one.theta, 9)
    expect(old.theta).toBeGreaterThan(one.theta)
  })
})

describe('fitModel — 외래어 묶음 (12/9)', () => {
  it('외래어를 잘 알면 외래어 묶음 보정이 오르고, 아직 안 본 외래어의 알 확률이 오른다', () => {
    const k = { kind: 'known' as const, at: T0, via: 'check' as const }
    const learn = { kind: 'learn' as const, at: T0, via: 'intro' as const }
    const ws = [
      ...base(),
      // 외래어 C1 20개는 다 알고, 외래어 아닌 C1 20개는 다 모름
      ...Array.from({ length: 20 }, (_, i) => word({ lemma: `loanw${i}q`, level: 'C1', status: 'known', decision: k, loan: { ko: '외래', same: true } })),
      ...Array.from({ length: 20 }, (_, i) => word({ lemma: `plain${i}q`, level: 'C1', status: 'learning', decision: learn })),
    ]
    const m = fitModel(ws, [], [], settings())
    expect(m.delta['loan:same']).toBeGreaterThan(0.3)
    const unseenLoan = word({ lemma: 'scenario', level: 'C1', loan: { ko: '시나리오', same: true } })
    const unseenPlain = word({ lemma: 'scenarix', level: 'C1' })
    expect(knowProb(m, unseenLoan)).toBeGreaterThan(knowProb(m, unseenPlain))
  })
})

describe('wordDifficulty — C6: 빈도', () => {
  it('빈도 자료가 없으면 예전과 같다', () => {
    expect(wordDifficulty(word({ lemma: 'measure', level: 'B2' }))).toBeCloseTo(0.5, 9)
  })
  it('같은 수준에서 더 흔한 단어가 쉽다', () => {
    const common = wordDifficulty(word({ lemma: 'measure', level: 'B2', fz: 1 }))
    const rare = wordDifficulty(word({ lemma: 'measure', level: 'B2', fz: -1 }))
    expect(common).toBeLessThan(rare)
    expect(rare - common).toBeCloseTo(2 * FREQ_COEF, 9)
  })
})

describe('adaptOrder', () => {
  it('기록이 모자라면(ready=false) 순서를 그대로 둔다', () => {
    const pool = [word({ level: 'C1' }), word({ level: 'A1' }), word({ level: 'B2' })]
    const m = fitModel([], [], [], settings())
    expect(m.ready).toBe(false)
    expect(adaptOrder(m, pool)).toEqual(pool)
  })

  it('알 확률 45~90% → 45% 아래 → 90% 넘음 순서, 직접 넣은 단어는 맨 앞', () => {
    const m = { ...fitModel(base(), [], [], settings()), ready: true, theta: 0.5, delta: {}, clusters: [] }
    const easy = word({ lemma: 'cat', level: 'A1' })
    const hard = word({ lemma: 'incomprehensibility', level: 'C1' })
    const mid = word({ lemma: 'measure', level: 'B2' })
    const mine = word({ lemma: 'zeitgeist', level: null, source: 'user' })
    const band = (w: Word) => knowProb(m, w)
    expect(band(easy)).toBeGreaterThan(0.9)
    expect(band(hard)).toBeLessThan(0.45)
    expect(band(mid)).toBeGreaterThanOrEqual(0.45)
    expect(adaptOrder(m, [easy, hard, mid, mine]).map((w) => w.lemma)).toEqual(['zeitgeist', 'measure', 'incomprehensibility', 'cat'])
  })

  it('목표 밖 쉬운 단어는 알 확률이 딱 좋아도 목표 단어가 다 나온 뒤에 (12/22)', () => {
    const m = { ...fitModel(base(), [], [], settings()), ready: true, theta: 0.5, delta: {}, clusters: [] }
    const moon = word({ lemma: 'unusually', level: 'A2' })
    const hard = word({ lemma: 'incomprehensibility', level: 'C1' })
    const mid = word({ lemma: 'measure', level: 'B2' })
    expect(knowProb(m, moon)).toBeLessThan(0.9)
    expect(adaptOrder(m, [moon, hard, mid]).map((w) => w.lemma)).toEqual(['unusually', 'measure', 'incomprehensibility']) // 목표를 안 주면 예전 그대로
    expect(adaptOrder(m, [moon, hard, mid], ['B2', 'C1']).map((w) => w.lemma)).toEqual(['measure', 'incomprehensibility', 'unusually'])
  })
})

describe('fitModel — M3: 학습 패턴의 판 나누기는 판 번호(sess)로 (12/10)', () => {
  it('20분 안에 이어 한 두 판도 판 번호가 다르면 두 판으로 센다', () => {
    const words = Array.from({ length: 4 }, (_, i) => word({ id: `m3w${i}#n`, lemma: `mthree${i}`, level: 'B1' }))
    const T = new Date('2026-12-09T08:00:00').getTime()
    const logs = [
      log({ wordId: words[0].id, at: T, sess: T }),
      log({ wordId: words[1].id, at: T + 60_000, sess: T }),
      log({ wordId: words[2].id, at: T + 5 * 60_000, sess: T + 5 * 60_000 }),
      log({ wordId: words[3].id, at: T + 6 * 60_000, sess: T + 5 * 60_000 }),
    ]
    const m = fitModel(words, logs, [], settings())
    expect(m.slots.reduce((a, s) => a + s.sessions, 0)).toBe(2)
    // 판 번호가 없는 옛 기록은 예전처럼 20분 틈으로 한 판
    const old = fitModel(words, logs.map(({ sess: _, ...l }) => l), [], settings())
    expect(old.slots.reduce((a, s) => a + s.sessions, 0)).toBe(1)
  })
})

describe('fitModel — P3: 빠른 거르기로 한꺼번에 뺀 단어 (12/10)', () => {
  const placement = { at: 1, levels: { A1: 0.97, A2: 0.93, B1: 0.85, B2: 0.6, C1: 0.35 }, falseAlarm: 0, startLevel: 'B2' as const, estimatedWords: null }
  const lvWords = (level: 'A1' | 'A2' | 'B1' | 'B2' | 'C1', n: number, p: Partial<Parameters<typeof word>[0]> = {}) =>
    Array.from({ length: n }, (_, i) => word({ id: `p3${level}${i}#n`, lemma: `pthree${level.toLowerCase()}${i}`, level, ...p }))
  it('확인 전인 한꺼번에 뺀 단어는 θ 를 부풀리지 않는다', () => {
    const fresh = [...lvWords('A1', 400), ...lvWords('A2', 400), ...lvWords('B2', 300)]
    const before = fitModel(fresh, [], [placement], settings())
    const bulk = fresh.map((w) =>
      w.level === 'B2' ? w : { ...w, status: 'known' as const, decision: { kind: 'known' as const, at: 2, via: 'check' as const }, screened: { at: 2, ok: true, bulk: `fb-2-${w.level}` } },
    )
    const after = fitModel(bulk, [], [placement], settings())
    expect(after.theta).toBeCloseTo(before.theta, 6)
  })
  it('확인 카드를 본 단어는 센다 (맞힘은 앎, 틀림은 모름)', () => {
    const base = lvWords('B1', 40)
    const checked = (ok: boolean) => base.map((w) => ({ ...w, status: 'known' as const, decision: { kind: 'known' as const, at: 2, via: 'check' as const, check: { at: 3, ok } }, screened: { at: 2, ok: true, bulk: 'fb-2-B1' } }))
    const up = fitModel(checked(true), [], [placement], settings()).theta
    const down = fitModel(checked(false), [], [placement], settings()).theta
    expect(up).toBeGreaterThan(down + 0.3)
  })
})

describe('fitModel — 12/12: 빈도 계수 · 스스로 채점한 「안다」', () => {
  const screened = (i: number, fz: number, ok: boolean): Word =>
    word({ lemma: `freq${i}`, level: 'B2', fz, status: ok ? 'known' : 'new', ...(ok ? { decision: { kind: 'known', at: T0, via: 'check' } } : {}), screened: { at: T0, ok } })

  it('기록이 적으면 빈도 계수는 출발값 그대로', () => {
    const ws = Array.from({ length: 20 }, (_, i) => screened(i, i % 2 ? 0.5 : -0.5, i % 2 === 1))
    expect(fitModel(ws, [], [], settings()).freqCoef).toBe(FREQ_COEF)
  })
  it('흔한 단어는 알고 드문 단어는 모르면 계수가 커지고, 빈도와 상관없이 맞히면 작아진다', () => {
    const n = FREQ_FIT_MIN * 2
    const strong = Array.from({ length: n }, (_, i) => screened(i, i % 2 ? 0.5 : -0.5, i % 2 === 1))
    const flat = Array.from({ length: n }, (_, i) => screened(i, i % 2 ? 0.5 : -0.5, i % 4 < 2))
    const a = fitModel(strong, [], [], settings())
    const b = fitModel(flat, [], [], settings())
    expect(a.freqCoef!).toBeGreaterThan(FREQ_COEF + 0.3)
    expect(b.freqCoef!).toBeLessThan(FREQ_COEF)
    // 맞춘 계수가 알 확률에 쓰인다
    const common = word({ lemma: 'commonx', level: 'B2', fz: 0.5 })
    const rare = word({ lemma: 'rarexxx', level: 'B2', fz: -0.5 })
    expect(knowProb(a, common) - knowProb(a, rare)).toBeGreaterThan(knowProb(b, common) - knowProb(b, rare))
  })
  it('확인에서 자주 틀리면, 아직 확인 안 한 「안다」를 덜 믿는다 (θ 가 낮아진다)', () => {
    const unverified = Array.from({ length: 40 }, (_, i) => word({ lemma: `unv${i}`, level: 'B2', status: 'known', decision: { kind: 'known', at: T0, via: 'check' } }))
    const verified = (ok: boolean) =>
      Array.from({ length: 20 }, (_, i) =>
        word({ lemma: `ver${i}`, level: 'B1', status: ok || i % 2 ? 'known' : 'learning', decision: { kind: 'known', at: T0, via: 'check', check: { at: T0 + DAY, ok: ok || i % 2 === 1 } } }),
      )
    const good = fitModel([...unverified, ...verified(true)], [], [], settings())
    const bad = fitModel([...unverified, ...verified(false)], [], [], settings())
    expect(good.checkPass).toMatchObject({ n: 20, ok: 20 })
    expect(bad.checkPass).toMatchObject({ n: 20, ok: 10 })
    expect(bad.checkPass!.rate).toBeLessThan(0.65)
    expect(bad.theta).toBeLessThan(good.theta)
  })
})
