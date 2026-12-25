import { describe, expect, it } from 'vitest'
import { applyDiagnosis, buildDiagnosis, buildTrials, cstate, emptyState, planSession, record, tally, weakness, type SoundState } from './ladder'
import { CONTRASTS, CHUNKS, PATTERNS, VOICES, pairsOf, radioTarget } from './data'

const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

describe('귀 훈련 사다리', () => {
  it('최근 10번 중 9번 맞으면 한 단계 올라가고, 3단계에서 또 그러면 익힘', () => {
    let s: SoundState = emptyState()
    const changes: (string | null)[] = []
    for (let i = 0; i < 30; i++) {
      const r = record(s, 'rl', true, i)
      s = r.state
      changes.push(r.change)
    }
    expect(changes.filter((c) => c === 'up')).toHaveLength(2)
    expect(changes).toContain('mastered')
    expect(cstate(s, 'rl')).toMatchObject({ level: 3, mastered: true, n: 30, ok: 30 })
  })

  it('최근 8번 중 4번 미만이면 한 단계 내려가고, 1단계 밑으로는 안 내려간다', () => {
    let s: SoundState = { ...emptyState(), c: { rl: { level: 2, recent: [], n: 0, ok: 0, mastered: false, last: 0 } } }
    for (let i = 0; i < 8; i++) s = record(s, 'rl', i % 4 === 0, i).state
    expect(cstate(s, 'rl').level).toBe(1)
    for (let i = 0; i < 16; i++) s = record(s, 'rl', false, i).state
    expect(cstate(s, 'rl').level).toBe(1)
  })

  it('첫 진단: 다 맞은 짝은 2단계, 하나라도 틀리면 1단계', () => {
    const s = applyDiagnosis(emptyState(), { rl: { ok: 1, n: 3 }, fp: { ok: 3, n: 3 } }, 5)
    expect(cstate(s, 'rl')).toMatchObject({ level: 1, diag: 1 / 3 })
    expect(cstate(s, 'fp')).toMatchObject({ level: 2, diag: 1 })
    expect(s.diagAt).toBe(5)
    expect(weakness(cstate(s, 'rl'))).toBeGreaterThan(weakness(cstate(s, 'fp')))
  })

  it('다시 진단: 하나라도 틀린 짝은 익힘이 풀리고, 다 맞은 짝은 익힘 그대로', () => {
    const done = { level: 3 as const, recent: [1, 1], n: 30, ok: 30, mastered: true, last: 1 }
    const s = applyDiagnosis({ ...emptyState(), c: { rl: done, fp: done, vb: done } }, { rl: { ok: 2, n: 3 }, fp: { ok: 3, n: 3 } }, 5)
    expect(cstate(s, 'rl')).toMatchObject({ level: 1, mastered: false })
    expect(cstate(s, 'fp').mastered).toBe(true)
    // 진단에서 안 푼 짝은 그대로
    expect(cstate(s, 'vb')).toEqual(done)
    // 풀린 짝은 다시 약한 짝으로 나온다
    expect(planSession(s, ['rl', 'fp', 'vb'])[0]).toBe('rl')
  })

  it('오늘 연습: 약한 짝 둘 + 익힌 짝 하나 다시 보기', () => {
    let s = applyDiagnosis(emptyState(), { rl: { ok: 0, n: 3 }, fp: { ok: 3, n: 3 }, vb: { ok: 2, n: 3 }, ths: { ok: 3, n: 3 } }, 1)
    s = { ...s, c: { ...s.c, ths: { ...cstate(s, 'ths'), level: 3, mastered: true } } }
    expect(planSession(s, ['rl', 'fp', 'vb', 'ths'])).toEqual(['rl', 'vb', 'ths'])
  })

  it('문제 묶음: 짝마다 7문제, 1단계는 미국 목소리 둘만, 목소리가 연달아 같지 않다', () => {
    const s = applyDiagnosis(emptyState(), { rl: { ok: 0, n: 3 }, fp: { ok: 3, n: 3 } }, 1)
    const t = buildTrials(s, ['rl', 'fp'], CONTRASTS, VOICES, { rand: seeded(3) })
    expect(t).toHaveLength(14)
    const base = new Set(VOICES.filter((v) => v.base).map((v) => v.id))
    expect(t.filter((x) => x.contrast === 'rl').every((x) => base.has(x.voice))).toBe(true)
    for (let i = 1; i < t.length; i++) if (t[i].contrast === t[i - 1].contrast) expect(t[i].voice).not.toBe(t[i - 1].voice)
  })

  it('진단: 짝 14가지 × 3문제, 같은 짝이 바로 이어지지 않게, 집계', () => {
    const t = buildDiagnosis(CONTRASTS, VOICES, seeded(7))
    expect(t).toHaveLength(CONTRASTS.length * 3)
    const runs = t.filter((x, i) => i > 0 && x.contrast === t[i - 1].contrast).length
    expect(runs).toBeLessThanOrEqual(1)
    const r = tally(t, t.map((_, i) => i % 2 === 0))
    expect(Object.values(r).reduce((a, x) => a + x.n, 0)).toBe(t.length)
  })
})

describe('귀 훈련 자료', () => {
  it('짝은 두 단어가 다르고, 연음은 패턴이 있고 문장에 덩어리가 들어 있다', () => {
    for (const c of CONTRASTS) for (const [a, b] of c.pairs) expect(a).not.toBe(b)
    const pats = new Set(PATTERNS.map((p) => p.key))
    for (const c of CHUNKS) {
      expect(pats.has(c.p)).toBe(true)
      expect(c.sentence.toLowerCase()).toContain(c.chunk.toLowerCase())
      expect(c.decoys).toHaveLength(2)
    }
  })

  it('라디오: R/L 회차는 r/l 짝으로, 연음 회차는 연음으로', () => {
    expect(radioTarget({ id: 'ep003-ko', words: ['right', 'light'] })).toMatchObject({ kind: 'pairs', contrasts: ['rl'] })
    expect(radioTarget({ id: 'ep004-ko', words: [] })).toMatchObject({ kind: 'chunks' })
    expect(radioTarget({ id: 'ep999', words: [], plannedWords: ['fan', 'pan'] })).toMatchObject({ kind: 'pairs', contrasts: ['fp'] })
    expect(pairsOf('Light')[0].pair).toEqual(['right', 'light'])
  })
})
