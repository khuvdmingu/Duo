import { back, clamp01, ease, seg } from '@/components/motionKit'

/*
 * 도파민 모드 「촘촘한 움직임」의 공통 계산 (12/25).
 * 예전 판은 자세 두세 개 사이를 한 번에 건너뛰었다. 여기서는 동작 하나를 예비 → 가속 → 닿음(멈칫) → 지나침 → 가라앉음으로 나누고,
 * 사슬이나 이모지처럼 딸린 것은 물리로 한 박자 늦게 따라오게 한다.
 * - 화면 부품은 되도록 WAAPI 키프레임(flight)으로 미리 계산해 넘긴다: 다음 카드를 그리느라 바빠도 움직임은 안 끊긴다
 * - 캔버스는 loop 로 돌린다: 앱이 뒤로 가면 멈추고, 한 장 그리는 데 오래 걸리는 폰에서는 스스로 30fps 로 내린다
 */
export { back, clamp01, ease, seg }

/** 0~1 고정 난수 (같은 씨앗이면 늘 같은 움직임) */
export const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
export const mix = (a: number, b: number, k: number) => a + (b - a) * k

/** 감쇠 용수철 0 → 1. hz = 초당 흔들림, z = 감쇠 비(작을수록 더 출렁) */
export function spring(t: number, hz = 3, z = 0.5): number {
  if (t <= 0) return 0
  const w = Math.PI * 2 * hz
  const wd = w * Math.sqrt(1 - z * z)
  return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t))
}
/** 맞은 뒤의 떨림: 1 에서 시작해 0 으로 잦아든다 */
export const ringing = (t: number, hz: number, decay: number) => (t < 0 ? 0 : Math.exp(-decay * t) * Math.cos(Math.PI * 2 * hz * t))

/** 닿는 순간 hold 초 멈칫하고, 그 뒤 catchUp 초 동안 따라잡는다. 소리와 어긋나지 않게 끝은 원래 시각과 같다 */
export function hitStop(t: number, at: number, hold = 0.06, catchUp = 0.24): number {
  if (t <= at) return t
  if (t < at + hold) return at
  if (t < at + hold + catchUp) return at + ((t - at - hold) / catchUp) * (hold + catchUp)
  return t
}

export interface Shot {
  /** 처음 빠르기 (px/초, 위가 -) */
  vx: number
  vy: number
  g?: number
  /** 공기 저항 (클수록 빨리 느려진다) */
  drag?: number
  /** 초당 도는 각 */
  spin?: number
  /** 좌우 흔들림 폭(px)과 초당 횟수 */
  sway?: number
  swayHz?: number
  /** 꽃가루처럼 뒤집히며 얇아졌다 넓어졌다 (초당) */
  flip?: number
  /** 이 높이(px)에 닿으면 튄다 */
  floor?: number
  bounce?: number
  /** 초 */
  life: number
  /** 튀어나올 때 크기가 용수철처럼 */
  pop?: boolean
  /** 끝에서 톡 터지듯 커지며 사라진다 (아니면 작아지며) */
  burst?: boolean
  alpha?: number
}

/** 날아가는 물건 하나를 1/24초마다 찍은 키프레임. 브라우저가 그 사이를 이어 준다 */
export function flight(o: Shot): Keyframe[] {
  const n = Math.max(6, Math.ceil(o.life * 24))
  const dt = o.life / n
  const SUB = 4
  let x = 0
  let y = 0
  let vx = o.vx
  let vy = o.vy
  let squash = 0
  const out: Keyframe[] = []
  for (let i = 0; i <= n; i++) {
    const t = i * dt
    const k = i / n
    const sway = o.sway ? Math.sin(t * Math.PI * 2 * (o.swayHz ?? 1)) * o.sway * Math.min(1, t * 2.5) : 0
    const tilt = o.sway ? Math.cos(t * Math.PI * 2 * (o.swayHz ?? 1)) * 14 : 0
    const inK = o.pop ? spring(t, 4, 0.42) : 1
    const outK = seg(k, 0.84, 1)
    const s = inK * (o.burst ? 1 + 0.55 * back(outK, 1.2) : 1 - 0.45 * outK)
    const fx = o.flip ? Math.cos(t * Math.PI * 2 * o.flip) : 1
    out.push({
      transform: `translate3d(${(x + sway).toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${((o.spin ?? 0) * t + tilt).toFixed(1)}deg) scale(${(s * (1 + squash * 0.35) * (Math.abs(fx) < 0.12 ? 0.12 : fx)).toFixed(3)},${(s * (1 - squash * 0.4)).toFixed(3)})`,
      opacity: +((o.alpha ?? 1) * Math.min(1, o.pop ? t / 0.05 : t / 0.08) * (1 - outK)).toFixed(3),
      offset: k,
    })
    squash = Math.max(0, squash - dt * 9)
    for (let j = 0; j < SUB; j++) {
      const h = dt / SUB
      const d = Math.exp(-(o.drag ?? 0) * h)
      vx *= d
      vy = vy * d + (o.g ?? 0) * h
      x += vx * h
      y += vy * h
      if (o.floor !== undefined && y > o.floor && vy > 0) {
        y = o.floor
        squash = Math.min(1, vy / 700)
        vy = -vy * (o.bounce ?? 0.35)
        vx *= 0.7
        if (vy > -40) vy = 0
      }
    }
  }
  return out
}

/** fine.css 의 --fx-pop, --fx-soft 계수: 초당 흔들림, 감쇠 비, 길이(초) */
export const SPRING = { pop: [3, 0.44, 0.7], soft: [1.8, 0.68, 0.7] } as const
/** 용수철 easing 을 CSS linear() 로. fine.css 의 값은 이 함수로 뽑았다 (motion.test.ts 가 맞는지 본다) */
export function springCss(hz: number, z: number, sec: number, n = 24): string {
  const xs = Array.from({ length: n + 1 }, (_, i) => (i === n ? 1 : +spring((i / n) * sec, hz, z).toFixed(3)))
  return `linear(${xs.join(', ')})`
}

/**
 * 캔버스 돌리기. draw(지난 초) 가 false 를 돌려주면 멈춘다. 돌려받은 함수를 부르면 바로 멈춘다.
 * 화면이 120Hz 여도 fps 를 넘겨 그리지 않고, 한 장이 9ms 를 넘는 폰에서는 30fps 로 내려 다른 그리기를 방해하지 않는다.
 */
export function loop(draw: (t: number) => boolean | void, fps = 60): () => void {
  let raf = 0
  let t = 0
  let prev = 0
  let last = 0
  let cost = 0
  let cap = fps
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    if (!prev) prev = last = now
    // 앱이 뒤로 갔다 오면 그 사이는 건너뛴다
    t += Math.min(100, now - prev) / 1000
    prev = now
    // 120Hz 폰에서도 정한 횟수만 그린다 (12/26 코드 검토: 예전에는 60 아래로 내렸을 때만 걸러서 초당 120번 그렸다)
    if (now - last < 1000 / cap - 2) return
    last = now
    const a = performance.now()
    const go = draw(t)
    cost = cost * 0.85 + (performance.now() - a) * 0.15
    if (cost > 9) cap = Math.min(cap, 30)
    if (go === false) cancelAnimationFrame(raf)
  }
  raf = requestAnimationFrame(frame)
  return () => cancelAnimationFrame(raf)
}
