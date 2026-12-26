import { describe, expect, it } from 'vitest'
import { prefixLen } from '@/data/sameMeaning'
import { answerText, pickDistractors } from './MeaningCheck'
import { word } from '@/srs/testkit'

/* C4-1 (12/9): 뜻 확인 4지선다 오답 — 뜻이 가까운 단어 1~2개 + 같은 품사·수준, 유의어는 빼기 */
const target = word({ id: 'abandon#v', lemma: 'abandon', pos: 'v', level: 'B2', ko: '버리다, 떠나다', sem: 3, nn: ['desert#v', 'quit#v', 'discard#v'], syn: ['leave', 'desert'] })
const pool = [
  target,
  word({ id: 'desert#v', lemma: 'desert', pos: 'v', level: 'B2', ko: '저버리다' }), // 유의어 → 빼기
  word({ id: 'quit#v', lemma: 'quit', pos: 'v', level: 'B2', ko: '그만두다' }), // 가까운 단어
  word({ id: 'discard#v', lemma: 'discard', pos: 'v', level: 'B2', ko: '버리다' }), // 뜻 토막 겹침 → 빼기
  word({ id: 'resign#v', lemma: 'resign', pos: 'v', level: 'B2', ko: '사임하다', sem: 3 }), // 같은 의미 묶음
  word({ id: 'abandon#n', lemma: 'abandon', pos: 'n', level: 'C1', ko: '방종' }), // 같은 표제어 → 빼기
  ...['기르다', '세우다', '빌리다', '고치다', '나르다'].map((ko, i) => word({ id: `far${i}#v`, lemma: `far${i}`, pos: 'v', level: 'B2', ko })),
]

describe('pickDistractors — 외래어 (12/9)', () => {
  const others = ['기르다', '세우다', '빌리다', '고치다', '나르다'].map((ko, i) => word({ id: `x${i}#n`, lemma: `xword${i}`, pos: 'n', level: 'B2', ko }))
  it('콩글리시(ff)는 한국에서 쓰는 뜻을 틀린 보기로 꼭 넣는다', () => {
    const loyalty = word({ id: 'loyalty#n', lemma: 'loyalty', pos: 'n', level: 'B2', ko: '충성, 충실', loan: { ko: '로열티', same: false, ff: true, note: '저작권 사용료' } })
    for (let s = 0; s < 10; s++) expect(pickDistractors(loyalty, [loyalty, ...others])).toContain('저작권 사용료')
  })
  it('영어에도 있는 다른 뜻(diff)은 틀린 보기로 안 쓴다', () => {
    const bug = word({ id: 'bug#n', lemma: 'bug', pos: 'n', level: 'B2', ko: '벌레', moreSenses: [{ ko: '오류, 버그' }], loan: { ko: '버그', same: false, note: '프로그램 오류' } })
    for (let s = 0; s < 10; s++) expect(pickDistractors(bug, [bug, ...others])).not.toContain('프로그램 오류')
  })
})

describe('pickDistractors', () => {
  it('오답은 3개, 서로 다르고 정답이 아니다', () => {
    for (let s = 0; s < 20; s++) {
      const out = pickDistractors(target, pool)
      expect(out).toHaveLength(3)
      expect(new Set(out).size).toBe(3)
      expect(out).not.toContain(target.ko)
    }
  })
  it('유의어·뜻 토막이 겹치는 말·같은 표제어는 안 쓴다', () => {
    for (let s = 0; s < 30; s++) {
      const out = pickDistractors(target, pool)
      expect(out).not.toContain('저버리다')
      expect(out).not.toContain('버리다')
      expect(out).not.toContain('방종')
    }
  })
  it('뜻이 가까운 단어가 1~2개 들어간다', () => {
    const close = new Set(['그만두다', '사임하다'])
    for (const r of [0.1, 0.9]) {
      let k = 0
      const rand = () => ((k = (k * 9301 + 49297) % 233280), k / 233280) * 0 + r
      const n = pickDistractors(target, pool, rand).filter((x) => close.has(x)).length
      expect(n).toBeGreaterThanOrEqual(1)
      expect(n).toBeLessThanOrEqual(2)
    }
  })
})

