import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { sfx } from '@/lib/sfx'

/*
 * 실험실 「진행 막대 미리 칠하기」(12/8). 근거: 리서치-2026-12-08.md 1차 2번.
 * - 앞당긴 진행(endowed progress, Nunes & Drèze 2006): 몸풀기 두 칸을 칠한 채 시작하면 끝까지 갈 확률이 오른다
 * - 목표 기울기(goal gradient, Kivetz 2006): 끝이 가까울수록 빨라지니, 5장마다 마디로 「작은 끝」을 자주 만든다
 */
export const HEAD_START = 2

/** 한 판 진행 막대: done = 푼 카드(새 단어 훑기 포함), total = 이번 판 전체 */
export function LabProgress({ done, total }: { done: number; total: number }) {
  const step = total > 60 ? 10 : 5
  const all = Math.max(1, total + HEAD_START)
  const filled = Math.min(1, (done + HEAD_START) / all)
  const marks = Array.from({ length: Math.floor(total / step) }, (_, i) => (i + 1) * step).filter((m) => m < total)
  const prev = useRef(done)
  const [pop, setPop] = useState<number | null>(null)
  useEffect(() => {
    // 마디를 막 넘었을 때만 (되돌리기로 줄면 소리 없음)
    if (done > prev.current && Math.floor(done / step) > Math.floor(prev.current / step) && done < total) {
      const m = Math.floor(done / step) * step
      const t = setTimeout(() => {
        sfx.milestone()
        setPop(m)
      }, 260)
      prev.current = done
      return () => clearTimeout(t)
    }
    prev.current = done
  }, [done, step, total])
  const next = marks.find((m) => m > done)
  return (
    <div className="flex flex-col gap-1" data-coach="progress-bar">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(filled * 100)}
        className="relative h-2.5 w-full rounded-full bg-muted"
      >
        {/* 몸풀기 두 칸: 처음부터 칠해 둔 부분 (빗금) */}
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-primary/45"
          style={{ width: `${(HEAD_START / all) * 100}%`, backgroundImage: 'repeating-linear-gradient(135deg, transparent 0 3px, rgb(255 255 255 / 0.35) 3px 5px)' }}
        />
        <div className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-500" style={{ width: `${filled * 100}%` }} />
        {marks.map((m) => {
          const passed = done >= m
          return (
            <span
              key={`${m}-${pop === m ? 'p' : ''}`}
              aria-hidden
              className={cn(
                'absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background',
                passed ? 'bg-warning' : 'bg-muted-foreground/30',
                pop === m && 'animate-[pop_600ms_ease-out]',
              )}
              style={{ left: `${((m + HEAD_START) / all) * 100}%` }}
            />
          )
        })}
      </div>
      <p className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
        <span>{done === 0 ? '몸풀기 2칸은 이미 채웠어요' : pop !== null && done - pop < 2 ? `🎵 ${pop}장 마디!` : ' '}</span>
        <span>{next ? `다음 마디까지 ${next - done}장` : done < total ? `끝까지 ${total - done}장` : ''}</span>
      </p>
    </div>
  )
}
