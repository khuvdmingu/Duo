import { beforeEach, describe, expect, it } from 'vitest'
import { DRAFT_MAX_MS, RESUME_NOW_MS, draftState, findDraft, resumeDraft, resumed, stopResume } from './draft'

const box = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => box.get(k) ?? null,
    setItem: (k: string, v: string) => void box.set(k, v),
    removeItem: (k: string) => void box.delete(k),
  },
})
const put = (at: number) => box.set('duo-draft', JSON.stringify({ v: 1, at, screen: 'compose', data: { i: 3 } }))

beforeEach(() => {
  box.clear()
  stopResume()
})

describe('하던 연습 지키기', () => {
  it('방금 꺼졌으면 바로, 조금 지났으면 묻고, 오래됐으면 버린다', () => {
    expect(draftState(0, RESUME_NOW_MS)).toBe('now')
    expect(draftState(0, RESUME_NOW_MS + 1)).toBe('ask')
    expect(draftState(0, DRAFT_MAX_MS + 1)).toBe('old')
  })
  it('폰 시계가 뒤로 간 기록은 믿지 않는다', () => {
    expect(draftState(5000, 1000)).toBe('old')
  })
  it('오래된 것은 찾을 때 지운다', () => {
    put(0)
    expect(findDraft(DRAFT_MAX_MS + 1)).toBeNull()
    expect(box.size).toBe(0)
  })
  it('깨진 기록이 있어도 앱은 열린다', () => {
    box.set('duo-draft', '{깨짐')
    expect(findDraft(1)).toBeNull()
  })
  it('이어 하기로 연 화면만 꺼내 쓴다', () => {
    put(0)
    expect(resumed('compose')).toBeNull()
    resumeDraft('placement')
    expect(resumed('compose')).toBeNull()
    resumeDraft('compose')
    expect(resumed<{ i: number }>('compose')).toEqual({ i: 3 })
    expect(resumed('translate')).toBeNull()
  })
})
