import { describe, expect, it } from 'vitest'
import { FAST_MAX_MISS, fastVerdict, withoutGoal } from '@/srs/scoreLevel'
import { bandOf, bandPassed, bulkCheckDays, BULK_CHECK_EVERY, fastMore, fastNeedsMore, levelCuts, screeningOrder, type FastBand, type YesNoAnswer } from './yesno'
import { knowProb } from '@/srs/model'
import { word } from '@/srs/testkit'
import type { Level } from '@/data/types'
import pseudowords from '@/data/pseudowords.json'
import { buildFormIndex } from '@/lib/wordForms'
import { appWordsForTest } from '@/features/compose/testdata'

describe('가짜 단어 목록 (12/27)', () => {
  const fake = pseudowords as string[]
  it('앱 단어나 그 꼴과 겹치지 않는다', () => {
    const forms = buildFormIndex(appWordsForTest())
    expect(fake.filter((w) => forms.has(w))).toEqual([])
  })
  it('진짜로 쓰이는 이름과 말, 철자만 틀린 말이 없다 (scripts/pseudowords-clean.py 를 돌렸나)', () => {
    expect(['ghana', 'megan', 'semen', 'sauron', 'metalic', 'miscrable', 'seculity'].filter((w) => fake.includes(w))).toEqual([])
    // 한 번에 30개 넘게 뽑으니 넉넉해야 한다
    expect(new Set(fake).size).toBeGreaterThan(2000)
  })
})

describe('fastVerdict — C3: 순차 표본', () => {
  it('20개 다 맞으면 통과', () => expect(fastVerdict(20, 20, false)).toBe('pass'))
  // 12/10 결정 ④: 하나 틀리면 10개 더, 30개 중 29개 (예전: 한두 개 틀리면 10개 더, 30개 중 28개)
  it('하나 틀리면 10개 더', () => expect(fastVerdict(20, 19, false)).toBe('more'))
  it('둘 넘게 틀리면 통과 못 함', () => {
    expect(fastVerdict(20, 18, false)).toBe('fail')
    expect(fastVerdict(20, 17, false)).toBe('fail')
  })
  it('더 물은 뒤엔 30개 중 29개(틀린 게 하나까지)여야 통과', () => {
    expect(fastVerdict(30, 29, true)).toBe('pass')
    expect(fastVerdict(30, 28, true)).toBe('fail')
  })
  it('더 묻는 10개를 다 답하지 않고 나가면 통과 못 함 (12/10 F2)', () => {
    for (let asked = 21; asked < 30; asked++) expect(fastVerdict(asked, asked - 1, true)).toBe('fail')
    expect(fastVerdict(21, 19, true)).toBe('fail')
    expect(fastVerdict(31, 30, true)).toBe('pass')
  })
  it('15개 밑으로 답했으면 통과 못 함', () => expect(fastVerdict(12, 12, false)).toBe('fail'))
  it('20개를 못 채운 표본은 그 수준에 남은 단어가 20개 밑일 때만 통과 (3차 B2)', () => {
    for (let k = 15; k < 20; k++) expect(fastVerdict(k, k, false, 500)).toBe('fail')
    expect(fastVerdict(17, 17, false, 17)).toBe('pass') // 남은 게 17개뿐
    expect(fastVerdict(17, 17, false)).toBe('fail') // 모르면 통과 아님
    expect(fastVerdict(20, 20, false, 500)).toBe('pass')
  })
  it('실제로 80% 아는 수준이 통과할 확률: 예전 21% → 약 4%', () => {
    const C = (n: number, k: number) => {
      let r = 1
      for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1)
      return r
    }
    const binom = (n: number, k: number, p: number) => C(n, k) * p ** k * (1 - p) ** (n - k)
    const p = 0.8
    const old = binom(20, 18, p) + binom(20, 19, p) + binom(20, 20, p)
    // 12/10 규칙: 20/20, 또는 19/20 뒤 10/10
    const now = binom(20, 20, p) + binom(20, 19, p) * binom(10, 10, p)
    expect(old).toBeCloseTo(0.206, 2)
    expect(now).toBeLessThan(0.02)
    // 90% 아는 수준: 12/9 규칙 42% → 12/10 규칙 약 20%
    const q = 0.9
    expect(binom(20, 20, q) + binom(20, 19, q) * binom(10, 10, q)).toBeLessThan(0.22)
    expect(FAST_MAX_MISS).toBe(1)
  })
})

