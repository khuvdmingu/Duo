import { useState, type CSSProperties, type ReactNode } from 'react'
import '@/components/beat/beat.css'
import { useBeat } from '@/components/beat/Beat'
import { cn } from '@/lib/utils'

/*
 * 단일 계열 막대 차트 (HTML). 계열이 하나라 범례 없이 제목이 이름을 대신한다.
 * - 막대: 강조색 한 가지, 위쪽만 4px 둥글게, 막대 사이 2px 간격
 * - 눌러서(또는 마우스를 올려) 고른 막대의 세부 수치를 차트 위 한 줄에 보여 준다
 * - 축·눈금은 옅게, 최댓값만 표시
 */
export interface Bar {
  label: string
  value: number
  detail: ReactNode
}

export function BarChart({
  bars,
  height = 112,
  tickEvery = 1,
  defaultIndex,
  unit = '',
}: {
  bars: Bar[]
  height?: number
  tickEvery?: number
  defaultIndex?: number
  unit?: string
}) {
  const [sel, setSel] = useState(defaultIndex ?? bars.length - 1)
  // 화면이 뜰 때 막대가 왼쪽부터 차례로 자란다 (12/27). 많아도 전체가 0.5초를 넘지 않게
  const grow = useBeat()
  const step = Math.min(1, 18 / Math.max(1, bars.length))
  const max = Math.max(1, ...bars.map((b) => b.value))
  const cur = bars[sel]
  // 글자를 크게(130% 이상) 하면 날짜 이름을 하나 건너 하나만: 일곱 개가 다 못 들어가 화면이 옆으로 밀렸다 (12/23)
  const big = typeof document !== 'undefined' && parseFloat(getComputedStyle(document.documentElement).fontSize) >= 20
  const every = big && tickEvery === 1 && bars.length > 5 ? 2 : tickEvery

  return (
    <div className="flex flex-col gap-2">
      <div className="min-h-10 text-sm leading-snug" aria-live="polite">
        {cur && (
          <>
            <span className="font-semibold">{cur.label}</span> <span className="text-muted-foreground">{cur.detail}</span>
          </>
        )}
      </div>
      <div className="relative mt-3" style={{ height }}>
        {/* 최댓값은 점선 위에: 첫 막대가 가장 길면 막대에 겹쳐 안 읽혔다 (12/28) */}
        <span className="absolute bottom-[calc(100%-0.25rem)] left-0 text-cap leading-none tabular-nums text-muted-foreground">
          {max}
          {unit}
        </span>
        <div className="absolute inset-x-0 top-1.5 border-t border-dashed border-border" />
        <div className="absolute inset-x-0 bottom-0 border-t border-muted-foreground/40" />
        <div className="absolute inset-0 flex items-end gap-0.5 pt-1.5" role="list">
          {bars.map((b, i) => (
            <div key={b.label + i} role="listitem" className="h-full flex-1">
              <button
                aria-label={`${b.label} ${b.value}${unit}`}
                aria-pressed={i === sel}
                onClick={() => setSel(i)}
                onMouseEnter={() => setSel(i)}
                className="group relative flex h-full w-full items-end"
              >
                <span
                  className={cn(
                    'w-full rounded-t-[4px] transition-colors',
                    grow && 'bt-grow',
                    i === sel ? 'bg-primary' : 'bg-primary/55 group-hover:bg-primary/80',
                  )}
                  style={{ height: `${(b.value / max) * 100}%`, minHeight: b.value > 0 ? 2 : 0, ...(grow ? ({ '--i': +(i * step).toFixed(2), '--at': 120 } as CSSProperties) : {}) }}
                />
              </button>
            </div>
          ))}
        </div>
      </div>
      <div className="flex gap-0.5">
        {bars.map((b, i) => (
          <span key={b.label + i} className="flex min-w-0 flex-1 justify-center text-cap whitespace-nowrap text-muted-foreground">
            {i % every === 0 ? b.label : ''}
          </span>
        ))}
      </div>
    </div>
  )
}
