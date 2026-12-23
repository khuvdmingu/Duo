import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { buzz } from '@/lib/sfx'

/**
 * 돌려서 고르는 바퀴 (12/23, 시각 고르기). 다섯 줄이 보이고 가운데 줄이 고른 값.
 * 손가락으로 돌리거나, 보이는 값을 누르거나, 화살표 키로 옮긴다. 줄 높이가 rem 이라 글자 크기를 따라 커진다.
 * 가운데 띠는 여러 바퀴에 걸쳐 하나로 그리므로 부르는 쪽이 놓는다 (WheelRow)
 */
export function Wheel({ label, items, index, onChange, className }: { label: string; items: string[]; index: number; onChange: (i: number) => void; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const at = useRef(index)
  const id = useId()
  const rowH = () => (box.current?.firstElementChild as HTMLElement | null)?.offsetHeight || 44
  const go = (i: number, smooth = true) => {
    const n = Math.max(0, Math.min(items.length - 1, i))
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    box.current?.scrollTo({ top: n * rowH(), behavior: smooth && !calm ? 'smooth' : 'instant' })
  }
  // 열릴 때는 지금 값 자리에서 시작
  useLayoutEffect(() => go(at.current, false), []) // eslint-disable-line react-hooks/exhaustive-deps
  // 밖에서 값이 바뀌면 따라간다 (돌려서 바뀐 값이면 이미 그 자리)
  useEffect(() => {
    if (index === at.current) return
    at.current = index
    go(index)
  }, [index]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div
      ref={box}
      role="listbox"
      aria-label={label}
      aria-activedescendant={`${id}-${index}`}
      tabIndex={0}
      data-nodrag
      className={cn(
        'relative h-[13.75rem] snap-y snap-mandatory overflow-y-auto overscroll-contain py-[5.5rem] outline-none [scrollbar-width:none] focus-visible:rounded-md focus-visible:ring-2 focus-visible:ring-ring',
        '[mask-image:linear-gradient(to_bottom,transparent,#000_38%,#000_62%,transparent)]',
        className,
      )}
      onScroll={(e) => {
        const i = Math.max(0, Math.min(items.length - 1, Math.round(e.currentTarget.scrollTop / rowH())))
        if (i === at.current) return
        at.current = i
        buzz(6)
        onChange(i)
      }}
      onKeyDown={(e) => {
        const moves: Record<string, number> = { ArrowUp: at.current - 1, ArrowDown: at.current + 1, Home: 0, End: items.length - 1 }
        const to = moves[e.key]
        if (to === undefined) return
        e.preventDefault()
        go(to, false)
      }}
    >
      {items.map((t, i) => (
        <div
          key={t}
          id={`${id}-${i}`}
          role="option"
          aria-selected={i === index}
          onClick={() => go(i)}
          className={cn('flex h-11 cursor-pointer snap-center items-center justify-center tabular-nums transition-colors select-none', i === index ? 'text-title2 font-bold text-foreground' : 'text-big text-muted-foreground')}
        >
          {t}
        </div>
      ))}
    </div>
  )
}

/** 바퀴들을 나란히 놓고 가운데 띠를 하나로 깐다 */
export function WheelRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex justify-center gap-2">
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-12 -translate-y-1/2 rounded-md bg-secondary" />
      {children}
    </div>
  )
}
