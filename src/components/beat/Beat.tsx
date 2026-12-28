import './beat.css'
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { beatOn, seeded, sparks } from './cue'

/*
 * 차례 도구의 화면 부품 (12/27). 쓰는 법은 docs/motion-beat.md.
 * 모두 on 을 받는다: false 면 움직임 없이 끝 모습만 그린다 (설정 「움직임 그림」 단순하게, 「움직임 줄이기」).
 * on 은 화면마다 useBeat() 로 한 번만 정해 내려 준다: 화면이 떠 있는 동안 설정이 바뀌어도 반쯤 섞이지 않게.
 */
type Vars = CSSProperties & Record<`--${string}`, string | number>

/** 화면이 뜰 때 한 번 정한다 */
export function useBeat(): boolean {
  return useState(beatOn)[0]
}

/** 고른 답에 붙일 이름: 맞으면 불룩, 틀리면 고개 젓기 (12/28) */
export const pickFx = (on: boolean, ok: boolean) => (on ? (ok ? 'bt-ok' : 'bt-no') : '')

/** ms 뒤에 true 가 된다 (소리나 무거운 효과를 닿는 순간에 맞춰 붙일 때). on 이 false 면 처음부터 true */
export function useCue(ms: number, on = true): boolean {
  const [hit, setHit] = useState(!on || ms <= 0)
  useEffect(() => {
    if (hit) return
    const t = setTimeout(() => setHit(true), ms)
    return () => clearTimeout(t)
  }, [hit, ms])
  return hit
}

/** 차례로 올라오기. kind: rise = 떠오름, pop = 통 튀어나옴 */
export function Rise({ on, at, kind = 'rise', className, children }: { on: boolean; at: number; kind?: 'rise' | 'pop'; className?: string; children: ReactNode }) {
  return (
    <div className={cn(on && (kind === 'pop' ? 'bt-pop' : 'bt-rise'), className)} style={on ? ({ '--at': at } as Vars) : undefined}>
      {children}
    </div>
  )
}

/** 주인공: 눌렸다 솟아 내려앉는다. was 를 주면 눌린 장면에서 was → children 으로 바뀐다 */
export function Hero({ on, at = 0, was, className, children }: { on: boolean; at?: number; was?: ReactNode; className?: string; children: ReactNode }) {
  if (!on) return <div className={className}>{children}</div>
  const st = { '--at': at } as Vars
  return (
    <div className={cn('bt-hero relative', className)} style={st}>
      {was && (
        <span aria-hidden className="bt-hero-was flex items-center justify-center" style={st}>
          {was}
        </span>
      )}
      <span className={cn('flex items-center justify-center', was && 'bt-hero-now')} style={st}>
        {children}
      </span>
    </div>
  )
}

/** 닿는 순간: 조각 n 개와 고리 하나. 자리가 있는(relative) 요소 안에 두면 그 가운데에서 터진다 */
export function Burst({ on, at, n = 8, dist = 86, color, ring = true, seed = 1 }: { on: boolean; at: number; n?: number; dist?: number; color?: string; ring?: boolean; seed?: number }) {
  const ps = useMemo(() => sparks(n, dist, seed), [n, dist, seed])
  if (!on) return null
  return (
    <span aria-hidden className="bt-sparks" style={{ '--at': at, ...(color ? { '--c': color } : {}) } as Vars}>
      {ring && <span className="bt-ring" />}
      {ps.map((p, i) => (
        <i key={i} style={{ '--a': `${p.a}deg`, '--x': `${p.x}px`, '--y': `${p.y}px`, '--t': `${p.t}ms`, ...(i % 3 === 1 ? { '--c': 'var(--primary)' } : {}) } as Vars} />
      ))}
    </span>
  )
}

