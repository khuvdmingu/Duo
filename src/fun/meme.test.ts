import { describe, expect, it } from 'vitest'
import { DEFAULT_MEMES, momentOf, pickMeme, shouldShow, type MyMeme } from './meme'
import { SCENES, drawScene } from './memeScenes'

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

describe('기본 짤 장면 (12/22)', () => {
  /** 칸만 세는 가짜 붓 */
  const brush = () => {
    const c = { n: 0, bad: 0, fillStyle: '', globalAlpha: 1, fillRect(x: number, y: number, w: number, h: number) { this.n++; if (![x, y, w, h, this.globalAlpha].every(Number.isFinite) || w <= 0 || h <= 0) this.bad++ } }
    return c
  }
  it('짤마다 장면이 있고, 처음부터 끝까지 어느 때든 그려진다 (빈 화면·깨진 숫자 없음, 한 컷 1500칸 아래)', () => {
    expect(DEFAULT_MEMES.map((d) => d.id).sort()).toEqual(Object.keys(SCENES).sort())
    for (const { id } of DEFAULT_MEMES) {
      const { len, hit, still } = SCENES[id]
      expect(hit).toBeLessThan(len / 2)
      expect(still).toBeGreaterThan(hit)
      // 끝 0.1초는 다 흐려져 거의 안 그린다
      for (let t = 0; t < len - 0.1; t += 1 / 30) {
        const c = brush()
        drawScene(c as unknown as CanvasRenderingContext2D, id, t, 412, 915, 412 / 52, 530)
        expect(c.bad, `${id} ${t.toFixed(2)}초`).toBe(0)
        expect(c.n, `${id} ${t.toFixed(2)}초`).toBeGreaterThan(10)
        expect(c.n, `${id} ${t.toFixed(2)}초`).toBeLessThan(1500)
      }
    }
  })
})
