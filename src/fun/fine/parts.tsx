import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import './fine.css'
import { cn } from '@/lib/utils'
import { flight, loop, mix, rnd, type Shot } from './motion'

/* 도파민 모드 「촘촘한 움직임」의 화면 부품 (12/25). 움직임 값은 fine.css 와 motion.ts */

/** 글자마다 떨어져 박히는 글. 화면 읽기에는 한 덩어리로 */
export function SlamText({ text, className, stay, delay = 0 }: { text: string; className?: string; stay?: boolean; delay?: number }) {
  // 낱말 안에서는 줄이 안 꺾이게 낱말끼리 묶는다
  let i = 0
  return (
    <span className={cn(stay && 'fx-stay', className)} style={{ ['--d' as string]: `${delay}ms` }}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {text.split(' ').map((w, k) => (
          <span key={k}>
            {k > 0 && ' '}
            <span className="inline-block whitespace-nowrap">
              {[...w].map((ch) => {
                const n = i++
                return (
                  <span key={n} className="fx-ch" style={{ ['--i' as string]: Math.min(n, 16), ['--r' as string]: `${(rnd(n + text.length) - 0.5) * 40}deg` }}>
                    {ch}
                  </span>
                )
              })}
            </span>
          </span>
        ))}
      </span>
    </span>
  )
}

/** 닿는 순간 둘레: 고리 둘, 뻗는 줄, (크면) 도는 빛살 */
export function Impact({ color, rays, delay = 0 }: { color: string; rays?: boolean; delay?: number }) {
  return (
    <span aria-hidden className="fx-impact" style={{ color, ['--d' as string]: `${delay}ms` }}>
      {rays && <span className="fx-rays" />}
      <span className="fx-ringlet" />
      <span className="fx-ringlet" style={{ ['--d' as string]: `${delay + 90}ms`, borderWidth: 4, color: '#fff' }} />
      {Array.from({ length: 12 }, (_, i) => (
        <span key={i} className="fx-streak" style={{ ['--a' as string]: `${i * 30 + (rnd(i) - 0.5) * 16}deg`, ['--d' as string]: `${delay + (i % 3) * 18}ms`, height: 34 + (i % 3) * 10 }} />
      ))}
    </span>
  )
}

export interface Flier extends Shot {
  id: number
  ch?: string
  color?: string
  x: number | string
  y: number | string
  size: number
  /** 초 */
  delay?: number
}
/** 날아다니는 것들: 붙자마자 미리 계산한 길을 따라간다 (React 가 바빠도 안 끊긴다) */
export function Fliers({ items, className }: { items: readonly Flier[]; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const seen = useRef(new Set<number>())
  useLayoutEffect(() => {
    for (const el of Array.from(box.current?.children ?? []) as HTMLElement[]) {
      const id = +el.dataset.id!
      if (seen.current.has(id)) continue
      const it = items.find((x) => x.id === id)
      if (!it) continue
      seen.current.add(id)
      el.animate?.(flight(it), { duration: it.life * 1000, delay: (it.delay ?? 0) * 1000, fill: 'both' })
    }
  }, [items])
  return (
    <div ref={box} aria-hidden className="contents">
      {items.map((p) => (
        <span
          key={p.id}
          data-id={p.id}
          className={cn('pointer-events-none leading-none will-change-transform', className)}
          style={{ left: p.x, top: p.y, opacity: 0, ...(p.ch ? { fontSize: p.size } : { width: p.size, height: p.size * 0.6, background: p.color, borderRadius: 1.5 }) }}
        >
          {p.ch}
        </span>
      ))}
    </div>
  )
}

let fid = 1
/** 오른쪽 아래에서 흔들리며 떠오르는 하트 */
export function heartFliers(n: number, set: readonly string[], bottom: number): Flier[] {
  return Array.from({ length: n }, (_, i) => {
    const near = Math.random()
    return { id: fid++, ch: set[Math.floor(Math.random() * set.length)], x: 'auto', y: bottom - 10, size: 16 + near * 14, vx: (Math.random() - 0.62) * 50, vy: -(190 + near * 120), g: -24, drag: 0.75, sway: 9 + Math.random() * 13, swayHz: 0.7 + Math.random() * 0.5, life: 1.7 + Math.random() * 0.8, delay: i * 0.085 + Math.random() * 0.1, pop: true, burst: true }
  })
}
/** 이모지 비: 앞엣것은 크고 빠르고 아래 단추 줄에서 튀고, 뒤엣것은 작고 느리다 */
export function rainFliers(set: readonly string[], floor: number): Flier[] {
  return Array.from({ length: 24 }, (_, i) => {
    const near = i % 5 < 3
    const bounce = near && i % 2 === 0
    return {
      id: fid++,
      ch: set[Math.floor(Math.random() * set.length)],
      x: `${mix(-2, 98, (i + Math.random()) / 24)}%`,
      y: -44,
      size: near ? 26 + Math.random() * 12 : 15 + Math.random() * 6,
      vx: (Math.random() - 0.5) * 60,
      vy: 60 + Math.random() * 90,
      g: near ? 760 : 420,
      drag: near ? 0.35 : 0.9,
      spin: (Math.random() - 0.5) * 420,
      sway: near ? 6 : 14,
      swayHz: 0.9,
      floor: bounce ? floor + 44 - 34 : undefined,
      bounce: 0.42,
      life: near ? (bounce ? 2 : 1.6) : 2.3,
      delay: Math.random() * 0.55,
      alpha: near ? 1 : 0.75,
    }
  })
}
/** 한 점에서 사방으로 튀는 조각 */
export function sparkFliers(n: number, x: number | string, y: number | string, colors: readonly string[], v = 260): Flier[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5
    const s = v * (0.45 + Math.random() * 0.75)
    return { id: fid++, color: colors[i % colors.length], x, y, size: 5 + Math.random() * 5, vx: Math.cos(a) * s, vy: Math.sin(a) * s - v * 0.35, g: 620, drag: 1.7, spin: (Math.random() - 0.5) * 900, flip: 1.5 + Math.random() * 2, life: 0.75 + Math.random() * 0.5, delay: Math.random() * 0.04 }
  })
}
/** 이모지 조각 (후원 동전, 큰 후원) */
export function emojiFliers(n: number, ch: string, x: number | string, y: number | string): Flier[] {
  return Array.from({ length: n }, (_, i) => ({ id: fid++, ch, x, y, size: 15 + Math.random() * 9, vx: (i / Math.max(1, n - 1) - 0.5) * 420 + (Math.random() - 0.5) * 60, vy: -(160 + Math.random() * 190), g: 900, drag: 0.6, spin: (Math.random() - 0.5) * 700, life: 1.1 + Math.random() * 0.4, delay: 0.32 + Math.random() * 0.12 }))
}

