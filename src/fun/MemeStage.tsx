import { useEffect, useRef } from 'react'
import { SCENES, drawScene, type SceneId } from './memeScenes'

const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * 밈 짤 무대 (12/22): 화면 전체에 장면 하나를 그리고, 터지는 순간에 맞춰 자막을 쾅 박는다.
 * 칸 하나는 화면 폭의 1/52 (넓은 화면에서는 높이에 맞춤), 땅은 화면 58% 높이. 30fps, 앱이 뒤로 가면 멈춘다.
 * 「애니메이션 줄이기」면 장면마다 정해 둔 한 컷만 보여 준다.
 */
export function MemeStage({ scene, caption }: { scene: SceneId; caption?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    const c = cv?.getContext('2d')
    if (!cv || !c) return
    const d = Math.min(2, window.devicePixelRatio || 1)
    const W = window.innerWidth
    const H = window.innerHeight
    cv.width = Math.round(W * d)
    cv.height = Math.round(H * d)
    const p = Math.min(cv.width / 52, cv.height / 84)
    const ground = Math.round(cv.height * 0.58)
    const put = (t: number) => {
      c.clearRect(0, 0, cv.width, cv.height)
      drawScene(c, scene, t, cv.width, cv.height, p, ground)
    }
    if (calm()) return put(SCENES[scene].still)
    let raf = 0
    let last = 0
    let t0 = 0
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if (!t0) t0 = now
      if (now - last < 1000 / 30 - 1) return
      last = now
      const t = (now - t0) / 1000
      if (t > SCENES[scene].len) {
        cancelAnimationFrame(raf)
        c.clearRect(0, 0, cv.width, cv.height)
        return
      }
      put(t)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [scene])
  const { len, hit } = SCENES[scene]
  return (
    <>
      <canvas ref={ref} aria-hidden className="absolute inset-0 size-full" />
      {caption && (
        <span
          className="hype-title meme-caption absolute inset-x-6 top-[17%] text-center text-[2.5rem] leading-tight break-keep text-balance"
          style={{ animationDelay: `${hit * 1000}ms, ${(len - 0.25) * 1000}ms` }}
        >
          {caption}
        </span>
      )}
    </>
  )
}