describe('pickDistractors — 12/10 F5', () => {
  const others = ['기르다', '세우다', '빌리다', '고치다', '나르다'].map((ko, i) => word({ id: `y${i}#a`, lemma: `yword${i}`, pos: 'a', level: 'A2', ko }))
  it('다른 뜻과 겹치는 말도 틀린 보기로 안 쓴다 (busy[바쁜 / 붐비는] 에 「붐비는」)', () => {
    const busy = word({ id: 'busy#a', lemma: 'busy', pos: 'a', level: 'A2', ko: '바쁜', moreSenses: [{ ko: '붐비는, 번화한' }], nn: ['crowded#a'] })
    const crowded = word({ id: 'crowded#a', lemma: 'crowded', pos: 'a', level: 'A2', ko: '붐비는' })
    for (let s = 0; s < 20; s++) expect(pickDistractors(busy, [busy, crowded, ...others])).not.toContain('붐비는')
  })
  it('콩글리시 보기가 있어도 뜻이 가까운 보기를 1개 넘게 넣는다', () => {
    const loyalty = word({ id: 'loyalty#n', lemma: 'loyalty', pos: 'n', level: 'B2', ko: '충성, 충실', nn: ['devotion#n'], loan: { ko: '로열티', same: false, ff: true, note: '저작권 사용료' } })
    const devotion = word({ id: 'devotion#n', lemma: 'devotion', pos: 'n', level: 'B2', ko: '헌신' })
    const fill = ['기르기', '세우기', '빌리기', '고치기'].map((ko, i) => word({ id: `z${i}#n`, lemma: `zword${i}`, pos: 'n', level: 'B2', ko }))
    for (const r of [0.1, 0.9]) {
      const out = pickDistractors(loyalty, [loyalty, devotion, ...fill], () => r)
      expect(out).toContain('저작권 사용료')
      expect(out).toContain('헌신')
    }
  })
})

describe('뜻 확인 보기 — 12/10 V2·⑪', () => {
  const fill = ['기르다', '세우다', '빌리다', '고치다', '나르다'].map((ko, i) => word({ id: `q${i}#v`, lemma: `qword${i}`, pos: 'v', level: 'A2', ko }))
  it('같은 어근 다른 품사(begin 에 beginning 「시작」)는 보기로 안 쓰고, 다른 품사 가까운 단어도 안 쓴다', () => {
    const begin = word({ id: 'begin#v', lemma: 'begin', pos: 'v', level: 'A1', ko: '시작하다', nn: ['beginning#n', 'start#n'] })
    const beginning = word({ id: 'beginning#n', lemma: 'beginning', pos: 'n', level: 'A2', ko: '시작, 처음' })
    const start = word({ id: 'start#n', lemma: 'start', pos: 'n', level: 'A1', ko: '출발' })
    for (let i = 0; i < 20; i++) {
      const out = pickDistractors(begin, [begin, beginning, start, ...fill])
      expect(out).not.toContain('시작, 처음')
      expect(out).not.toContain('출발')
    }
  })
  it('정답 보기에서 외래어 표기 뜻 토막은 뺀다 (feedback 「피드백, 의견」 → 「의견」)', () => {
    expect(answerText({ ko: '피드백, 의견', loan: { ko: '피드백', same: true } })).toBe('의견')
    expect(answerText({ ko: '피드백', loan: { ko: '피드백', same: true } })).toBe('피드백') // 토막 하나면 그대로
    expect(answerText({ ko: '충성, 충실', loan: { ko: '로열티', same: false } })).toBe('충성, 충실')
    expect(prefixLen('begin', 'beginning')).toBe(5)
  })
})
