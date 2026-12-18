import { describe, expect, it } from 'vitest'
import { DEFAULT_MEMES, momentOf, pickMeme, shouldShow, type MyMeme } from './meme'

/* 밈 짤 고르기 규칙 (12/13) */
const mine = (id: string, tags: MyMeme['tags']): MyMeme => ({ id, name: id, kind: 'image', ext: 'png', mime: 'image/png', size: 1, tags, at: 0 })

describe('밈 짤', () => {
  it('순간 나누기: 마디·확신·복수·황금은 큰 순간, 한 판 끝, 뒤집기·새 단어는 반응 없음', () => {
    expect(momentOf({ t: 'correct', w: 'a', combo: 10 })).toBe('big')
    expect(momentOf({ t: 'correct', w: 'a', combo: 2, bet: true })).toBe('big')
    expect(momentOf({ t: 'correct', w: 'a', combo: 2, comeback: true })).toBe('big')
    expect(momentOf({ t: 'correct', w: 'a', combo: 2 })).toBe('good')
    expect(momentOf({ t: 'wrong', w: 'a', run: 0 })).toBe('bad')
    expect(momentOf({ t: 'rare', rarity: 'gold' })).toBe('big')
    expect(momentOf({ t: 'rare', rarity: 'shine' })).toBeNull()
    expect(momentOf({ t: 'done' })).toBe('end')
    expect(momentOf({ t: 'reveal', w: 'a' })).toBeNull()
    expect(momentOf({ t: 'learn', w: 'a' })).toBeNull()
  })

  it('얼마나 자주: 맞힘은 가끔, 한 판 끝은 늘', () => {
    expect(shouldShow('good', 0.2)).toBe(false)
    expect(shouldShow('good', 0.1)).toBe(true)
    expect(shouldShow('end', 0.99)).toBe(true)
    expect(shouldShow('big', 0.7)).toBe(true)
  })

  it('같은 짤이 잇달아 안 나오고, 순간에 맞는 짤만', () => {
    let prev = ''
    for (let i = 0; i < 200; i++) {
      const p = pickMeme('good', { t: 'correct', w: 'a', combo: 1 }, [])
      expect(p.kind).toBe('default')
      expect(p.meme.id).not.toBe(prev)
      if (p.kind === 'default') expect(p.meme.tags).toContain('good')
      prev = p.meme.id
    }
  })

  it('잇달아 3번 넘게 틀리면 위로 짤(슬픈 트롬본)만', () => {
    for (let i = 0; i < 50; i++) {
      const p = pickMeme('bad', { t: 'wrong', w: 'a', run: 3 }, [])
      expect(p.meme.id).toBe('sad')
    }
  })

  it('그 순간에 맞는 내 짤이 있으면 내 짤이 자주, 태그가 안 맞으면 안 나옴', () => {
    const mems = [mine('x', ['good']), mine('y', ['good']), mine('z', ['bad'])]
    let n = 0
    for (let i = 0; i < 300; i++) {
      const p = pickMeme('good', { t: 'correct', w: 'a', combo: 1 }, mems)
      if (p.kind === 'mine') {
        n++
        expect(p.meme.tags).toContain('good')
      }
    }
    expect(n).toBeGreaterThan(150)
  })

  it('기본 짤 자막은 제목용 글꼴(네모반듯체)에 있는 글자만: 한글·숫자·공백·!?…', () => {
    for (const d of DEFAULT_MEMES) for (const c of Object.values(d.captions).flat()) expect(c).toMatch(/^[가-힣0-9 !?…]+$/)
  })
})
