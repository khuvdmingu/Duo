import { useEffect, useState } from 'react'
import acts from '@/data/kiwi-acts.json'
import { cn } from '@/lib/utils'

/*
 * 키위 새 (사용자의 키위 게임 캐릭터, kiwi-assets/acts-2026-12-02/kiwi-act 에서 절반 크기로 가져옴)
 * 띠 그림(8칸씩 줄)을 15fps 로 넘겨 움직인다. 「움직임 줄이기」 설정이면 첫 칸만 보인다.
 */
export type KiwiAct = keyof typeof acts

export function KiwiSprite({ act, height = 72, className }: { act: KiwiAct; height?: number; className?: string }) {
  const a = acts[act]
  const [f, setF] = useState(0)
  useEffect(() => {
    setF(0)
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setF((x) => (x + 1) % a.n), 1000 / a.fps)
    return () => clearInterval(t)
  }, [act, a.n, a.fps])
  const s = height / a.fh
  const col = f % a.cols
  const row = Math.floor(f / a.cols)
  return (
    <div
      aria-hidden
      className={cn('shrink-0', className)}
      style={{
        width: a.fw * s,
        height,
        backgroundImage: `url(${import.meta.env.BASE_URL}kiwi/${act}.webp)`,
        backgroundSize: `${a.w * s}px ${a.h * s}px`,
        backgroundPosition: `${-col * a.fw * s}px ${-row * a.fh * s}px`,
        backgroundRepeat: 'no-repeat',
      }}
    />
  )
}