describe('fastNeedsMore', () => {
  const ans = (lv: Level, ok: number, n = 20): YesNoAnswer[] =>
    Array.from({ length: n }, (_, i) => ({ item: { text: `w${i}`, real: true, word: word({ lemma: `${lv}w${i}`, level: lv }) }, yes: i < ok, ms: 3000 }))
  it('그 수준만 본다', () => {
    const a = [...ans('A1', 19), ...ans('A2', 20)]
    expect(fastNeedsMore(a, 'A1')).toBe(true)
    expect(fastNeedsMore(a, 'A2')).toBe(false)
  })
  it('이미 더 물었으면(20개 넘게) 다시 안 묻는다', () => expect(fastNeedsMore(ans('B1', 29, 30), 'B1')).toBe(false))
})

describe('한꺼번에 뺀 단어의 확인 카드 — C3', () => {
  it('5개에 하나, 7~30일에 흩어서', () => {
    expect(BULK_CHECK_EVERY).toBe(5)
    const days = Array.from({ length: 900 }, (_, i) => i).filter((i) => i % BULK_CHECK_EVERY === 0).map(bulkCheckDays)
    expect(days).toHaveLength(180)
    expect(Math.min(...days)).toBe(7)
    expect(Math.max(...days)).toBe(30)
  })
})

describe('withoutGoal — 결정 ③: 목표 수준은 빠른 거르기에서 뺀다', () => {
  it('B2·C1 이 목표면 A1~B1 만', () => expect(withoutGoal(['A1', 'A2', 'B1', 'B2'], ['B2', 'C1'])).toEqual(['A1', 'A2', 'B1']))
})

describe('screeningOrder — C2: 모를 법한 단어 쪽으로', () => {
  const pool = [
    word({ lemma: 'cat', level: 'A1', priority: 1 }),
    word({ lemma: 'measure', level: 'B2', priority: 2 }),
    word({ lemma: 'ubiquitous', level: 'C1', priority: 3 }),
    word({ lemma: 'transparency', level: 'C1', priority: 4 }),
    word({ lemma: 'harvest', level: 'B1', priority: 5 }),
  ]
  it('모델이 준비 안 됐으면 예전처럼 쉬운 수준부터', () => {
    expect(screeningOrder(pool, { ready: false, theta: 0, delta: {} }, ['B2', 'C1']).map((w) => w.lemma)).toEqual(['cat', 'harvest', 'measure', 'ubiquitous', 'transparency'])
  })
  it('준비됐으면 알 확률 30~95% 만, 목표 수준 먼저, 50%에 가까운 단어부터', () => {
    // θ = 1.0: A1(b≈−2.4) p≈0.97 → 뺌, B1 p≈0.8, B2 p≈0.6, C1 p≈0.4 안팎
    const out = screeningOrder(pool, { ready: true, theta: 1.0, delta: {} }, ['B2', 'C1']).map((w) => w.lemma)
    expect(out).not.toContain('cat')
    expect(out.at(-1)).toBe('harvest') // 목표 수준이 아니라 맨 뒤
    expect(out.slice(0, 3).sort()).toEqual(['measure', 'transparency', 'ubiquitous'])
  })
  it('목표 수준은 95% 넘어도 내고 알 확률 높은 것부터 (3차 A1, 결정 ①)', () => {
    // θ = 4: B2 도 0.95 를 넘는다 — 예전엔 목표 단어인데 어디에서도 안 나왔다
    const out = screeningOrder(pool, { ready: true, theta: 4, delta: {} }, ['B2', 'C1']).map((w) => w.lemma)
    expect(out[0]).toBe('measure') // B2 가 C1 보다 알 확률이 높다
    expect(out.slice(0, 3).sort()).toEqual(['measure', 'transparency', 'ubiquitous'])
    expect(out).not.toContain('cat') // 목표 밖은 예전처럼 95% 넘으면 안 냄
    const m = { ready: true, theta: 1.0, delta: {} }
    const goal = screeningOrder(pool, m, ['B2', 'C1']).filter((w) => w.level === 'B2' || w.level === 'C1')
    const ps = goal.map((w) => knowProb(m as never, w))
    expect([...ps].sort((a, b) => b - a)).toEqual(ps)
  })
  it('거의 모르는 단어(30% 밑)는 거르지 않는다', () => {
    const out = screeningOrder(pool, { ready: true, theta: -2.5, delta: {} }, ['B2', 'C1']).map((w) => w.lemma)
    expect(out).not.toContain('ubiquitous')
    expect(out).toContain('cat')
  })
})

