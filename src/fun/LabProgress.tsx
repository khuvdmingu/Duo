import { useEffect, useRef, useState } from 'react'
import { sfx } from '@/lib/sfx'

/*
 * 실험실 「진행 막대 미리 칠하기」(12/8). 근거: 리서치-2026-12-08.md 1차 2번.
 * - 앞당긴 진행(endowed progress, Nunes & Drèze 2006): 몸풀기 두 칸을 칠한 채 시작하면 끝까지 갈 확률이 오른다
 * - 목표 기울기(goal gradient, Kivetz 2006): 끝이 가까울수록 빨라지니, 5장마다 마디로 「작은 끝」을 자주 만든다
 *
 * 12/19 다시 그림 (사용자 「상단 바 점이 너무 못생겼다, 유려하게」): 마디마다 놓던 동그란 점을 뺐다.
 * 카드가 300장이면 점이 60개라 빽빽하고 오른쪽 끝 점이 잘렸다. 이제 한 줄 막대에 얇은 홈을 파서 칸을 나누고
 * (칸이 12개를 넘으면 다음 마디 하나에만 홈), 마디를 넘으면 지나온 칸이 한 번 반짝인다.
 * 움직임은 emil-design-eng 기준: 막대가 늘 때 ease-out(0.23, 1, 0.32, 1) 300ms, transition 은 width 만.
 */
export const HEAD_START = 2
/** 홈을 다 보여 줄 마디 수 상한 (넘으면 다음 마디만) */
const MAX_NOTCHES = 12
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'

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
  const notches = marks.length > MAX_NOTCHES ? marks.filter((m) => m === next) : marks
  const at = (m: number) => ((m + HEAD_START) / all) * 100
  // 막 넘은 마디: 그 앞 칸(앞 마디 ~ 이 마디)을 한 번 밝힌다
  const flashFrom = pop !== null ? (pop - step > 0 ? at(pop - step) : 0) : 0
  return (
    <div className="flex flex-col gap-1.5" data-coach="progress-bar">
      <div
        role="progressbar"
        aria-label="이번 판 진행"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(filled * 100)}
        className="relative h-2 w-full overflow-hidden rounded-full bg-muted"
      >
        {/* 지금 채우는 칸(지금 자리 ~ 다음 마디): 옅게 물들여 가까운 목표가 보이게 (칸이 많아 홈이 하나뿐일 때도) */}
        {next && <div className="absolute inset-y-0 bg-primary/15" style={{ left: `${filled * 100}%`, width: `${Math.max(0, at(next) - filled * 100)}%` }} />}
        {/* 몸풀기 두 칸: 처음부터 칠해 둔 부분 (옅은 색) */}
        <div className="absolute inset-y-0 left-0 bg-primary/35" style={{ width: `${(HEAD_START / all) * 100}%` }} />
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-primary/70 to-primary"
          style={{ width: `${filled * 100}%`, transition: `width 300ms ${EASE_OUT}` }}
        />
        {pop !== null && (
          <div
            key={pop}
            aria-hidden
            className="lab-seg-flash absolute inset-y-0 bg-white"
            style={{ left: `${flashFrom}%`, width: `${at(pop) - flashFrom}%` }}
          />
        )}
        {/* 마디 홈: 바탕색 얇은 틈 (점 대신) */}
        {notches.map((m) => (
          <span key={m} aria-hidden className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-background" style={{ left: `${at(m)}%` }} />
        ))}
      </div>
      <p className="flex justify-between text-cap text-muted-foreground tabular-nums">
        <span>{done === 0 ? '몸풀기 2칸은 이미 채웠어요' : pop !== null && done - pop < 2 ? `🎵 ${pop}장 마디!` : ' '}</span>
        <span>{next ? `다음 마디까지 ${next - done}장` : done < total ? `끝까지 ${total - done}장` : ''}</span>
      </p>
    </div>
  )
}