/** 숫자가 굴러 올라가 자리 잡는다. hold = 끝 숫자만큼 자리를 미리 잡아 줄이 안 흔들리게 */
export function CountUp({ to, from = to, ms = 700, delay = 0, format = (n: number) => n.toLocaleString(), hold }: { to: number; from?: number; ms?: number; delay?: number; hold?: boolean; format?: (n: number) => string }) {
  const [v, setV] = useState(from)
  const last = useRef(from)
  useEffect(() => {
    const a = last.current
    if (a === to) return
    let stop = () => {}
    const wait = setTimeout(() => {
      stop = loop((t) => {
        const k = Math.min(1, (t * 1000) / ms)
        const x = Math.round(mix(a, to, 1 - (1 - k) ** 3))
        last.current = x
        setV(x)
        return k < 1
      }, 30)
    }, delay)
    return () => {
      clearTimeout(wait)
      stop()
    }
  }, [to, ms, delay])
  if (hold)
    return (
      <span className="inline-grid tabular-nums">
        <span className="invisible col-start-1 row-start-1">{format(to)}</span>
        <span className="col-start-1 row-start-1 text-right">{format(v)}</span>
      </span>
    )
  return <span className="tabular-nums">{format(v)}</span>
}

/**
 * 줄이 늘거나 빠질 때 남은 줄이 새 자리로 미끄러진다 (예전에는 한 줄 높이만큼 툭 뛰었다).
 * 자식마다 data-k 로 누군지 알아본다. 새로 온 줄은 제 등장 움직임이 있어 건드리지 않는다.
 */
export function useSlide(box: RefObject<HTMLElement | null>, dep: unknown, on: boolean, anchor: 'top' | 'bottom' = 'top') {
  const was = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    const el = box.current
    const now = new Map<string, number>()
    if (!el || !on) {
      was.current = now
      return
    }
    // 상자가 통째로 옮겨 간 것은 빼고, 상자 안에서의 자리만 본다
    const base = anchor === 'bottom' ? el.clientHeight : 0
    for (const c of Array.from(el.children) as HTMLElement[]) {
      const k = c.dataset.k
      if (!k) continue
      const y = c.offsetTop - base
      now.set(k, y)
      const old = was.current.get(k)
      if (old !== undefined && Math.abs(old - y) > 1)
        c.animate?.([{ transform: `translateY(${old - y}px)` }, { transform: `translateY(${(y - old) * 0.05}px)`, offset: 0.62 }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.2,.75,.25,1)' })
    }
    was.current = now
  }, [dep]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** 화면에 들어왔을 때 한 번 켜진다 (아래쪽 하이라이트가 안 보일 때 다 놀아 버리지 않게) */
export function useSeen<T extends HTMLElement>(on: boolean): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(!on)
  useEffect(() => {
    const el = ref.current
    if (seen || !el || !('IntersectionObserver' in window)) return setSeen(true)
    const io = new IntersectionObserver((xs) => xs.some((x) => x.isIntersecting) && setSeen(true), { threshold: 0.12 })
    io.observe(el)
    return () => io.disconnect()
  }, [seen])
  return [ref, seen]
}
