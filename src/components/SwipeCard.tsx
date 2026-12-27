import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Hourglass, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { buzz } from '@/lib/sfx'
import { feelSfx } from '@/lib/feelSfx'
import { MomentFx } from './MomentFx'
import { useFoldMoving } from '@/lib/fold'

/*
 * 넘기기 카드. 설정의 「넘기기 방식」에 따라 스와이프 또는 버튼으로 동작한다.
 * 방향 약속은 앱 전체에서 같다.
 *   오른쪽 → 안다 / 알았음      왼쪽 ← 모른다 / 몰랐음      위 ↑ 겨우 떠올림
 * 스와이프: 화면 폭의 28%를 넘게 밀거나 빠르게 튕기면 넘어가고, 아니면 제자리로.
 * 키보드(←, →, ↑)는 두 방식 모두에서 된다.
 */
export type SwipeDir = 'left' | 'right' | 'up'
/** slider 는 뜻 카드 채점에만 쓰고, 그 밖의 카드에서는 버튼처럼 동작한다 */
/** both = 버튼도 보이고 카드를 밀어서도 고른다 */
export type InputStyle = 'swipe' | 'buttons' | 'both' | 'slider'
type Tone = 'danger' | 'success' | 'secondary' | 'default' | 'outline'

interface Props {
  children: ReactNode
  onSwipe: (dir: SwipeDir) => void
  mode: InputStyle
  labels: { left: string; right: string; up?: string }
  tones?: { left?: Tone; right?: Tone; up?: Tone }
  /** false 면 넘길 수 없다 (예: 뜻을 보기 전) */
  enabled?: boolean
  /** 넘기기 전 단계의 버튼 (예: 뜻 보기) */
  pending?: { label: ReactNode; onClick: () => void }
  /** 카드를 톡 눌렀을 때 */
  onTap?: () => void
  /** 아래 조작 영역을 통째로 바꿀 때 (슬라이더 채점) */
  footer?: ReactNode
  /** 버튼 앞 아이콘 (기본: 왼쪽 ✕ · 위 모래시계 · 오른쪽 ✓) */
  icons?: { left?: ReactNode; right?: ReactNode; up?: ReactNode }
}

const DIST = 0.28
const FLING = 0.6 // px/ms
/** 이만큼(px) 넘게 움직여야 끌기로 본다. 카드 안 단추 위에서 시작하면 더 넉넉히 */
const SLOP = 10
const BTN_SLOP = 18

/** 카드 안 단추(발음 듣기 등)를 누른 것인가: 그러면 카드 누름(뒤집기)으로 치지 않는다. 앞면 발음 단추를 누르면 뜻까지 열리던 것 (12/22) */
const onButton = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('button, a, [role="button"]')

