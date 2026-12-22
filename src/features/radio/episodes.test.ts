import { describe, expect, it } from 'vitest'
import { listTitle } from './episodes'

const t = (title: string) => listTitle({ title, summary: '요약이에요.' })

describe('라디오 목록 짧은 제목', () => {
  it('앞뒤로 나뉜 제목은 뒤를 아랫줄로', () => {
    expect(t('f, v와 p, b 구별 - 바람과 입술')).toEqual({ head: 'f, v와 p, b 구별', sub: '바람과 입술' })
    expect(t('접두사 ex-, e-, ec- — 밖으로, 끝까지')).toEqual({ head: '접두사 ex-, e-, ec-', sub: '밖으로, 끝까지' })
  })
  it('어근 뒤 붙임표에서는 안 나눈다', () => {
    expect(t('접두사 re- - 다시, 뒤로, 그 너머')).toEqual({ head: '접두사 re-', sub: '다시, 뒤로, 그 너머' })
    expect(t('접미사 -tion - 동작을 이름으로')).toEqual({ head: '접미사 -tion', sub: '동작을 이름으로' })
  })
  it('단어 회차는 단어를 앞세운다', () => {
    expect(t('B2 단어 10개 - corporation, gender, rural')).toEqual({ head: 'corporation, gender, rural', sub: 'B2 단어 10개' })
  })
  it('나뉘지 않는 제목은 요약 그대로', () => {
    expect(t('C1 단어 어원 연상법')).toEqual({ head: 'C1 단어 어원 연상법', sub: '요약이에요.' })
  })
})
