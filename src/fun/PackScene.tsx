import { useEffect, useRef } from 'react'
import type { PixelKind } from '@/components/clawd'
import { seasonOf } from '@/components/looks'
import { cn } from '@/lib/utils'
import { PACK_GROUND, STICKER_POSES, drawDigits, drawDots, drawDrift, drawPackFriend, drawSticker, packFriend, type PackMood, type PackSeason } from './packArt'

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * 점으로 찍은 풍경에서 친구가 노는 그림. 부모 칸(relative)을 채운다. 자리를 차지하지 않아 글이 늘어도 화면이 밀리지 않는다.
 * 점 색은 글자색(currentColor)을 따라가므로 밝은 카드에서는 어두운 점이 된다
 */
export function PackScene({ season = seasonOf(), kind = packFriend(), mood = 'season', step, cell, at = 0.36, count, strength = 1, quiet, className }: {
  season?: PackSeason
  kind?: PixelKind
  mood?: PackMood
  /** 점 사이 · 몸 한 칸 (px). 비우면 판 높이에 맞춘다 (높은 판에서 하늘만 휑하지 않게) */
  step?: number
  cell?: number
  /** 친구가 서는 가로 자리 0~1 */
  at?: number
  /** 오른쪽 위 점 숫자 */
  count?: number
  strength?: number
  /** 왼쪽 위에 글자가 놓일 [너비, 높이] px */
  quiet?: readonly [number, number]
  className?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    const c = cv?.getContext('2d')
    if (!cv || !c) return
    const still = reduced()
    const back = document.createElement('canvas')
    const d = Math.max(1, Math.min(3, window.devicePixelRatio || 1))
    let raf = 0
    let last = 0
    let t0 = 0
    let s = 4 * d
    const draw = (t: number) => {
      const p = Math.max(1, Math.round((cell ? cell * d : s)))
      c.clearRect(0, 0, cv.width, cv.height)
      c.drawImage(back, 0, 0)
      drawDrift(c, cv.width, cv.height, s, season, t, mood === 'season' ? undefined : getComputedStyle(cv).color)
      drawPackFriend(c, cv.width * at, cv.height - PACK_GROUND * s, p, kind, season, mood, t)
    }
    const fit = () => {
      const w = Math.round(cv.clientWidth * d)
      const h = Math.round(cv.clientHeight * d)
      if (!w || !h) return
      cv.width = back.width = w
      cv.height = back.height = h
      s = (step ?? Math.max(4, Math.min(8, cv.clientHeight / 62))) * d
      const g = back.getContext('2d')!
      const ink = getComputedStyle(cv).color
      drawDots(g, w, h, s, season, ink, strength, quiet && [quiet[0] * d, quiet[1] * d])
      if (count) drawDigits(g, `x${count}`, w - 16 * d, 24 * d, Math.round(3 * d), ink)
      draw(still ? 1.3 : 0)
    }
    const ro = new ResizeObserver(fit)
    ro.observe(cv)
    fit()
    if (!still) {
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop)
        t0 ||= now
        // 픽셀 그림이라 1초에 서른 번이면 충분하다
        if (now - last < 32) return
        last = now
        draw((now - t0) / 1000)
      }
      raf = requestAnimationFrame(loop)
    }
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [season, kind, mood, step, cell, at, count, strength, quiet])
  return <canvas ref={ref} aria-hidden className={cn('absolute inset-0 block size-full', className)} />
}

/** 흰 테두리 스티커 한 장. dots 를 켜면 뒤에 점 동그라미 (카드 뒷면) */
export function PackSticker({ kind, pose = 0, cell = 3, tilt = 0, crown, dots, className }: { kind: PixelKind; pose?: number; cell?: number; tilt?: number; crown?: boolean; dots?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    const c = cv?.getContext('2d')
    if (!cv || !c) return
    const d = Math.max(2, Math.min(3, window.devicePixelRatio || 1))
    cv.width = Math.round(cv.clientWidth * d)
    cv.height = Math.round(cv.clientHeight * d)
    const [w, h] = [cv.width, cv.height]
    if (dots) {
      // 가운데로 갈수록 커지는 점: 스티커 뒤 후광
      c.fillStyle = '#fff'
      const s = 6 * d
      for (let y = s / 2; y < h; y += s)
        for (let x = s / 2; x < w; x += s) {
          const k = Math.max(0, 1 - Math.hypot(x - w / 2, y - h / 2) / (w * 0.62))
          c.globalAlpha = 0.1 + 0.5 * k
          c.beginPath()
          c.arc(x, y, s * (0.1 + 0.26 * k), 0, Math.PI * 2)
          c.fill()
        }
      c.globalAlpha = 1
    }
    const base = STICKER_POSES[pose % STICKER_POSES.length]
    drawSticker(c, w / 2, h / 2, cell * d, kind, crown ? { ...base, outfit: 'crown' } : base, tilt)
  }, [kind, pose, cell, tilt, crown, dots])
  return <canvas ref={ref} aria-hidden className={cn('block', className)} />
}
