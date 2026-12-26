import { describe, expect, it } from 'vitest'
import type { Word } from '@/data/types'
import { wrongKind } from './wrongNote'

const w = (lemma: string, pos: string, extra: object = {}) => ({ id: `${lemma}#${pos}`, lemma, pos, posList: [pos], ko: '-', examples: [], ...extra }) as unknown as Word

describe('틀린 답이 어떤 말인지', () => {
  const begin = w('begin', 'v', { syn: ['start', 'commence'], irr: { kind: 'verb', forms: ['began', 'begun'] } })
  it('같은 단어의 다른 꼴', () => {
    expect(wrongKind(begin, 'begin', 'began')).toBe('form')
    expect(wrongKind(begin, 'Begun.', 'began')).toBe('form')
  })
  it('틀린 모양(goed, stoped)은 다른 꼴이 아니라 철자 실수다', () => {
    expect(wrongKind(begin, 'beginned', 'began')).toBeNull()
    expect(wrongKind(w('stop', 'v'), 'stoped', 'stopped')).toBeNull()
  })
  it('비슷한 말', () => expect(wrongKind(begin, 'start', 'begin')).toBe('syn'))
  it('소리가 같은 단어', () => expect(wrongKind(w('wait', 'v'), 'weight', 'wait')).toBe('sound'))
  it('철자 실수, 맞은 답, 빈 답은 null', () => {
    expect(wrongKind(begin, 'begn', 'begin')).toBeNull()
    expect(wrongKind(begin, 'begin', 'begin')).toBeNull()
    expect(wrongKind(begin, ' ', 'begin')).toBeNull()
  })
})
