/*
 * 열쇠 장면 (12/23): 몸짓 하나를 「몇 초에 어떤 값」으로 적는다. 뛰기 · 멈춤 같은 짧은 박자는 components/motionKit.ts
 */
import { back as overshoot, clamp01, ease } from '../components/motionKit'

/** 열쇠 장면: [초, 값, 빠르기]. 빠르기 = 이 값까지 가는 모양 ('in' 점점 빨리 · 'out' 확 갔다 천천히 · 'over' 지나쳤다 돌아옴 · 'cut' 그 순간 바뀜) */
export type Key = readonly [number, number, ('in' | 'out' | 'over' | 'cut')?]
export function key(t: number, ks: readonly Key[]): number {
  let [t0, v0] = ks[0]
  for (const [t1, v1, how] of ks) {
    if (t < t1) {
      const k = clamp01((t - t0) / Math.max(0.001, t1 - t0))
      if (how === 'cut') return v0
      const e = how === 'in' ? k * k * k : how === 'out' ? 1 - Math.pow(1 - k, 3) : how === 'over' ? overshoot(k, 2) : ease(k)
      return v0 + (v1 - v0) * e
    }
    t0 = t1
    v0 = v1
  }
  return v0
}
