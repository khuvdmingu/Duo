import { describe, expect, it } from 'vitest'
import type { Word } from '@/data/types'
import { markAnswer, tipsFor } from './tips'

const w = (p: Partial<Word>) => ({ id: `${p.lemma}#x`, pos: 'adj', ko: '뜻', examples: [], source: 'oxford', status: 'learning', priority: 0, addedAt: 0, ...p }) as Word

describe('오답노트 외우는 팁 (12/10)', () => {
  it('쉬운 단어(A1 · A2)와 수준 없는 단어는 팁 없음', () => {
    expect(tipsFor(w({ lemma: 'cat', level: 'A1', syn: ['kitty'] }), { skill: 'meaning' })).toEqual([])
    expect(tipsFor(w({ lemma: 'receive', level: 'A2' }), { skill: 'spelling', typed: ['recieve'] })).toEqual([])
    expect(tipsFor(w({ lemma: 'mine', level: null }), { skill: 'meaning' })).toEqual([])
  })

  it('철자 오답은 철자 팁부터 (겹글자는 겹치는 글자를 대문자로)', () => {
    const t = tipsFor(w({ lemma: 'committee', level: 'B2', ko: '위원회', syn: ['board'], synKo: ['이사회'] }), { skill: 'spelling', typed: ['comitee'] })
    expect(t[0]).toEqual({ kind: 'spell', text: '겹치는 글자 mm · tt · ee — coMMiTTEE' })
    expect(t.map((x) => x.kind)).toEqual(['spell', 'syn'])
  })

  it('뜻 오답은 헷갈린 뜻 · 어원 · 비슷한 말 순, 3개까지', () => {
    const word = w({
      lemma: 'adapt',
      level: 'B2',
      ko: '적응하다, 맞추다',
      etym: { type: 'morpheme', parts: [{ text: 'ad-', ko: '~에' }, { text: 'apt', ko: '맞는' }], ko: '~에 맞게 하다 → 적응하다' },
      family: ['apt', 'aptitude'],
      syn: ['adjust'],
      synKo: ['조정하다'],
    })
    const t = tipsFor(word, { skill: 'meaning', mixed: [{ ko: '입양하다', lemma: 'adopt' }] })
    expect(t.map((x) => x.text)).toEqual([
      '「적응하다」 = adapt · 내가 고른 「입양하다」 = adopt',
      'ad-(~에) + apt(맞는) → ~에 맞게 하다 → 적응하다',
      '비슷한 말 adjust(조정하다)',
    ])
  })

  it('외래어: 같은 뜻 / 다른 뜻을 구분, 헷갈리는 철자 짝은 두 뜻을 나란히', () => {
    const loanSame = tipsFor(w({ lemma: 'concept', level: 'B2', loan: { ko: '컨셉', same: true } }), { skill: 'meaning' })
    expect(loanSame[0].text).toBe('외래어 「컨셉」 — 뜻도 같아요')
    const pair = tipsFor(w({ lemma: 'adapt', level: 'B2', ko: '적응하다' }), { skill: 'spelling', confusedWith: ['adopt'], koOf: (l) => (l === 'adopt' ? '입양하다' : undefined) })
    expect(pair[0].text).toBe('adapt(적응하다) ↔ adopt(입양하다) — 철자가 가까운 짝이에요')
  })

  it('틀린 자리만 대문자', () => {
    expect(markAnswer('separate', 'seperate')).toBe('sepArate')
    expect(markAnswer('knee', 'nee')).toBe('Knee')
  })
})
