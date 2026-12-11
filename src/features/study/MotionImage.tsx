import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import motionDefs from '../../../data/lexicon/motions.json'

/*
 * 단어 그림 + 움직임 (12/11 고침: 덜 지루하게)
 * - 한 장 그림: 들어올 때 살짝 다가오며 나타나고(mi-in) → 단어마다 방향이 다른 느린 카메라 이동(mi-drift-a~d)
 *   → 빛이 한 번 스치고(mi-sheen) → 작은 빛 알갱이가 천천히 떠오른다(mi-mote). 누르면 처음부터 다시.
 * - 두 컷 이야기(story): 앞 컷 → 뒤 컷으로 넘기며 보여 준다. 세 번 돌고 뒤 컷에서 멈춘다. 누르면 다시.
 * - motions.json 의 틀(whole·overlay)은 그 위에 얹는다 (두 컷이면 뒤 컷이 나올 때).
 * - 화면 밖이면 멈추고, 기기의 「움직임 줄이기」면 움직이지 않는다 (두 컷은 나란히 보여 준다).
 */
const KIND = Object.fromEntries(motionDefs.presets.map((p) => [p.key, p.kind])) as Record<string, 'whole' | 'overlay'>
const DRIFTS = ['a', 'b', 'c', 'd'] as const
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const url = (src: string) => import.meta.env.BASE_URL + src

function useReducedMotion() {
  const [reduced, set] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return
    const m = matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => set(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return reduced
}

/** 화면에 보일 때만 true (화면 밖 그림은 움직임을 멈춘다) */
function useInView<T extends Element>() {
  const ref = useRef<T>(null)
  const [inView, set] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => set(e.isIntersecting), { threshold: 0.15 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return [ref, inView] as const
}

export function MotionImage({ src, story, motion }: { src?: string; story?: string[]; motion?: string }) {
  const reduced = useReducedMotion()
  if (story?.length === 2) return reduced ? <StoryStill frames={story} /> : <StoryImage frames={story} motion={motion} />
  if (!src) return null
  return <SingleImage src={src} motion={motion} />
}

function Frame({ children, onTap, paused, label }: { children: React.ReactNode; onTap: () => void; paused: boolean; label: string }) {
  return (
    <button
      type="button"
      onClick={onTap}
      aria-label={label}
      className={cn('relative block aspect-[4/3] w-full overflow-hidden rounded-lg border bg-card', paused && 'mi-paused')}
    >
      {children}
    </button>
  )
}

/** 빛 알갱이 다섯 개 (아주 옅게, 천천히 떠오름) */
function Motes({ seed }: { seed: number }) {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => {
        const r = hash(`${seed}-${i}`)
        return (
          <span
            key={i}
            className="mi-mote"
            style={{
              left: `${8 + (r % 84)}%`,
              animationDelay: `${(r >> 7) % 50 / 10}s`,
              animationDuration: `${7 + ((r >> 3) % 50) / 10}s`,
              background: i % 2 ? 'var(--warning)' : 'var(--primary)',
            }}
          />
        )
      })}
    </div>
  )
}

function SingleImage({ src, motion }: { src: string; motion?: string }) {
  const kind = motion ? KIND[motion] : undefined
  const [ref, inView] = useInView<HTMLDivElement>()
  const [play, setPlay] = useState(0)
  const seed = hash(src)
  const drift = DRIFTS[seed % DRIFTS.length]
  return (
    <div ref={ref}>
      <Frame onTap={() => setPlay((n) => n + 1)} paused={!inView} label="그림 움직임 다시 보기">
        <div key={play} className={cn('absolute inset-0', kind === 'whole' && `motion-${motion}`)}>
          <img src={url(src)} alt="" loading="lazy" draggable={false} className={cn('h-full w-full object-cover mi-in', `mi-drift-${drift}`)} />
          <span className="mi-sheen" aria-hidden />
        </div>
        <Motes seed={seed} />
        {kind === 'overlay' && <Overlay motion={motion!} />}
      </Frame>
    </div>
  )
}

const HOLD_1 = 2200
const HOLD_2 = 3800
const LOOPS = 3

