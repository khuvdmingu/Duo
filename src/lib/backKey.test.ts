import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.1 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 17; SM-F971N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Mobile Safari/537.36'

/**
 * WebKit 의 밀어서 뒤로 가기를 흉내 낸 창 (WebBackForwardList.cpp goBackItemSkippingItemsWithoutUserGesture):
 * 맨 위 칸이 손가락 동작으로 쌓은 것이면 한 칸 뒤로. 아니면 그런 칸을 모두 건너뛰고 한 칸 더. 갈 곳이 없으면 아무 일도 없다
 */
function fakeWindow(skips: boolean) {
  const items: { state: unknown; js: boolean }[] = [{ state: null, js: false }]
  let i = 0
  let gesture = false
  const win = Object.assign(new EventTarget(), {
    history: {
      scrollRestoration: 'auto',
      get state() {
        return items[i].state
      },
      pushState(state: unknown) {
        items.splice(i + 1)
        items.push({ state, js: !gesture })
        i++
      },
    },
  })
  const go = (to: number) => {
    i = to
    win.dispatchEvent(Object.assign(new Event('popstate'), { state: items[i].state }))
  }
  return {
    win,
    tap() {
      gesture = true
      win.dispatchEvent(new Event('click'))
      gesture = false
    },
    /** 뒤로 갔으면 true, 제스처가 죽었으면 false */
    swipe() {
      let to = i - 1
      if (skips && items[i].js) {
        while (to >= 0 && items[to].js) to--
        to--
      }
      if (to < 0) return false
      go(to)
      return true
    },
    forward: () => go(i + 1),
    /** 사파리가 받지 않은 손가락 */
    drag(x0: number, x1: number, dy = 0, target: unknown = null) {
      const ev = (type: string, x: number, y: number) => {
        const t = [{ clientX: x, clientY: y }]
        const e = Object.assign(new Event(type), { touches: t, changedTouches: t })
        Object.defineProperty(e, 'target', { value: target })
        win.dispatchEvent(e)
      }
      ev('touchstart', x0, 300)
      ev('touchend', x1, 300 + dy)
      vi.advanceTimersByTime(100)
    },
  }
}

async function load(ua: string) {
  const f = fakeWindow(ua === IPHONE)
  vi.stubGlobal('window', f.win)
  vi.stubGlobal('navigator', { userAgent: ua })
  const m = await import('./backKey')
  /** 화면 여러 겹. 뒤로 가면 맨 위 것이 닫힌다 */
  const open: string[] = []
  const show = (name: string) => {
    open.push(name)
    const off = m.addBack({
      current: () => {
        open.splice(open.indexOf(name), 1)
        off()
      },
    })
  }
  return { ...f, open, show }
}

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('아이폰: 밀어서 뒤로', () => {
  it('화면을 열고 닫기를 되풀이해도 매번 먹는다', async () => {
    const a = await load(IPHONE)
    for (let k = 0; k < 5; k++) {
      a.tap()
      a.show('설정')
      expect(a.swipe()).toBe(true)
      expect(a.open).toEqual([])
    }
  })
  it('누르지 않고 잇달아 밀어도 한 겹씩 닫힌다', async () => {
    const a = await load(IPHONE)
    a.tap()
    a.show('설정')
    a.tap()
    a.show('글꼴')
    expect([a.swipe(), [...a.open]]).toEqual([true, ['설정']])
    expect([a.swipe(), [...a.open]]).toEqual([true, []])
  })
  it('앞으로 민 것은 뒤로 가기로 보지 않는다', async () => {
    const a = await load(IPHONE)
    a.tap()
    a.show('설정')
    a.swipe()
    a.show('이어서 하기') // 누르지 않고 저절로 뜬 화면
    a.forward()
    expect(a.open).toEqual(['이어서 하기'])
  })
  it('누르기 전에 저절로 뜬 화면은 왼쪽 끝에서 민 손가락으로 닫는다', async () => {
    const a = await load(IPHONE)
    a.show('어휘량 재기')
    expect(a.swipe()).toBe(false)
    a.drag(200, 330)
    a.drag(8, 40)
    a.drag(8, 120, 200)
    a.drag(8, 160, 0, { closest: () => ({}) }) // 밀어서 답하는 카드 위
    expect(a.open).toEqual(['어휘량 재기'])
    a.drag(8, 160)
    expect(a.open).toEqual([])
  })
})

describe('안드로이드: 뒤로 키', () => {
  it('화면마다 한 번에 닫히고, 홈에서는 헛돌지 않는다', async () => {
    const a = await load(ANDROID)
    for (let k = 0; k < 3; k++) {
      a.tap()
      a.show('설정')
      expect(a.swipe()).toBe(true)
      expect(a.open).toEqual([])
    }
    expect(a.swipe()).toBe(true) // 남은 표식 한 칸
    expect(a.swipe()).toBe(false) // 앱이 닫힌다
  })
})
