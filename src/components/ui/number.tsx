import { useEffect, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

/** 다음 눈금으로: 117 에서 5씩이면 위로 120, 아래로 115 */
export const stepTo = (v: number, dir: 1 | -1, step: number, min: number, max: number) =>
  Math.max(min, Math.min(max, dir > 0 ? Math.floor(v / step) * step + step : Math.ceil(v / step) * step - step))

/**
 * 숫자 칸 (12/23): 양옆 단추로 올리고 내리고, 가운데를 누르면 직접 적는다. 단추를 누르고 있으면 계속 바뀐다.
 * 적는 동안에는 범위 안의 값만 바로 알리고, 칸을 벗어나면 범위로 맞춘다 (예전엔 「1」만 적은 순간 목표가 1점이 됐다).
 */
export function NumberField({
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  label,
  big = false,
  className,
}: {
  value: number
  onChange: (n: number) => void
  min: number
  max: number
  step?: number
  /** 숫자 뒤 작은 글: 점, 개 */
  unit?: string
  label: string
  /** 창의 주인공일 때 큰 숫자로 */
  big?: boolean
  className?: string
}) {
  // 적는 중인 글. null 이면 value 를 그대로 보여 준다
  const [text, setText] = useState<string | null>(null)
  const now = useRef({ value, onChange })
  now.current = { value, onChange }
  const timer = useRef(0)
  const held = useRef(false)
  const stop = () => {
    window.clearTimeout(timer.current)
    timer.current = 0
  }
  useEffect(() => stop, [])
  const bump = (dir: 1 | -1) => {
    setText(null)
    const cur = now.current
    const n = stepTo(cur.value, dir, step, min, max)
    if (n === cur.value) {
      stop()
      return false
    }
    cur.value = n
    cur.onChange(n)
    return true
  }
  const hold = (dir: 1 | -1) => {
    stop()
    held.current = false
    const again = () => {
      held.current = true
      // 끝에 닿으면 거기서 멈춘다: 그 순간 단추가 꺼져서(disabled) 손을 떼는 것이 전달되지 않아도 타이머가 남지 않게 (12/24 QA)
      if (!bump(dir)) return
      timer.current = window.setTimeout(again, 90)
    }
    timer.current = window.setTimeout(again, 450)
  }
  const type = (s: string) => {
    const t = s.replace(/\D/g, '').slice(0, String(max).length)
    setText(t)
    if (t !== '' && +t >= min && +t <= max) onChange(+t)
  }
  const leave = () => {
    if (text !== null && text !== '') onChange(Math.max(min, Math.min(max, +text)))
    setText(null)
  }
  const shown = text ?? String(value)
  const btn = (dir: 1 | -1) => (
    <button
      type="button"
      aria-label={`${label} ${dir > 0 ? '올리기' : '내리기'}`}
      disabled={dir > 0 ? value >= max : value <= min}
      className={cn('grid shrink-0 touch-manipulation place-items-center rounded-full text-foreground select-none active:bg-muted disabled:opacity-30', big ? 'size-14 border bg-card' : 'size-12')}
      onPointerDown={(e) => e.button === 0 && hold(dir)}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      // 누르고 있어서 이미 바뀌었으면 손을 뗄 때 한 번 더 바꾸지 않는다
      onClick={() => (held.current ? (held.current = false) : bump(dir))}
    >
      {dir > 0 ? <Plus className="size-5" aria-hidden /> : <Minus className="size-5" aria-hidden />}
    </button>
  )
  return (
    <div className={cn('flex min-w-0 items-center', !big && 'rounded-md border border-input bg-card focus-within:ring-2 focus-within:ring-ring', className)}>
      {btn(-1)}
      {/* 칸 어디를 눌러도 숫자를 고친다: 글자 높이(32px)만큼만 눌리던 것을 칸 전체로 (12/27) */}
      <label className={cn('flex min-h-11 min-w-0 flex-1 cursor-text flex-wrap content-center items-baseline justify-center gap-1 py-1', big ? 'text-5xl leading-none font-bold' : 'text-md font-semibold')}>
        <input
          type="text"
          inputMode="numeric"
          enterKeyHint="done"
          autoComplete="off"
          role="spinbutton"
          aria-label={label}
          aria-valuenow={value}
          aria-valuemin={min}
          aria-valuemax={max}
          value={shown}
          style={{ width: `${Math.max(1, shown.length) + 0.4}ch` }}
          className="min-w-0 bg-transparent text-center tabular-nums outline-none"
          onFocus={(e) => e.target.select()}
          onChange={(e) => type(e.target.value)}
          onBlur={leave}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              bump(e.key === 'ArrowUp' ? 1 : -1)
            }
          }}
        />
        {unit && <span className={cn('shrink-0 font-normal text-muted-foreground', big ? 'text-big' : 'text-meta')}>{unit}</span>}
      </label>
      {btn(1)}
    </div>
  )
}