describe('빈도 띠 (12/12)', () => {
  it('수준마다 난이도의 가운데값으로 흔한 절반 · 드문 절반을 나눈다', () => {
    const ws = [1, 0.5, 0.1, -0.1, -0.5, -1].map((fz, i) => word({ lemma: `bandw${i}`, level: 'B1', fz }))
    const cuts = levelCuts([...ws, word({ lemma: 'other', level: 'A1', fz: 0 })])
    expect(ws.map((w) => bandOf(w, cuts))).toEqual(['hi', 'hi', 'hi', 'lo', 'lo', 'lo'])
    // 수준이 없는(직접 넣은) 단어 · 빈도가 없는 단어도 죽지 않는다
    expect(bandOf(word({ lemma: 'nolevel', level: null }), cuts)).toBe('hi')
  })
  it('흔한 절반만의 통과: 20개를 다 맞혀야 한다 (하나 틀리면 더 묻는 길이 없다)', () => {
    expect(bandPassed(20, 0)).toBe(true)
    expect(bandPassed(19, 0)).toBe(false)
    expect(bandPassed(20, 1)).toBe(false)
    expect(bandPassed(30, 1)).toBe(false)
  })
})

describe('fastMore — 12/12: 수준이 통과 못 하면 흔한 절반만 따로', () => {
  let seq = 0
  const mk = (lv: Level, band: FastBand, yes: boolean, salvage = false): YesNoAnswer => ({
    item: { text: `m${seq}`, real: true, word: word({ lemma: `more${seq++}`, level: lv }), band, ...(salvage ? { salvage: true } : {}) },
    yes,
    ms: 3000,
  })
  const run = (lv: Level, hiMiss: number, loMiss: number, n = 10) => [
    ...Array.from({ length: n }, (_, i) => mk(lv, 'hi', i >= hiMiss)),
    ...Array.from({ length: n }, (_, i) => mk(lv, 'lo', i >= loMiss)),
  ]
  it('다 맞으면 더 안 묻고, 하나 틀리면 수준 전체에서 10개 더 (예전 그대로)', () => {
    expect(fastMore(run('B1', 0, 0), 'B1')).toBeNull()
    expect(fastMore(run('B1', 0, 1), 'B1')).toEqual({ n: 10 })
  })
  it('드문 절반에서만 둘 넘게 틀리면 흔한 절반만 20개를 채울 만큼 더', () => {
    expect(fastMore(run('B1', 0, 3), 'B1')).toEqual({ n: 10, band: 'hi' })
  })
  it('흔한 절반에서 하나라도 틀렸으면 안 묻는다', () => {
    expect(fastMore(run('B1', 1, 2), 'B1')).toBeNull()
    expect(fastMore(run('B1', 2, 2), 'B1')).toBeNull()
  })
  it('더 물은 뒤에는 맞혔든 틀렸든 다시 안 묻는다', () => {
    const base = run('B1', 0, 3)
    const extra = (miss: number) => Array.from({ length: 10 }, (_, i) => mk('B1', 'hi', i >= miss, true))
    expect(fastMore([...base, ...extra(0)], 'B1')).toBeNull()
    expect(fastMore([...base, ...extra(1)], 'B1')).toBeNull()
    // 더 물은 문항은 수준 판정에 안 들어간다 (30개가 됐다고 「10개 더 물은 수준」으로 보지 않는다)
    expect(fastNeedsMore([...run('B1', 0, 1), ...extra(0)], 'B1')).toBe(true)
  })
})
