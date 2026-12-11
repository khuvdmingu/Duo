import { describe, expect, it } from 'vitest'
import { word } from '@/srs/testkit'
import type { CardRow } from '@/data/types'
import { appWordsForTest } from './testdata'
import { buildLexicon } from './tokens'
import {
  decayed, dueBoxes, errMean, finishRound, freshState, pushOutcome, roundMinutes, sampleNeed, updateBox, updateGp, type ComposeState,
} from './skill'
import { candidatesOf, canWrite, composeMinutes, isComposeWord, primaryGp, roundLv, selectRound, type SelectInput } from './round'
import { buildComposeQuestion } from '@/lib/askClaude'
import type { Lv } from './items'
import * as T from './tuning'

/*
 * 약점 모델과 고르기 (문서 13장 둘째 묶음). 순수 함수만 — DB 약속은 round.db.test.ts.
 */
const DAY = 86_400_000
const NOW = new Date('2026-12-11T09:00:00').getTime()

/** 고정 난수 (mulberry32) */
function rngOf(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const words = appWordsForTest()
const lex = buildLexicon(words)
/** 배운 단어로 칠 B1·B2 단어 300개 (예문 있는 것) */
const learned = words.filter((w) => (w.level === 'B1' || w.level === 'B2') && w.examples.some((e) => e.ko)).slice(0, 300)

const input = (p: Partial<SelectInput> & { state?: ComposeState } = {}): SelectInput => ({
  learned: learned.map((w) => ({ w, fit: 0.5 })),
  lex,
  know: () => 1,
  state: freshState(),
  need: {},
  lv: 2,
  translateRecent: new Set(),
  goalLevels: ['B2', 'C1'],
  today: '2026-12-11',
  rng: rngOf(7),
  ...p,
})

describe('지점별 틀린 비율 (6.1)', () => {
  it('30일 지난 기록은 절반으로 센다', () => {
    const d = decayed({ ok: 10, err: 4, soft: 2, at: NOW - 30 * DAY }, NOW)
    expect(d.ok).toBeCloseTo(5)
    expect(d.err).toBeCloseTo(2)
    expect(errMean(undefined, NOW)).toBeCloseTo(1 / 3)
  })

  it('stake 에 든 지점만, 굳은 차이 = err · 무른 차이 = ok + soft', () => {
    const gp = updateGp({}, ['art', 'order'], [{ gp: 'art', hard: false }, { gp: 'prep', hard: true }], NOW)
    expect(gp.art).toMatchObject({ ok: 1, err: 0, soft: 1 })
    expect(gp.order).toMatchObject({ ok: 1, err: 0 })
    expect(gp.prep).toBeUndefined()
    expect(updateGp({}, ['prep'], [{ gp: 'prep', hard: true }], NOW, 0.5).prep).toMatchObject({ err: 0.5 })
  })

  it('관사만 계속 틀린 기록 → 뽑은 need 가 관사에서 가장 높다 (200번 평균)', () => {
    const gp = { art: { ok: 0, err: 30, soft: 0, at: NOW }, prep: { ok: 30, err: 0, soft: 0, at: NOW }, num: { ok: 30, err: 0, soft: 0, at: NOW }, order: { ok: 30, err: 2, soft: 0, at: NOW } }
    const rng = rngOf(3)
    const sum: Record<string, number> = {}
    for (let i = 0; i < 200; i++) for (const [g, v] of Object.entries(sampleNeed(gp, NOW, rng))) sum[g] = (sum[g] ?? 0) + (v ?? 0)
    const top = Object.entries(sum).sort((a, b) => b[1] - a[1])[0][0]
    expect(top).toBe('art')
    expect(sum.art / 200).toBeGreaterThan(0.8)
  })
})

describe('단 오르내리기 (6.2)', () => {
  const fast = (lv: number, res: 'ok' | 'miss' | 'near' = 'ok') => ({ lv, res, ms: 3000, parts: 6 })

  it('12개 평균 0.85 이상 + 빠름 → 한 단 오르고 새 단 목록이 빈다', () => {
    let s = freshState()
    for (let i = 0; i < 11; i++) s = pushOutcome(s, fast(2))
    expect(s.lv).toBe(2)
    s = pushOutcome(s, fast(2))
    expect(s.lv).toBe(3)
    expect(s.recent[3]).toEqual([])
    expect(s.justUp).toBe(true)
  })

  it('느리면 안 오른다', () => {
    let s = freshState()
    for (let i = 0; i < 12; i++) s = pushOutcome(s, { lv: 2, res: 'ok', ms: 60_000, parts: 6 })
    expect(s.lv).toBe(2)
  })

  it('최근 8개 평균 0.55 밑 → 한 단 내린다', () => {
    let s = { ...freshState(), lv: 3 as Lv }
    for (let i = 0; i < 8; i++) s = pushOutcome(s, fast(3, i % 3 ? 'miss' : 'near'))
    expect(s.lv).toBe(2)
  })

  it('힌트 · self · 다시 내기는 결과 목록에 안 넣는다', () => {
    let s = freshState()
    s = pushOutcome(s, { ...fast(2), hint: true })
    s = pushOutcome(s, { ...fast(2), res: 'self' })
    s = pushOutcome(s, { ...fast(2), retry: true })
    expect(s.recent[2] ?? []).toEqual([])
  })

  it('L5 로는 저절로 안 간다: L4 에서 오를 조건이면 한 번 묻기', () => {
    let s = { ...freshState(), lv: 4 as Lv }
    for (let i = 0; i < 12; i++) s = pushOutcome(s, { lv: 4, res: 'ok', ms: 10_000, parts: 3 })
    expect(s.lv).toBe(4)
    expect(s.askL5).toBe('due')
  })

  it('단과 다른 문항(L0 덩어리)은 단을 움직이지 않는다', () => {
    let s = freshState()
    for (let i = 0; i < 12; i++) s = pushOutcome(s, fast(0))
    expect(s.lv).toBe(2)
  })

  it('첫 판 8개 중 7개 넘게 → 바로 L3, 둘째 판부터는 안 함', () => {
    const s1 = finishRound(freshState(), [1, 1, 1, 1, 1, 1, 1, 1], '2026-12-11', false)
    expect(s1.lv).toBe(3)
    expect(s1.day).toEqual({ d: '2026-12-11', n: 1 })
    const s2 = finishRound({ ...s1, lv: 2 }, [1, 1, 1, 1, 1, 1, 1, 1], '2026-12-11', false)
    expect(s2.lv).toBe(2)
    expect(s2.day).toEqual({ d: '2026-12-11', n: 2 })
    expect(finishRound(freshState(), [1, 1, 1, 1, 1, 1, 1, 0], '2026-12-11', false).lv).toBe(2)
  })
})

describe('틀린 문장 상자 (7.4)', () => {
  it('1 → 3 → 7 → 21일, 21일째도 맞히면 뺀다', () => {
    let box = updateBox({}, 'k', 'miss', 3, '2026-12-11', 'new')
    expect(box.k).toEqual({ b: 0, due: '2026-12-12', lv: 3 })
    box = updateBox(box, 'k', 'ok', 4, '2026-12-12', 'retry')
    expect(box.k).toEqual({ b: 1, due: '2026-12-15', lv: 3 })
    box = updateBox(box, 'k', 'soft', 4, '2026-12-15', 'retry')
    expect(box.k.due).toBe('2026-12-22')
    box = updateBox(box, 'k', 'ok', 4, '2026-12-22', 'retry')
    expect(box.k).toEqual({ b: 3, due: '2027-01-12', lv: 3 })
    expect(updateBox(box, 'k', 'ok', 4, '2027-01-12', 'retry').k).toBeUndefined()
  })

  it('틀리면 상자 0 · 판 끝의 한 번 더는 상자를 안 바꿈 · 맞힌 새 문장은 안 넣음', () => {
    const box = { k: { b: 2 as const, due: '2026-12-11', lv: 2 } }
    expect(updateBox(box, 'k', 'near', 3, '2026-12-11', 'retry').k).toEqual({ b: 0, due: '2026-12-12', lv: 2 })
    expect(updateBox(box, 'k', 'miss', 3, '2026-12-11', 'again')).toBe(box)
    expect(updateBox({}, 'x', 'ok', 3, '2026-12-11', 'new')).toEqual({})
  })

  it('한 판에 둘까지, 오래 밀린 것부터', () => {
    const box = { a: { b: 0 as const, due: '2026-12-10', lv: 2 }, b: { b: 0 as const, due: '2026-12-01', lv: 2 }, c: { b: 1 as const, due: '2026-12-05', lv: 2 }, d: { b: 0 as const, due: '2026-12-20', lv: 2 } }
    expect(dueBoxes(box, '2026-12-11').map(([k]) => k)).toEqual(['b', 'c'])
  })
})

describe('후보 단어 (7.1)', () => {
  const card = (stability: number, unlocked: 0 | 1 = 1) => ({ unlocked, fsrs: { stability } }) as unknown as CardRow
  it('뜻 카드 안정도 4일 밑 · 뺀 단어 · 미룬 단어 · 새 단어는 안 나온다', () => {
    expect(isComposeWord(word({ status: 'learning' }), card(5), NOW)).toBe(true)
    expect(isComposeWord(word({ status: 'learning' }), card(3.9), NOW)).toBe(false)
    expect(isComposeWord(word({ status: 'learning' }), card(9, 0), NOW)).toBe(false)
    expect(isComposeWord(word({ status: 'suspended' }), card(9), NOW)).toBe(false)
    expect(isComposeWord(word({ status: 'learning', snoozeUntil: NOW + DAY }), card(9), NOW)).toBe(false)
    expect(isComposeWord(word({ status: 'new' }), card(9), NOW)).toBe(false)
  })
  it('「알아요」로 뺀 단어는 확인을 통과했으면 넣는다', () => {
    expect(isComposeWord(word({ status: 'known', decision: { kind: 'known', at: 0, via: 'check', check: { at: 1, ok: true } } }), undefined, NOW)).toBe(true)
    expect(isComposeWord(word({ status: 'known', decision: { kind: 'known', at: 0, via: 'check' } }), undefined, NOW)).toBe(false)
  })
  it('Word.quiz 문장은 후보가 아니다', () => {
    const w = word({ lemma: 'quizonly', examples: [], quiz: [{ en: 'A [quizonly] line here now.', ko: '뜻' }] })
    expect(candidatesOf(w, lex, new Set([w.id]), () => 1, false)).toEqual([])
  })
})

describe('한 판 고르기 (7.3 · 7.5)', () => {
  it('8문항: L0 덩어리 2개 → 지금 단 6개, 같은 단어는 한 번, 같은 의미 묶음은 둘까지', () => {
    const r = selectRound(input())
    expect(r.items).toHaveLength(T.ROUND_SIZE)
    expect(r.items.slice(0, 2).every((x) => x.lv === 0 && x.colloc)).toBe(true)
    expect(r.items.slice(2).every((x) => x.lv === 2)).toBe(true)
    const ids = r.items.map((x) => x.wordId)
    expect(new Set(ids).size).toBe(ids.length)
    const sem = new Map<number, number>()
    for (const id of ids) {
      const s = words.find((w) => w.id === id)!.sem
      if (s !== undefined) sem.set(s, (sem.get(s) ?? 0) + 1)
    }
    expect(Math.max(0, ...sem.values())).toBeLessThanOrEqual(T.SAME_SEM_MAX)
  })

  it('관사만 틀린 기록 → L3 판 문항의 절반 넘게가 관사를 묻는다', () => {
    const state: ComposeState = { ...freshState(), lv: 3, gp: { art: { ok: 0, err: 30, soft: 0, at: NOW } } }
    for (const g of ['prep', 'num', 'tense', 'agr', 'order', 'form', 'verb', 'subj'] as const) state.gp[g] = { ok: 30, err: 0, soft: 0, at: NOW }
    const need = sampleNeed(state.gp, NOW, rngOf(11))
    const r = selectRound(input({ state, need, lv: 3 }))
    const main = r.items.filter((x) => x.lv === 3)
    expect(main.filter((x) => x.stake.includes('art')).length).toBeGreaterThan(main.length / 2)
    expect(r.focus).toBe('art')
    // 섞어서 낸다: 관사가 아닌 문항이 있으면 같은 지점이 내리 붙지 않는 쪽으로
    expect(main.map((x) => primaryGp(x, need))).toContain('art')
  })

  it('모르는 말 문턱: 배운 단어 말고는 모두 모른다고 하면 모르는 말 1개까지만', () => {
    const ids = new Set(learned.map((w) => w.id))
    const know = (id: string) => (ids.has(id) ? 1 : 0)
    const r = selectRound(input({ know, lv: 3, need: { art: 0.5 } }))
    for (const it of r.items.filter((x) => !x.colloc)) {
      const w = learned.find((x) => x.id === it.wordId)!
      const c = candidatesOf(w, lex, ids, know, false).find((x) => x.src.key === it.key)!
      expect(c.unknown).toBeLessThanOrEqual(T.UNKNOWN_MAX[3])
    }
  })

  it('최근에 낸 문장은 다시 안 나오고, L4 는 해석 연습 최근 문장도 뺀다', () => {
    const first = selectRound(input({ lv: 4 }))
    const keys = first.items.map((x) => x.key)
    const again = selectRound(input({ lv: 4, state: { ...freshState(), seen: keys } }))
    expect(again.items.some((x) => keys.includes(x.key))).toBe(false)
    const tr = selectRound(input({ lv: 4, translateRecent: new Set(keys) }))
    expect(tr.items.filter((x) => !x.colloc).some((x) => keys.includes(x.key))).toBe(false)
  })

  it('상자에서 오늘 낼 문장이 같은 단으로 다시 나온다 (둘까지)', () => {
    const r0 = selectRound(input())
    const ks = r0.items.filter((x) => !x.colloc).slice(0, 3).map((x) => x.key)
    const box = Object.fromEntries(ks.map((k, i) => [k, { b: 0 as const, due: `2026-12-0${i + 1}`, lv: 1 }]))
    const r = selectRound(input({ state: { ...freshState(), box, seen: ks } }))
    const retry = r.items.filter((x) => x.kind === 'retry')
    expect(retry.map((x) => x.key).sort()).toEqual(ks.slice(0, 2).sort())
    expect(retry.every((x) => x.lv === 1)).toBe(true)
  })

  it('단이 막 올랐으면 6개 중 2개는 한 단 아래로', () => {
    const r = selectRound(input({ lv: 3, state: { ...freshState(), lv: 3, justUp: true } }))
    expect(r.items.filter((x) => !x.colloc && x.lv === 2)).toHaveLength(2)
  })

  it('배운 단어가 30개 밑이면 판을 만들지 않는다', () => {
    expect(selectRound({ ...input(), learned: learned.slice(0, 29).map((w) => ({ w, fit: 0.5 })) }).items).toEqual([])
  })
})

describe('직접 쓰기(L5) 입구 · Claude 에게 묻기 (5단계)', () => {
  it('L5 는 켰을 때만: 켜면 L5, 「한 단 쉽게」는 L4. 끄면 L0~L4 안에서', () => {
    expect(roundLv({ lv: 4, l5: false }, 1)).toBe(4)
    expect(roundLv({ lv: 2, l5: false }, 1)).toBe(3)
    expect(roundLv({ lv: 0, l5: false }, -1)).toBe(0)
    expect(roundLv({ lv: 2, l5: true }, 0)).toBe(5)
    expect(roundLv({ lv: 4, l5: true }, 1)).toBe(5)
    expect(roundLv({ lv: 4, l5: true }, -1)).toBe(4)
  })

  it('홈과 시작 창의 시간 어림: 직접 쓰기를 켜면 L5 기준 (12/11 통합에서 돌아옴)', () => {
    const s: ComposeState = { ...freshState(), lv: 4, pace: { 4: [20_000], 5: [60_000] } }
    expect(composeMinutes({ ...s, l5: false })).toBe(roundMinutes(s, 4))
    expect(composeMinutes({ ...s, l5: true })).toBe(roundMinutes(s, 5))
    expect(composeMinutes({ ...s, l5: true })).toBeGreaterThan(composeMinutes({ ...s, l5: false }))
    expect(composeMinutes({ ...s, l5: true }, -1)).toBe(roundMinutes(s, 4))
  })

  it('켜는 단추는 L4 에 닿았거나 한 번 물었거나 이미 켰을 때', () => {
    expect(canWrite({ lv: 3, l5: false })).toBe(false)
    expect(canWrite({ lv: 4, l5: false })).toBe(true)
    expect(canWrite({ lv: 3, l5: false, askL5: 'asked' })).toBe(true)
    expect(canWrite({ lv: 2, l5: true })).toBe(true)
  })

  it('L5 결과도 L4 단을 올리지 않는다 (L5 는 저절로 안 간다)', () => {
    let s: ComposeState = { ...freshState(), lv: 4, l5: true }
    for (let k = 0; k < 15; k++) s = pushOutcome(s, { lv: 5, res: 'ok', ms: 20_000, parts: 8 })
    expect(s.lv).toBe(4)
    expect(s.recent[5]).toHaveLength(12)
  })

  it('질문: 한글 뜻 · 정답 · 내 문장 · 앱이 본 차이 + 물을 것 셋', () => {
    const q = buildComposeQuestion({ ko: '그는 어제 결정을 내렸다.', answer: 'He made a decision yesterday.', mine: 'He did a decision yesterday', diffs: ['동사 고르기'] })
    expect(q).toContain('- 한글 뜻: 그는 어제 결정을 내렸다.')
    expect(q).toContain('- 앱의 정답: He made a decision yesterday.')
    expect(q).toContain('- 내가 쓴 문장: He did a decision yesterday')
    expect(q).toContain('- 앱이 본 차이: 동사 고르기')
    expect(q).toMatch(/1\. .*문법/)
    expect(q).toMatch(/2\. .*정답과/)
    expect(q).toMatch(/3\. .*규칙/)
    expect(buildComposeQuestion({ ko: 'a', answer: 'b', mine: 'c' })).not.toContain('앱이 본 차이')
  })
})
