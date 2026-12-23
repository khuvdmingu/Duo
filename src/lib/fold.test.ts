import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { CardClock, SETTLE_MS, camOf, foldMoving, installFold, isTurn, isTwoPane, winOf } from './fold'

const none = { turn: false, away: false }

describe('접힘 알아채기', () => {
  it('Z 폴드8 을 펴고 접으면 알아챈다', () => {
    expect(isTurn(466, 972)).toBe(true)
    expect(isTurn(972, 466)).toBe(true)
  })
  it('자판은 높이만 바꾸니 걸리지 않고, 조금 바뀐 폭도 그냥 둔다', () => {
    expect(isTurn(466, 466)).toBe(false)
    expect(isTurn(972, 940)).toBe(false)
  })
  it('펼친 화면은 wide, 바깥 화면과 보통 폰은 narrow', () => {
    expect([382, 412, 466].map(winOf)).toEqual(['narrow', 'narrow', 'narrow'])
    expect([669, 734, 951, 972].map(winOf)).toEqual(['wide', 'wide', 'wide', 'wide'])
  })
  it('가로로 펼치면 두 칸, 세로로 펼치거나 화면을 반으로 나누면 한 칸', () => {
    expect(isTwoPane(972, 972, 734)).toBe(true)
    expect(isTwoPane(816, 816, 616)).toBe(true)
    expect(isTwoPane(734, 734, 972)).toBe(false)
    expect(isTwoPane(480, 972, 734)).toBe(false)
    expect(isTwoPane(466, 466, 737)).toBe(false)
  })
})

describe('접은 듀오의 카메라 자리', () => {
  const duo = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15'
  it('창이 카메라 밑까지 오면 비우고, 이미 빠져 있으면 두 번 비우지 않는다', () => {
    expect([466, 382, 594].map((w) => camOf(duo, w))).toEqual(['side', 'inside', 'inside'])
  })
  it('펼친 듀오, 다른 아이폰, 폴드8 은 건드리지 않는다', () => {
    expect([669, 951, 375, 390, 393, 402, 430, 440].map((w) => camOf(duo, w))).toEqual(Array(8).fill(null))
    expect(camOf('Mozilla/5.0 (Linux; Android 17; SM-F971N) Chrome/146', 466)).toBe(null)
  })
})

describe('접히는 순서', () => {
  const win = Object.assign(new EventTarget(), { innerWidth: 466, innerHeight: 737, scrollY: 0, screen: { width: 466, height: 737 }, scrollBy: () => {} })
  const dataset: Record<string, string> = {}
  const resize = (w: number) => {
    win.innerWidth = w
    win.dispatchEvent(new Event('resize'))
  }
  beforeAll(() => {
    vi.useFakeTimers()
    vi.stubGlobal('window', win)
    vi.stubGlobal('HTMLElement', class {})
    vi.stubGlobal('document', { documentElement: { dataset }, activeElement: null })
    installFold()
  })
  afterAll(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  it('펴면 움직이는 중이 되고, 자리 잡으면 끝난다', () => {
    resize(972)
    expect([foldMoving(), dataset.win]).toEqual([true, 'wide'])
    vi.advanceTimersByTime(SETTLE_MS)
    expect(foldMoving()).toBe(false)
  })
  it('폭이 먼저 바뀌고 알림이 늦게 와도 접힘을 놓치지 않는다', () => {
    resize(466)
    vi.advanceTimersByTime(SETTLE_MS - 100)
    win.innerWidth = 972 // 화면이 꺼진 사이: 폭만 바뀌고 resize 는 아직
    vi.advanceTimersByTime(100)
    expect(foldMoving()).toBe(false)
    resize(972)
    expect(foldMoving()).toBe(true)
    vi.advanceTimersByTime(SETTLE_MS)
  })
  it('자판이 올라와 높이만 바뀌면 움직이는 중이 아니다', () => {
    win.innerHeight = 420
    resize(972)
    expect(foldMoving()).toBe(false)
  })
})

describe('카드 시계', () => {
  it('펴는 동안은 재지 않고, 폈다는 표시가 남는다', () => {
    const c = new CardClock()
    c.reset(1000, none)
    c.set(3000, { turn: true, away: false })
    expect(c.elapsed(5000)).toBe(2000)
    c.set(6000, none)
    expect(c.elapsed(7000)).toBe(3000)
    expect([c.turned, c.away]).toEqual([true, false])
  })
  it('접으며 화면이 꺼졌다가 바깥 화면에서 켜져도 한 번만 뺀다', () => {
    const c = new CardClock()
    c.reset(0, none)
    c.set(1000, { turn: false, away: true })
    c.set(5000, { turn: true, away: true })
    c.set(6000, { turn: true, away: false })
    c.set(7000, none)
    expect(c.elapsed(8000)).toBe(2000)
    expect([c.turned, c.away]).toEqual([true, true])
  })
  it('다음 카드로 가면 표시와 시간이 지워진다', () => {
    const c = new CardClock()
    c.reset(0, none)
    c.set(100, { turn: true, away: false })
    c.set(200, none)
    c.reset(1000, none)
    expect(c.elapsed(1500)).toBe(500)
    expect(c.turned).toBe(false)
  })
  it('펴는 도중에 새 카드가 나오면 자리 잡은 뒤부터 잰다', () => {
    const c = new CardClock()
    c.reset(0, { turn: true, away: false })
    c.set(700, none)
    expect(c.elapsed(1700)).toBe(1000)
    expect(c.turned).toBe(true)
  })
})
