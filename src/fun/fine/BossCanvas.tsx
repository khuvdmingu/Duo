import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { BOSS_H, BOSS_W } from '../bossArt'
import { BossRig, STAGE, type BossMode } from './bossRig'
import { loop } from './motion'

/**
 * 관절이 있는 족쇄 (bossRig.ts). 자리는 예전 그림(BossSprite)과 똑같이 차지하고, 먼지와 조각은 그 밖으로 넘쳐 나온다.
 * up = 땅에서 위로 몇 칸까지 그릴지 (작게 쓸 때는 줄여서 캔버스를 아낀다)
 */
export function BossCanvas({ mode, hp, px = 6, up = STAGE.up, fps, className }: { mode: BossMode; hp: number; px?: number; up?: number; fps?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const w = STAGE.left + STAGE.right
  const h = up + STAGE.down
  useEffect(() => {
    const cv = ref.current
    const c = cv?.getContext('2d')
    if (!cv || !c) return
    // 칸이 화면 점에 딱 맞게
    const p = Math.max(1, Math.round(px * Math.min(2, window.devicePixelRatio || 1)))
    cv.width = w * p
    cv.height = h * p
    const rig = new BossRig(mode, hp)
    return loop((t) => {
      c.clearRect(0, 0, cv.width, cv.height)
      rig.to(t).draw(c, STAGE.left * p, up * p, p)
    }, fps)
  }, [mode, hp, px, up, fps, w, h])
  return (
    <span aria-hidden className={cn('pointer-events-none relative block shrink-0', className)} style={{ width: BOSS_W * px, height: BOSS_H * px }}>
      <canvas ref={ref} className="absolute max-w-none [image-rendering:pixelated]" style={{ width: w * px, height: h * px, left: (15 - STAGE.left) * px, top: (23 - up) * px }} />
    </span>
  )
}
