import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { pickDistractors } from '@/features/check/MeaningCheck'
import { word } from '@/srs/testkit'
import { EITHER_FITS, SAME_MEANING, sameMeaning } from './sameMeaning'

const root = path.resolve(__dirname, '../..')
const w = (lemma: string, pos: string, ko: string) => ({ lemma, pos, ko }) as Parameters<typeof sameMeaning>[0]

describe('뜻 고르기: 서로의 틀린 보기로 쓰지 않는 짝', () => {
  it('목록의 두 단어가 모두 앱 단어 자료에 같은 품사로 있다 (오타와 사라진 단어 찾기)', () => {
    // 앱 단어 파일(src/data/oxford.generated.json)은 빌드가 만든다: pnpm test 가 먼저 만든다 (pairArt.test.ts 와 같다)
    const { words } = JSON.parse(readFileSync(path.join(root, 'src/data/oxford.generated.json'), 'utf8')) as { words: { lemma: string; pos: string[] }[] }
    const pos = new Map<string, Set<string>>()
    for (const x of words) pos.set(x.lemma, (pos.get(x.lemma) ?? new Set()).add(x.pos[0]))
    const bad = [...SAME_MEANING, ...EITHER_FITS].filter((k) => {
      const [a, b] = k.split(' ')
      return !pos.has(a) || !pos.has(b) || ![...pos.get(a)!].some((p) => pos.get(b)!.has(p))
    })
    expect(bad).toEqual([])
  })

  it('목록에 있는 짝은 순서와 상관없이 같은 뜻으로 본다', () => {
    expect(sameMeaning(w('equal', 'adj', '같은, 동등한'), w('identical', 'adj', '똑같은, 동일한'))).toBe(true)
    expect(sameMeaning(w('identical', 'adj', '똑같은, 동일한'), w('equal', 'adj', '같은, 동등한'))).toBe(true)
  })

  it('명사가 아니면 같은 말의 활용도 같은 뜻으로 본다', () => {
    expect(sameMeaning(w('associated', 'adj', '관련된, 연관된'), w('relevant', 'adj', '관련 있는, 적절한'))).toBe(true)
    expect(sameMeaning(w('nobody', 'pron', '아무도 ~않다'), w('anyone', 'pron', '누구든지, 아무도'))).toBe(true)
  })

  it('반대말과, 앞 글자만 같은 명사는 틀린 보기로 그대로 쓴다', () => {
    expect(sameMeaning(w('agree', 'v', '동의하다'), w('disagree', 'v', '동의하지 않다'))).toBe(false)
    expect(sameMeaning(w('patient', 'adj', '참을성 있는'), w('impatient', 'adj', '참을성 없는'))).toBe(false)
    expect(sameMeaning(w('crime', 'n', '범죄'), w('criminal', 'n', '범죄자'))).toBe(false)
    // 앞의 정도 부사나 목적어가 같을 뿐인 반대말
    expect(sameMeaning(w('better', 'adj', '더 좋은, 더 나은'), w('worse', 'adj', '더 나쁜'))).toBe(false)
    expect(sameMeaning(w('best', 'adj', '가장 좋은'), w('worst', 'adj', '가장 나쁜'))).toBe(false)
    expect(sameMeaning(w('slow', 'v', '속도를 늦추다'), w('speed', 'v', '속도를 내다'))).toBe(false)
  })

  it('보기를 만들 때 실제로 빠진다', () => {
    const quit = word({ id: 'quit#v', lemma: 'quit', pos: 'v', ko: '그만두다, 끊다', nn: ['cease#v'] })
    const pool = [quit, word({ id: 'cease#v', lemma: 'cease', pos: 'v', ko: '멈추다, 중단하다' }), ...['걷다', '먹다', '자다', '보다'].map((ko, i) => word({ id: `x${i}#v`, lemma: `x${i}`, pos: 'v', ko }))]
    for (let n = 0; n < 20; n++) expect(pickDistractors(quit, pool)).not.toContain('멈추다, 중단하다')
  })
})