/** 숫자(글) 바꾸기: at 에 from 이 위로 빠지고 to 가 튀어 올라온다. 화면 읽기에는 to 만 읽힌다 */
export function Swap({ on, at, from, to, className }: { on: boolean; at: number; from?: ReactNode; to: ReactNode; className?: string }) {
  if (!on) return <span className={className}>{to}</span>
  const st = { '--at': at } as Vars
  if (from === undefined || from === to)
    return (
      <span className={cn('bt-pulse inline-block', className)} style={st}>
        {to}
      </span>
    )
  return (
    <span className={cn('bt-swap', className)} style={st}>
      <span aria-hidden className="bt-swap-old">
        {from}
      </span>
      <span className="bt-swap-new">{to}</span>
    </span>
  )
}

/** 숫자가 at 부터 ms 동안 올라간다. 자리는 끝 숫자만큼 미리 잡는다 */
export function Count({ on, at, to, from = 0, ms = 520, format = String }: { on: boolean; at: number; to: number; from?: number; ms?: number; format?: (n: number) => string }) {
  const [v, setV] = useState(on ? from : to)
  useEffect(() => {
    if (!on || from === to) return setV(to)
    let raf = 0
    const wait = setTimeout(() => {
      const t0 = performance.now()
      const f = (t: number) => {
        const k = Math.min(1, (t - t0) / ms)
        setV(Math.round(from + (to - from) * (1 - (1 - k) ** 3)))
        if (k < 1) raf = requestAnimationFrame(f)
      }
      raf = requestAnimationFrame(f)
    }, at)
    return () => {
      clearTimeout(wait)
      cancelAnimationFrame(raf)
    }
  }, [on, at, to, from, ms])
  return (
    <span className="inline-grid tabular-nums">
      <span aria-hidden className="invisible col-start-1 row-start-1">
        {format(to)}
      </span>
      <span className="col-start-1 row-start-1">{format(v)}</span>
    </span>
  )
}

/** 둘레에 떠오르는 불씨 n 개 (세 번 돌고 멈춘다) */
export function Embers({ on, at, n = 6, seed = 3 }: { on: boolean; at: number; n?: number; seed?: number }) {
  if (!on) return null
  return (
    <span aria-hidden className="bt-embers" style={{ '--at': at } as Vars}>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{ '--l': `${Math.round(12 + ((i + seeded(seed, i) * 0.6) / n) * 76)}%`, '--s': `${3 + Math.round(seeded(seed, i + 9) * 3)}px`, '--t': `${Math.round(seeded(seed, i + 20) * 1800)}ms`, '--ms': `${1900 + Math.round(seeded(seed, i + 40) * 900)}ms`, '--sx': `${Math.round((seeded(seed, i + 50) - 0.5) * 18)}px` } as Vars} />
      ))}
    </span>
  )
}

/*
 * 「지난번에 본 값」 기억 (앱이 켜져 있는 동안만). 홈에 돌아왔을 때 공부하고 온 만큼만 움직이게 한다:
 * 값이 그대로면 가만히 있고, 처음 보는 값이면 처음부터 채우고, 늘었으면 지난 값에서 이어 간다.
 */
const seenVals = new Map<string, number>()
/** 지난번에 본 값 (처음이면 undefined). 화면이 뜰 때 한 번 읽고, 지금 값을 적어 둔다 */
export function useWas(k: string | undefined, value: number): number | undefined {
  const [was] = useState(() => (k ? seenVals.get(k) : undefined))
  useEffect(() => {
    if (k) seenVals.set(k, value)
  }, [k, value])
  return was
}
/** 시험과 견주기 화면에서 기억을 지운다 */
export const forgetSeen = () => seenVals.clear()

/** 지난번보다 늘었으면 숫자가 바뀌는 것을 보여 준다 (swap = 튀어 올라옴, count = 올라가며 셈). 그대로면 그냥 숫자 */
export function Fresh({ k, value, kind = 'swap', at = 380, format = String }: { k: string; value: number; kind?: 'swap' | 'count'; at?: number; format?: (n: number) => string }) {
  const on = useBeat()
  const was = useWas(k, value)
  if (!on || was === undefined || was >= value) return <>{format(value)}</>
  return kind === 'count' ? <Count on at={at} from={was} to={value} format={format} /> : <Swap on at={at} from={format(was)} to={format(value)} />
}
