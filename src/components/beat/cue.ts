import { fineMovesNow } from '../looks'

/*
 * 차례 도구의 계산 (12/27). 화면 부품은 Beat.tsx, 움직임 값은 beat.css.
 * 축하 화면은 「한 번에 주인공 하나」: 주인공이 눌렸다 솟아 내려앉는 순간(닿음)에 숫자와 조각을 모으고, 나머지는 그 뒤에 차례로 낸다.
 */

/** 주인공(bt-hero)의 길이와, 시작부터 내려앉는 순간까지(ms). beat.css 의 bt-hero 63% 와 같다 */
export const HERO_MS = 900
export const HERO_HIT = Math.round(HERO_MS * 0.63)

/** 「움직임 줄이기」가 켜져 있나 */
export const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** 차례 도구를 쓸까: 설정 「움직임 그림」이 촘촘하게이고 「움직임 줄이기」가 아닐 때 */
export const beatOn = () => fineMovesNow() && !reduced()

/**
 * 차례표. 앞 단계가 시작한 뒤 몇 ms 뒤에 시작하는지를 적으면 단계마다 시작 시각(ms)을 돌려준다.
 *   cues([['hero', 120], ['hit', HERO_HIT], ['line', 200]]) → { hero: 120, hit: 687, line: 887 }
 */
export function cues<T extends string>(steps: readonly (readonly [T, number])[]): Record<T, number> {
  let t = 0
  const out = {} as Record<T, number>
  for (const [k, gap] of steps) out[k] = t += Math.max(0, gap)
  return out
}

/** n 개를 차례로: i 번째의 시작 시각. 많아도 전체가 max 를 넘지 않게 간격을 줄인다 */
export const stagger = (at: number, i: number, gap = 80, n = 1, max = 480) => Math.round(at + i * Math.min(gap, n > 1 ? max / (n - 1) : gap))

/** 같은 씨앗이면 같은 값 (0~1) */
export const seeded = (seed: number, i: number) => {
  const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453
  return x - Math.floor(x)
}

export interface Spark {
  /** 날아가는 쪽(도, 위가 0) */
  a: number
  x: number
  y: number
  /** 늦게 나가는 정도(ms) */
  t: number
}
/** 닿는 순간 조각 n 개: 고르게 둘러서되 조금씩 어긋나게. 위쪽으로 조금 더 멀리 간다 */
export function sparks(n: number, dist: number, seed = 1): Spark[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 360 + (seeded(seed, i) - 0.5) * (220 / n)
    const r = (a * Math.PI) / 180
    const d = dist * (0.8 + seeded(seed, i + 30) * 0.4) * (1 + 0.2 * Math.cos(r))
    return { a: Math.round(a), x: Math.round(Math.sin(r) * d), y: Math.round(-Math.cos(r) * d), t: Math.round(seeded(seed, i + 60) * 50) }
  })
}
