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
    const step = (t: number) => {
      const u = (t - t0) / duration
      c.clearRect(0, 0, W, H)
      for (const p of ps) {
        p.vy += 0.45 * d
        p.vx *= 0.99
        p.x += p.vx
        p.y += p.vy
        p.a += p.va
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