function StoryImage({ frames, motion }: { frames: string[]; motion?: string }) {
  const kind = motion ? KIND[motion] : undefined
  const [ref, inView] = useInView<HTMLDivElement>()
  // step: 0 = 앞 컷, 1 = 뒤 컷 / loop: 몇 번째 도는지
  const [{ step, loop, run }, set] = useState({ step: 0, loop: 0, run: 0 })
  const done = loop >= LOOPS && step === 1
  useEffect(() => {
    if (!inView || done) return
    const t = setTimeout(
      () => set((s) => (s.step === 0 ? { ...s, step: 1, loop: s.loop + 1 } : { ...s, step: 0 })),
      step === 0 ? HOLD_1 : HOLD_2,
    )
    return () => clearTimeout(t)
  }, [step, loop, inView, done])
  const seed = hash(frames[0])
  return (
    <div ref={ref}>
      <Frame onTap={() => set((s) => ({ step: 0, loop: 0, run: s.run + 1 }))} paused={!inView} label="두 컷 그림 처음부터 다시 보기">
        {frames.map((f, i) => (
          <div key={i} className={cn('absolute inset-0 st-frame', step === i && 'st-on')}>
            {/* 이 컷이 나타날 때만 새로 붙여 카메라 이동·움직임 틀을 처음부터 (사라지는 컷은 그대로 두어 튀지 않게) */}
            <div key={`${run}-${i === 0 && step === 1 ? loop - 1 : loop}`} className={cn('absolute inset-0', i === 1 && kind === 'whole' && `motion-${motion}`)}>
              <img src={url(f)} alt="" loading="lazy" draggable={false} className={cn('h-full w-full object-cover', i ? 'st-push' : 'st-hold')} />
            </div>
          </div>
        ))}
        {step === 1 && <span key={`sh-${run}-${loop}`} className="mi-sheen" aria-hidden />}
        <Motes seed={seed} />
        {kind === 'overlay' && step === 1 && <Overlay motion={motion!} />}
        <div className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5" aria-hidden>
          {[0, 1].map((i) => (
            <span key={i} className={cn('h-1.5 rounded-full transition-all duration-500', step === i ? 'w-5 bg-[var(--warning)]' : 'w-1.5 bg-white/40')} />
          ))}
        </div>
      </Frame>
    </div>
  )
}

/** 움직임 줄이기: 두 컷을 나란히 */
function StoryStill({ frames }: { frames: string[] }) {
  return (
    <div className="grid grid-cols-2 gap-1 overflow-hidden rounded-lg border bg-card">
      {frames.map((f, i) => (
        <img key={i} src={url(f)} alt="" loading="lazy" draggable={false} className="aspect-[4/3] w-full object-cover" />
      ))}
    </div>
  )
}

/** 그림 오른쪽 위에 얹는 작은 움직임 표시 (호박색, 반투명) */
function Overlay({ motion }: { motion: string }) {
  const stroke = 'var(--warning)'
  const common = { fill: 'none', stroke, strokeWidth: 6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return (
    <svg viewBox="0 0 100 100" className={cn('pointer-events-none absolute top-3 right-3 size-16 opacity-90 drop-shadow', `overlay-${motion}`)} aria-hidden>
      {motion === 'rise' && <path {...common} d="M20 80 L50 45 L62 58 L82 30 M66 30 H82 V46" />}
      {motion === 'fall' && <path {...common} d="M20 25 L50 60 L62 47 L82 75 M66 75 H82 V59" />}
      {motion === 'spin' && <path {...common} d="M78 50 A28 28 0 1 1 64 26 M64 12 V28 H80" />}
      {motion === 'merge' && <path {...common} d="M10 50 H40 M30 40 L40 50 L30 60 M90 50 H60 M70 40 L60 50 L70 60" />}
      {motion === 'split' && <path {...common} d="M42 50 H12 M22 40 L12 50 L22 60 M58 50 H88 M78 40 L88 50 L78 60" />}
      {motion === 'ripple' && (
        <g {...common} strokeWidth={4}>
          <circle cx="50" cy="50" r="10" className="ripple-ring" />
          <circle cx="50" cy="50" r="10" className="ripple-ring ripple-2" />
          <circle cx="50" cy="50" r="10" className="ripple-ring ripple-3" />
        </g>
      )}
      {motion === 'glow' && <circle cx="50" cy="50" r="22" fill={stroke} className="glow-dot" />}
    </svg>
  )
}
