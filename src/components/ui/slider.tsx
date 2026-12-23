import * as React from 'react'
import { cn } from '@/lib/utils'

/** 값을 되돌리고 onChange 도 부르게 (리액트가 값을 바꾼 것으로 알아듣게 원래 setter 로 넣는다) */
function putBack(el: HTMLInputElement, v: number) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, String(v))
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

/**
 * 밀어서 고르는 막대 (12/23). 브라우저 기본 막대(얇은 줄, 기기마다 다른 손잡이) 대신 화면마다 이것을 쓴다.
 * 속은 input[type=range] 그대로라 화살표 키와 화면 읽기가 된다. 모양은 index.css 의 .ui-slider.
 * 막대 위에서 시작한 손짓이 화면 스크롤이 되면(pointercancel) 손대기 전 값으로 돌아간다: 설정을 훑어 내리다 소리 크기가 바뀌던 것.
 * track: 막대 색을 통째로 바꿀 때 (채점 막대의 네 구간). 안 주면 고른 데까지 강조색
 */
export function Slider({
  value,
  min = 0,
  max = 100,
  track,
  className,
  style,
  onPointerDown,
  onPointerCancel,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'min' | 'max'> & { value: number; min?: number; max?: number; track?: string }) {
  const from = React.useRef(value)
  const p = max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0
  return (
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      className={cn('ui-slider', className)}
      style={{ '--p': p.toFixed(4), ...(track ? { '--track': track } : {}), ...style } as React.CSSProperties}
      onPointerDown={(e) => {
        from.current = value
        onPointerDown?.(e)
      }}
      onPointerCancel={(e) => {
        putBack(e.currentTarget, from.current)
        onPointerCancel?.(e)
      }}
      {...props}
    />
  )
}
