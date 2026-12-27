import { useEffect, useRef } from 'react'

/** 끝 화면 꽃가루 (앱 색: 보라·호박·초록). 「움직임 줄이기」면 안 뿌린다 */
export function Confetti({ burst = 110, duration = 2600 }: { burst?: number; duration?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const d = Math.min(2, window.devicePixelRatio || 1)
    const W = (cv.width = cv.clientWidth * d)
    const H = (cv.height = cv.clientHeight * d)
    const colors = ['#8c9eff', '#f0b25a', '#5fd08f', '#eceef2', '#c5cae9']
    const ps = Array.from({ length: burst }, () => ({
      x: W / 2 + (Math.random() - 0.5) * W * 0.3,
      y: H * 0.32,
      vx: (Math.random() - 0.5) * 14 * d,
      vy: (-Math.random() * 14 - 6) * d,
      r: (Math.random() * 4 + 3) * d,
      a: Math.random() * Math.PI,
      va: (Math.random() - 0.5) * 0.3,
      c: colors[Math.floor(Math.random() * colors.length)],
    }))
    const c = cv.getContext('2d')!
    const t0 = performance.now()
    let raf = 0
    let prev = t0
    const step = (t: number) => {
      const u = (t - t0) / duration
      // 60Hz 한 장면 = 1. 장면 수로 움직이면 120Hz 폰에서 두 배 빨리 떨어졌다 (12/28 Duet D28)
      const k = Math.min(3, Math.max(0, t - prev) / (1000 / 60))
      prev = t
      c.clearRect(0, 0, W, H)
      for (const p of ps) {
        p.vy += 0.45 * d * k
        p.vx *= Math.pow(0.99, k)
        p.x += p.vx * k
        p.y += p.vy * k
        p.a += p.va * k
        c.save()
        c.globalAlpha = Math.max(0, 1 - u)
        c.translate(p.x, p.y)
        c.rotate(p.a)
        c.fillStyle = p.c
        c.fillRect(-p.r, -p.r / 2, p.r * 2, p.r)
        c.restore()
      }
      if (u < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [burst, duration])
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-40 h-full w-full" />
}