export function SwipeCard({ children, onSwipe, mode, labels, tones = {}, enabled = true, pending, onTap, footer, icons = {} }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number; t: number; btn: boolean } | null>(null)
  const [d, setD] = useState({ x: 0, y: 0 })
  const [flying, setFlying] = useState<SwipeDir | null>(null)
  // 밀기(제스처)는 스와이프·버튼+스와이프에서. 아래 단추 모양은 스와이프만 글자 단추, 나머지는 큰 버튼
  const swipe = mode === 'swipe' || mode === 'both'
  // 내용이 화면보다 긴 카드: 위아래 끌기는 스크롤에 양보한다
  // (겨우 떠올림은 끝까지 내린 뒤 한 번 더 위로 밀거나 아래 단추로 — 아래 pull)
  const [tall, setTall] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || !swipe) return
    const check = () => setTall(scrollsVertically(el))
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    for (const c of Array.from(el.children)) ro.observe(c)
    window.addEventListener('resize', check)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', check)
    }
  }, [swipe])
  const upGesture = !!labels.up && !tall

  // 답을 저장하지 못하면 카드가 그대로 남는다 (Study 의 Z1). 날아간 채로 두면 빈 화면에 단추도 안 눌려서 제자리로 되돌린다 (12/23)
  const back = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(back.current), [])
  const fly = (dir: SwipeDir) => {
    if (flying || !enabled) return
    if (dir === 'up' && !labels.up) return
    buzz(12)
    // 카드 넘기는 소리 (12/25): 들릴 듯 말 듯한 종이 소리. 소리 끄기를 따른다
    feelSfx.cue('turn')
    if (!swipe) return onSwipe(dir)
    setFlying(dir)
    setTimeout(() => onSwipe(dir), 180)
    back.current = setTimeout(() => {
      setFlying(null)
      setD({ x: 0, y: 0 })
    }, 1500)
  }
  // 단추가 새로 뜬 직후(0.3초)의 단추 누름은 무시한다 (12/14 S1): 앞 단추를 두 번 빠르게 누르면 둘째 누름이 같은 자리에 새로 뜬 단추로 들어가
  // 뜻도 안 보고 「맞았어요」가 됐다. 밀기 · 키보드는 그대로 받는다
  const armedAt = useRef(0)
  const hasFooter = !!footer
  useEffect(() => {
    armedAt.current = performance.now()
  }, [enabled, hasFooter])
  // 접거나 펴면 밀던 카드를 제자리로 (12/24): 카드 폭이 갑자기 바뀌어, 손을 떼는 순간 뜻하지 않은 쪽으로 넘어갔다
  const moving = useFoldMoving()
  useEffect(() => {
    if (!moving) return
    start.current = null
    setD({ x: 0, y: 0 })
    setPull(0)
  }, [moving])
  const armed = () => performance.now() - armedAt.current >= 300
  const tap = (dir: SwipeDir) => armed() && fly(dir)
  const flyRef = useRef(fly)
  flyRef.current = fly

  // 긴 카드의 겨우 떠올림 (12/7): 끝까지 내려간 뒤에도 손가락을 더 올리면 「겨우」로 넘긴다.
  // 스크롤은 브라우저가 맡으므로(touch-pan-y) 터치 이벤트로 잰다: 손가락이 올라간 거리 − 실제로 스크롤된 거리
  //   = 끝에 막혀서 더 민 거리. 스크롤 중 touchmove 가 띄엄띄엄 와도 손을 뗄 때 값은 정확하다
  const [pull, setPull] = useState(0)
  const pullAt = Math.min(110, (typeof window === 'undefined' ? 800 : window.innerHeight) * 0.14)
  useEffect(() => {
    const el = ref.current
    if (!el || !swipe || !tall || !labels.up) return
    const sc = scrollerOf(el)
    let s: { x: number; y: number; top: number } | null = null
    const amount = (t: Touch | undefined) => {
      if (!s || !t || sc.scrollTop + sc.clientHeight < sc.scrollHeight - 2) return 0
      const up = s.y - t.clientY - (sc.scrollTop - s.top)
      return up > 0 && up > Math.abs(t.clientX - s.x) * 1.5 ? up : 0
    }
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0]
      s = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY, top: sc.scrollTop } : null
    }
    const onMove = (e: TouchEvent) => {
      if (s) setPull(amount(e.touches[0]))
    }
    const onEnd = (e: TouchEvent) => {
      const p = amount(e.changedTouches[0])
      s = null
      setPull(0)
      if (p > pullAt) flyRef.current('up')
    }
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: true })
    el.addEventListener('touchend', onEnd, { passive: true })
    el.addEventListener('touchcancel', onEnd, { passive: true })
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
    }
  }, [swipe, tall, labels.up, pullAt])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if (e.key === 'ArrowRight') fly('right')
      if (e.key === 'ArrowLeft') fly('left')
      if (e.key === 'ArrowUp') fly('up')
      // 초점이 있는 단추(발음 듣기 등)는 그 단추만 눌린다 (12/28)
      if ((e.key === ' ' || e.key === 'Enter') && !enabled && !onButton(e.target)) pending?.onClick()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const w = ref.current?.offsetWidth ?? 360
  const h = ref.current?.offsetHeight ?? 480
  const pr = Math.max(0, Math.min(1, d.x / (w * DIST)))
  const pl = Math.max(0, Math.min(1, -d.x / (w * DIST)))
  const pu = upGesture
    ? Math.abs(d.y) > Math.abs(d.x) ? Math.max(0, Math.min(1, -d.y / (h * 0.22))) : 0
    : Math.min(1, pull / pullAt)

  const transform = flying
    ? flying === 'up'
      ? 'translate(0, -130%)'
      : `translate(${flying === 'right' ? 140 : -140}%, ${d.y}px) rotate(${flying === 'right' ? 18 : -18}deg)`
    : `translate(${d.x}px, ${upGesture ? Math.min(0, d.y) : -Math.min(pull, pullAt * 1.5) * 0.6}px) rotate(${d.x / 24}deg)`

  const handlers = swipe
    ? {
        onPointerDown: (e: React.PointerEvent) => {
          if (flying) return
          // 단추 위에서 시작했으면 더 많이 움직여야 카드를 끈다 (12/22)
          start.current = { x: e.clientX, y: e.clientY, t: performance.now(), btn: onButton(e.target) }
        },
        onPointerMove: (e: React.PointerEvent) => {
          if (!start.current || !enabled) return
          const dx = e.clientX - start.current.x
          const dy = e.clientY - start.current.y
          // 손가락이 조금 움직였을 때만 붙잡는다. 그냥 누르면 카드 안 버튼(해석·발음)이 눌리도록.
          // 붙잡으면 누름이 카드로 가 버려서, 6px 이면 엄지가 살짝 굴러도 발음 단추가 안 눌렸다 (12/22: 10px, 단추 위에선 18px)
          const held = !!ref.current?.hasPointerCapture?.(e.pointerId)
          if (!held && Math.hypot(dx, dy) <= (start.current.btn ? BTN_SLOP : SLOP)) return start.current.btn ? undefined : setD({ x: dx, y: dy })
          if (!held) ref.current?.setPointerCapture?.(e.pointerId)
          setD({ x: dx, y: dy })
        },
        onPointerUp: () => {
          if (!start.current) return
          const dt = Math.max(1, performance.now() - start.current.t)
          const moved = Math.hypot(d.x, d.y)
          const vx = d.x / dt
          const vy = d.y / dt
          const btn = start.current.btn
          start.current = null
          if (moved <= SLOP) {
            setD({ x: 0, y: 0 })
            return btn ? undefined : onTap?.()
          }
          if (upGesture && -d.y > h * 0.22 && Math.abs(d.y) > Math.abs(d.x)) return fly('up')
          if (d.x > w * DIST || (vx > FLING && d.x > 30)) return fly('right')
          if (-d.x > w * DIST || (-vx > FLING && d.x < -30)) return fly('left')
          if (upGesture && -vy > FLING && d.y < -30) return fly('up')
          setD({ x: 0, y: 0 })
        },
        onPointerCancel: () => {
          start.current = null
          setD({ x: 0, y: 0 })
        },
      }
    : { onClick: (e: React.MouseEvent) => (onButton(e.target) ? undefined : onTap?.()) }

  return (
    <div className="flex flex-1 flex-col">
      {/* 옆으로 날아가는 카드를 화면 끝에서 자른다: 안 자르면 넘길 때마다 화면 너비가 360 → 1131 로 늘어 홈 친구와 채팅이 옆으로 튀었다 (12/23) */}
      <div className="relative flex flex-1 overflow-x-clip px-4 pt-2">
        <div
          ref={ref}
          data-swipe={swipe || undefined}
          role="group"
          aria-label={`오른쪽: ${labels.right}, 왼쪽: ${labels.left}${labels.up ? `, 위: ${labels.up}` : ''}`}
          className={cn(
            'card-in relative flex flex-1 select-none flex-col overflow-hidden rounded-2xl border bg-card shadow-[0_8px_32px_rgba(0,0,0,0.35)]',
            // 카드 위에서도 위아래로 스크롤되게: 위로 밀기(겨우)를 쓰는 짧은 카드만 손가락 끌기를 다 막는다
            // (12/7 새 단어 카드·뜻이 긴 뜻 카드에서 아래로 스크롤이 안 되던 문제)
            swipe && (enabled && upGesture ? 'touch-none' : 'touch-pan-y'),
          )}
          style={
            swipe
              ? { transform, transition: start.current || reducedMotion() ? 'none' : 'transform 220ms cubic-bezier(.2,.8,.2,1)' }
              : undefined
          }
          {...handlers}
        >
          {children}
          {/* 새 카드가 나오면 윤기가 한 번 지나간다 (12/25). 카드가 overflow-hidden 이라 밖으로 넘치지 않는다 */}
          <MomentFx kind="turn" />
          {swipe && (
            <>
              <Stamp show={pr} className="left-4 border-success text-success">{labels.right}</Stamp>
              <Stamp show={pl} className="right-4 border-danger text-danger">{labels.left}</Stamp>
              {/* 긴 카드는 끝까지 내린 뒤 당기므로 도장도 카드 아래쪽에 */}
              {labels.up && (
                <Stamp show={pu} className={cn('left-1/2 -translate-x-1/2 border-warning text-warning', tall && 'top-auto bottom-6')}>
                  {labels.up}
                </Stamp>
              )}
            </>
          )}
        </div>
      </div>

      <div className="action-bar">
        {footer ? (
          footer
        ) : !enabled && pending ? (
          <Button size="lg" className="w-full" onClick={() => armed() && pending.onClick()}>
            {pending.label}
          </Button>
        ) : mode === 'swipe' ? (
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <HintButton onClick={() => tap('left')}>← {labels.left}</HintButton>
            {labels.up && <HintButton onClick={() => tap('up')}>↑ {labels.up}</HintButton>}
            <HintButton onClick={() => tap('right')}>{labels.right} →</HintButton>
          </div>
        ) : (
          // 버튼형: 오른손 한 손으로 쓰기 좋게 오른쪽 아래에 세로로 쌓는다.
          // 엄지가 가장 쉽게 닿는 맨 아래가 「안다/알았음」, 위로 갈수록 「겨우」「모른다」
          // 세 버튼 모두 같은 높이(56px)·같은 폭, 앞에 아이콘
          // 12/7: 내용을 덜 가리게 단추 높이 48·간격 8·폭 176 으로 줄임
          <div className="flex flex-col items-end gap-2">
            <Button variant={tones.left ?? 'danger'} size="lg" className="h-12 w-44 justify-start text-base" onClick={() => tap('left')}>
              {icons.left ?? <X />}
              {labels.left}
            </Button>
            {labels.up && (
              <Button variant={tones.up ?? 'secondary'} size="lg" className="h-12 w-44 justify-start text-base" onClick={() => tap('up')}>
                {icons.up ?? <Hourglass />}
                {labels.up}
              </Button>
            )}
            <Button variant={tones.right ?? 'success'} size="lg" className="h-12 w-44 justify-start text-base" onClick={() => tap('right')}>
              {icons.right ?? <Check />}
              {labels.right}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

/** 카드가 들어 있는 화면(또는 그 위 스크롤 상자)이 위아래로 스크롤될 만큼 긴가 */
function scrollsVertically(el: HTMLElement): boolean {
  const sc = scrollerOf(el)
  return sc.scrollHeight > sc.clientHeight + 2
}

/** 카드를 위아래로 움직이는 스크롤 상자 (없으면 문서) */
function scrollerOf(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 2) return p
  }
  return (document.scrollingElement ?? document.documentElement) as HTMLElement
}

function Stamp({ show, className, children }: { show: number; className: string; children: ReactNode }) {
  return (
    <span
      aria-hidden
      className={cn('pointer-events-none absolute top-5 rounded-md border-2 bg-card/80 px-3 py-1 text-lg font-bold', className)}
      style={{ opacity: show }}
    >
      {children}
    </span>
  )
}

/** 움직임 줄이기 (Duet U14): 날아가는 카드(18° 돌며 220ms)도 바로 */
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function HintButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button className="min-h-11 rounded-md px-3 py-2 active:bg-muted" onClick={onClick}>
      {children}
    </button>
  )
}
