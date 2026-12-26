import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { fineMotion, setLab } from '../lab'
import { BREAK, BossRig, LAND, LEN, STAGE, STRIKE, type BossMode } from './bossRig'
import { SPRING, flight, hitStop, loop, spring, springCss } from './motion'

const css = readFileSync(fileURLToPath(new URL('./fine.css', import.meta.url)), 'utf8')

describe('촘촘한 움직임 계산', () => {
  it('용수철은 0 에서 시작해 한 번 지나쳤다가 1 에 가라앉는다', () => {
    expect(spring(0)).toBe(0)
    const xs = Array.from({ length: 200 }, (_, i) => spring(i / 100, 3, 0.45))
    expect(Math.max(...xs)).toBeGreaterThan(1.05)
    expect(Math.max(...xs)).toBeLessThan(1.4)
    expect(xs.at(-1)).toBeCloseTo(1, 2)
  })

  it('멈칫한 뒤에는 원래 시각을 따라잡고, 거꾸로 가지 않는다', () => {
    expect(hitStop(0.05, 0.1)).toBe(0.05)
    expect(hitStop(0.13, 0.1)).toBe(0.1)
    expect(hitStop(0.4, 0.1)).toBeCloseTo(0.4)
    let prev = 0
    for (let t = 0; t < 1; t += 0.005) {
      const v = hitStop(t, 0.1)
      expect(v).toBeGreaterThanOrEqual(prev - 1e-9)
      prev = v
    }
  })

  it('날아가는 물건은 1/24초마다 찍히고, 안 보이는 데서 시작해 안 보이며 끝난다', () => {
    const ks = flight({ vx: 40, vy: -200, g: 600, life: 1, floor: 60, pop: true })
    expect(ks.length).toBe(25)
    expect(ks[0].opacity).toBe(0)
    expect(ks.at(-1)!.opacity).toBe(0)
    expect(ks.at(-1)!.offset).toBe(1)
    const ys = ks.map((k) => +/px,(-?[\d.]+)px/.exec(String(k.transform))![1])
    expect(Math.max(...ys)).toBeLessThanOrEqual(60)
    expect(Math.min(...ys)).toBeLessThan(-20)
    expect(ks.every((k) => !/NaN|Infinity/.test(String(k.transform)))).toBe(true)
  })

  it('CSS 의 용수철 값은 계산에서 뽑은 그대로다', () => {
    expect(css).toContain(`--fx-pop: ${springCss(...SPRING.pop)}`)
    expect(css).toContain(`--fx-soft: ${springCss(...SPRING.soft)}`)
  })

  it('움직임은 옮기기 · 돌리기 · 크기 · 투명도로만 한다 (자리를 다시 재는 속성은 끊긴다)', () => {
    const bad = [...css.matchAll(/@keyframes ([\w-]+) \{([\s\S]*?\})\s*\}/g)].flatMap(([, name, body]) => (/[{;]\s*(width|height|top|left|right|bottom|margin|padding|font-size|filter|box-shadow)[\w-]*:/.test(body) ? [name] : []))
    expect(bad).toEqual([])
  })
})

describe('캔버스 돌리기', () => {
  it('120Hz 화면에서도 초당 60번을 넘겨 그리지 않는다', () => {
    const cbs: ((t: number) => void)[] = []
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => cbs.push(f))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    let n = 0
    const stop = loop(() => void n++)
    // 1초 동안 1/120초마다 한 장씩
    for (let i = 0; i <= 120; i++) cbs.shift()!(1000 + (i * 1000) / 120)
    stop()
    vi.unstubAllGlobals()
    expect(n).toBeGreaterThanOrEqual(58)
    expect(n).toBeLessThanOrEqual(62)
  })
})

