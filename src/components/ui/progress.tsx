import type { CSSProperties } from 'react'
import '@/components/beat/beat.css'
import { useBeat, useWas } from '@/components/beat/Beat'
import { cn } from '@/lib/utils'

interface ProgressProps {
  value: number // 0~1
  /** 화면 읽기 기능이 말할 이름. 바로 옆 글이 같은 숫자를 말하면 null: 두 번 읽지 않게 막대를 감춘다 (12/28) */
  label: string | null
  className?: string
  barClassName?: string
  /**
   * 화면이 뜰 때 막대가 차오른다 (12/27). 숫자는 시작 시각(ms).
   * seen 을 같이 주면 지난번에 본 값에서 이어서 차고, 값이 그대로면 움직이지 않는다 (홈처럼 자주 돌아오는 화면).
   * 카드마다 다시 그려지는 진행 막대에는 주지 않는다.
   */
  grow?: number | boolean
  seen?: string
}

export function Progress({ value, label, className, barClassName, grow, seen }: ProgressProps) {
  const v = Math.max(0, Math.min(1, value))
  const pct = v * 100
  const on = useBeat() && grow !== undefined && grow !== false
  const was = useWas(on ? seen : undefined, v)
  // 지난 값이 없으면 0 에서, 있으면 거기서부터. 줄었거나 그대로면 가만히 둔다
  const from = was === undefined ? 0 : v > 0 ? was / v : 1
  const move = on && v > 0 && from < 0.995
  return (
    <div
      role="progressbar"
      aria-label={label ?? undefined}
      aria-hidden={label === null || undefined}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-muted', className)}
    >
      <div
        className={cn('h-full rounded-full bg-primary transition-[width]', move && 'bt-fill', barClassName)}
        style={{ width: `${pct}%`, ...(move ? ({ '--at': grow === true ? 0 : grow, '--from': +from.toFixed(3) } as CSSProperties) : {}) }}
      />
    </div>
  )
}
