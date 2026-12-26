import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Episode } from './episodes'
import { searchEpisodes } from './search'

const eps = (JSON.parse(readFileSync('public/radio/episodes.json', 'utf8')) as { episodes: Episode[] }).episodes
const ids = (q: string, ko: Record<string, string> = {}) => searchEpisodes(eps, q, ko).map((h) => h.ep.id)

describe('라디오 회차 찾기', () => {
  it('단어를 넣으면 그 단어를 다루는 회차가 맨 위', () => {
    expect(ids('wealth')[0]).toBe('w012')
    expect(searchEpisodes(eps, ' Wealth ')[0].terms).toEqual([{ term: 'wealth' }])
    // 꼬리가 붙은 꼴로 넣어도
    expect(ids('wealthy')[0]).toBe('w012')
  })
  it('앱에 든 회차의 단어는 모두 그 회차가 나온다', () => {
    for (const e of eps) for (const w of e.words.filter((x) => /^[a-z]{2,}$/i.test(x))) expect(ids(w), `${w} ${e.id}`).toContain(e.id)
  })
  it('한글 뜻으로 찾고, 뜻이 똑같은 단어가 위로', () => {
    const ko = { wealth: '부, 재산', swear: '맹세하다, 욕하다', facility: '시설' }
    const hit = searchEpisodes(eps, '재산', ko)[0]
    expect([hit.ep.id, hit.terms]).toEqual(['w012', [{ term: 'wealth', ko: '부, 재산' }]])
    expect(ids('맹세', ko)[0]).toBe('w012')
  })
  it('접사는 줄표가 있어도 없어도, 줄표가 있으면 접사 회차만', () => {
    expect(ids('ment')[0]).toBe('a-ment')
    expect(ids('-ment')).toEqual(['a-ment'])
    expect(ids('re-')).toEqual(['a-re'])
  })
  it('줄표를 붙인 한 글자 접사도 찾는다 (ex- 회차의 e-)', () => {
    expect(ids('e-')).toEqual(['a-ex'])
    expect(ids('ec-')).toEqual(['a-ex'])
    // 없는 한 글자 접사는 그대로 아무것도 안 나온다
    expect(ids('z-')).toEqual([])
  })
  it('주제로도 찾는다', () => {
    expect(ids('억양')).toContain('p-intonation')
    expect(ids('사진').length).toBeGreaterThan(1)
  })
  it('영어 진행 회차는 같은 단어의 한국어 진행 뒤에', () => {
    const w = eps.find((e) => e.id === 'ep001-en')!.words[0]
    const got = ids(w)
    expect(got.indexOf('ep001-ko')).toBeLessThan(got.indexOf('ep001-en'))
  })
  it('인덱스에만 있는 구절도 찾는다', () => {
    const got = searchEpisodes(eps, 'pick it up', {}, { 'ep004-ko': [{ term: 'pick it up', times: [12] }] })
    expect(got[0]).toMatchObject({ ep: { id: 'ep004-ko' }, terms: [{ term: 'pick it up' }] })
  })
  it('빈칸, 영어 한 글자, 없는 말은 아무것도 안 나온다', () => {
    expect([ids(''), ids('  '), ids('a'), ids('-'), ids('zzzz')]).toEqual([[], [], [], [], []])
  })
})
