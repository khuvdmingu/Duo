import { describe, expect, it } from 'vitest'
import { commentOf, highlightsOf, type Played } from './finale'

const p = (id: string, ok: boolean, combo = 0, o: Partial<Played> = {}): Played => ({ id, lemma: id, ko: `${id} 뜻`, ok, combo, comeback: false, mem: null, ...o })
const mem = (misses: number, missDays = 1, lastWrong = true) => ({ misses, missDays, seenDays: 1, lastWrong })

describe('방송 마무리', () => {
  it('최고 연속은 세 번부터, 그때 단어와 함께', () => {
    expect(highlightsOf([p('a', true, 1), p('b', true, 2)]).combo).toBeNull()
    expect(highlightsOf([p('a', true, 1), p('b', true, 2), p('c', true, 3), p('d', false), p('e', true, 1)]).combo).toEqual({ n: 3, lemma: 'c' })
  })

  it('설욕: 가장 많이 틀렸던 단어, 까닭은 기록대로', () => {
    const h = highlightsOf([p('a', true, 1, { mem: mem(1, 2) }), p('b', true, 2, { mem: mem(4, 9, false) }), p('c', true, 3)])
    expect(h.revenge).toEqual({ lemma: 'b', why: '지금까지 4번 틀렸는데 오늘은 맞혔어요', more: 1 })
    expect(highlightsOf([p('a', true, 1, { mem: mem(1, 2) })]).revenge!.why).toBe('그저께 틀렸는데 오늘은 맞혔어요')
    expect(highlightsOf([p('a', false), p('a', true, 1, { comeback: true })]).revenge!.why).toBe('아까 틀렸다가 다시 맞혔어요')
    expect(highlightsOf([p('a', true, 1)]).revenge).toBeNull()
  })

  it('예고: 틀린 채로 끝난 단어만, 셋까지', () => {
    const h = highlightsOf([p('a', false), p('b', false), p('a', true, 1), p('c', false), p('d', false), p('e', false)])
    expect(h.next.map((x) => x.id)).toEqual(['c', 'd', 'e'])
  })

  it('베스트 댓글: 큰 순간의 읽을 만한 말만', () => {
    const line = (text: string, o = {}) => ({ nick: '새벽두시', text, ...o })
    expect(commentOf({ lines: [line('오늘 폼 미쳤다 진짜')], big: false })).toBeNull()
    expect(commentOf({ lines: [line('ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ', { wave: true }), line('오늘 폼 미쳤다 진짜'), line('오늘 폼 미쳤다 진짜 최고다', { reply: true })], big: true })).toEqual({ score: 1, nick: '새벽두시', text: '오늘 폼 미쳤다 진짜' })
  })
})
