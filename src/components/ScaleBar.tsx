import { useRef, useState } from 'react'
import { cn } from '@/lib/utils'

/*
 * 양쪽 눈금 한 줄 (12/23): 노모그램(계산 도표)의 양쪽 눈금처럼 줄 위쪽과 아래쪽에 서로 다른 값을 적고, 손잡이를 끌어 한쪽 값으로 다른 쪽 값을 읽는다.
 * 「하루 시간을 바꾸면」(features/stats/MinuteScale.tsx)과 「떠올릴 확률」(components/RecallScale.tsx)이 같이 쓴다.
 * - 누르는 곳은 보이지 않는 range 막대(키보드 · 화면 읽기 그대로), 보이는 것은 그 밑에 직접 그린다.
 *   range 의 손잡이 폭을 1.75rem 으로 정해 두고 막대를 양옆으로 그 절반씩 넓혀서, 손잡이 가운데가 눈금의 0%~100% 를 그대로 오간다.
 *   그래서 이 눈금을 담는 쪽은 양옆에 0.875rem(mx-3.5)을 비워 둔 채로 쓴다 (여기서 준다).
 * - 위쪽 값은 0 부터 max 까지 고른 간격이다. 아래쪽 글 자리는 부르는 쪽이 정한다 (고르지 않아도 된다).
 * - touch-pan-y: 줄을 잡은 채 세로로 굴리면 화면이 굴러간다. 그때 값은 손대기 전으로 돌아간다 (ui/slider.tsx 와 같게).
 */
export interface ScaleTick {
  /** 자리 (0 = 왼쪽 끝, 1 = 오른쪽 끝) */
  x: number
  label: string
}

export type ScaleMarkKind = 'ring' | 'diamond' | 'hollow'

export interface ScaleMark {
  x: number
  kind: ScaleMarkKind
}

// 테두리는 border 가 아니라 ring(그림자)으로 그린다: index.css 의 `* { border-color }` 가 레이어 밖이라 border-foreground 같은 색 클래스를 이긴다 (12/23 에 확인)
const MARK: Record<ScaleMarkKind, string> = {
  ring: 'size-3 rounded-full bg-card ring-2 ring-foreground ring-inset',
  diamond: 'size-2.5 rotate-45 bg-success',
  hollow: 'size-2.5 rotate-45 bg-card ring-2 ring-success ring-inset',
}

/** 줄 위의 표시와 같은 모양 (단추 안에 넣는다) */
export function ScaleMarkIcon({ kind }: { kind: ScaleMarkKind }) {
  return <span className={cn('shrink-0', MARK[kind])} aria-hidden="true" />
}

/**
 * 눈금 글이 서로 안 붙게 벌릴 자리 간격 (눈금 길이에 대한 비율). 앱 글자 크기(설정 「글자, 보기」)는 html 글자 크기로 걸린다:
 * 100% 면 눈금 길이의 10.5%, 150% 면 16% (폭 360 기준)
 */
export function useScaleGap(): number {
  const [gap] = useState(() => Math.min(0.2, Math.max(0.105, (0.105 * parseFloat(getComputedStyle(document.documentElement).fontSize)) / 16)))
  return gap
}

/** 글이 세 자리 수면(120분, 180일) 자리 간격을 그만큼 더 벌린다. 두 자리까지는 그대로 */
export const labelGap = (gap: number, maxLabel: number) => (gap * Math.max(3, String(Math.round(maxLabel)).length + 1)) / 3

const pos = (x: number) => `${Math.min(1, Math.max(0, x)) * 100}%`

export function ScaleBar({
  value,
  max,
  step = 1,
  onChange,
  label,
  valueText,
  top,
  bottom,
  marks = [],
}: {
  value: number
  max: number
  step?: number
  onChange: (v: number) => void
  /** 화면 읽기가 읽는 막대 이름과 지금 값 */
  label: string
  valueText: string
  top: ScaleTick[]
  bottom: ScaleTick[]
  marks?: ScaleMark[]
}) {
  const from = useRef(value)
  const at = pos(max > 0 ? value / max : 0)
  return (
    <div className="relative mx-3.5 mt-1">
      {/* 위쪽 눈금 */}
      <div className="relative h-5" aria-hidden="true">
        {top.map((t) => (
          <span key={t.x} className="absolute bottom-0 -translate-x-1/2 text-cap leading-5 whitespace-nowrap text-muted-foreground tabular-nums" style={{ left: pos(t.x) }}>
            {t.label}
          </span>
        ))}
      </div>
      <div className="relative h-11">
        <input
          type="range"
          min={0}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerDown={() => {
            from.current = value
          }}
          onPointerCancel={() => onChange(from.current)}
          aria-label={label}
          aria-valuetext={valueText}
          className="peer absolute inset-y-0 -left-3.5 z-10 m-0 h-full w-[calc(100%+1.75rem)] cursor-pointer touch-pan-y appearance-none bg-transparent opacity-0 [&::-moz-range-thumb]:size-7 [&::-moz-range-thumb]:border-0 [&::-webkit-slider-thumb]:size-7 [&::-webkit-slider-thumb]:appearance-none"
        />
        {/* 가운데 줄과 눈금 금 */}
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-muted-foreground/50" />
        {top.map((t) => (
          <div key={`t${t.x}`} className="pointer-events-none absolute bottom-1/2 h-2 w-px -translate-x-1/2 bg-muted-foreground/70" style={{ left: pos(t.x) }} />
        ))}
        {bottom.map((t) => (
          <div key={`b${t.x}`} className="pointer-events-none absolute top-1/2 h-2 w-px -translate-x-1/2 bg-muted-foreground/70" style={{ left: pos(t.x) }} />
        ))}
        {marks.map((m, i) => (
          <div key={i} className={cn('pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2', MARK[m.kind])} style={{ left: pos(m.x) }} />
        ))}
        {/* 읽는 선과 손잡이 */}
        <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-primary/70" style={{ left: at }} />
        <div
          className="pointer-events-none absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary shadow-md peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
          style={{ left: at }}
        />
      </div>
      {/* 아래쪽 눈금 (자리가 고르지 않을 수 있다) */}
      <div className="relative h-5" aria-hidden="true">
        {bottom.map((t) => (
          <span key={t.x} className="absolute top-0 -translate-x-1/2 text-cap leading-5 whitespace-nowrap text-muted-foreground tabular-nums" style={{ left: pos(t.x) }}>
            {t.label}
          </span>
        ))}
      </div>
    </div>
  )
}