describe('족쇄 관절', () => {
  // 얼굴은 작은 캔버스에 따로 그린다. 자리만 볼 것이라 아무것도 안 하는 캔버스를 준다
  const blank = new Proxy({} as Record<string, unknown>, { get: (o, k: string) => (k in o ? o[k] : () => ({ data: new Uint8ClampedArray(4), addColorStop: () => {} })), set: (o, k: string, v) => ((o[k] = v), true) })
  beforeAll(() => void vi.stubGlobal('document', { createElement: () => ({ getContext: () => blank }) }))
  afterAll(() => void vi.unstubAllGlobals())
  /** 그린 네모를 모아 자리를 본다 */
  const paint = (rig: BossRig) => {
    const box = { l: Infinity, r: -Infinity, t: Infinity, b: -Infinity, n: 0 }
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (o, k: string) =>
        k in o
          ? o[k]
          : k === 'fillRect'
            ? (x: number, y: number, w: number, h: number) => {
                box.n++
                box.l = Math.min(box.l, x)
                box.r = Math.max(box.r, x + w)
                box.t = Math.min(box.t, y)
                box.b = Math.max(box.b, y + h)
              }
            : k === 'drawImage'
              ? () => void box.n++
              : k === 'createRadialGradient' || k === 'createLinearGradient'
              ? () => ({ addColorStop: () => {} })
              : () => {},
      set: (o, k: string, v) => ((o[k] = v), true),
    })
    rig.draw(ctx as unknown as CanvasRenderingContext2D, 0, 0, 1)
    return box
  }

  it('같은 시각이면 늘 같은 그림이고, 띄엄띄엄 돌려도 같다', () => {
    for (const mode of ['intro', 'idle', 'hit', 'won', 'guard'] as BossMode[]) {
      const a = new BossRig(mode, mode === 'won' ? 0 : 2).to(1.2)
      const b = new BossRig(mode, mode === 'won' ? 0 : 2)
      for (let t = 0; t <= 1.2; t += 0.031) b.to(t)
      b.to(1.2)
      expect(paint(b), mode).toEqual(paint(a))
    }
  })

  it('끝까지 돌려도 자리가 깨지지 않는다', () => {
    for (const mode of ['intro', 'idle', 'hit', 'won', 'guard'] as BossMode[]) {
      const rig = new BossRig(mode, mode === 'won' ? 0 : 1)
      for (let t = 0; t < 8; t += 0.1) {
        const b = paint(rig.to(t))
        if (!b.n) continue
        expect([b.l, b.r, b.t, b.b].every(Number.isFinite), `${mode} ${t}`).toBe(true)
        // 무대 밖으로 조금 튀는 조각은 봐주되, 사슬이 풀려 날아가면 안 된다
        expect(b.l, `${mode} ${t}`).toBeGreaterThan(-STAGE.left * 2)
        expect(b.r, `${mode} ${t}`).toBeLessThan(STAGE.right * 2.5)
      }
    }
  })

  it('소리에 맞춘 때와 다음 카드로 넘어가는 때를 지킨다', () => {
    // 두둥의 둘째 박 0.32초, 팡파르 마지막 화음 0.95초, 학습 화면이 기다리는 시간 1.5초 · 2.2초
    expect(LAND).toBeCloseTo(0.34)
    expect(STRIKE).toBeLessThan(0.15)
    expect(BREAK).toBeCloseTo(0.95)
    expect(LEN.hit).toBeLessThanOrEqual(1.5)
    expect(LEN.guard).toBeLessThanOrEqual(1.5)
    expect(LEN.won).toBeLessThanOrEqual(2.2)
  })
})

describe('설정 「움직임」', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    setLab({})
  })
  it('기본은 촘촘하게, 「간단하게」를 고르면 예전 판', () => {
    setLab({})
    expect(fineMotion()).toBe(true)
    setLab({ labMotion: 'simple' })
    expect(fineMotion()).toBe(false)
  })
  it('폰에서 「애니메이션 줄이기」를 켜면 저절로 예전 판', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) })
    setLab({})
    expect(fineMotion()).toBe(false)
  })
})
