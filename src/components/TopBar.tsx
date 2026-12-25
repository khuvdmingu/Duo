import { ChevronLeft } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { useBackGuard } from '@/lib/backKey'

export function TopBar({ title, onBack, right }: { title?: string; onBack?: () => void; right?: ReactNode }) {
  // 휴대폰 뒤로 키도 이 화면의 「뒤로」와 같게 (12/14 U1, src/lib/backKey.ts)
  useBackGuard(onBack)
  const h1 = useRef<HTMLHeadingElement>(null)
  useScreenTitle(title, h1)
  return (
    <header data-slot="top-bar" className="top-bar pt-safe flex min-h-14 items-center gap-2 px-2">
      {onBack ? (
        <Button variant="ghost" size="icon" data-slot-back="" className="max-w-[48px] shrink-0" onClick={onBack} aria-label="뒤로">
          <ChevronLeft />
        </Button>
      ) : (
        <div className="w-2" />
      )}
      {/* 제목이 길면 두 줄까지. 오른쪽 단추가 많아 자리가 48px 도 안 남으면(학습 화면, 글자 150%) 글자 조각 대신 비워 둔다. 화면 읽기에는 그대로 읽힌다 (12/23) */}
      <div data-slot="top-title" className="@container min-w-0 flex-1">
        <h1 ref={h1} tabIndex={-1} className="line-clamp-2 text-base leading-tight font-semibold break-keep outline-none @max-[48px]:opacity-0">{title}</h1>
      </div>
      {/* 오른쪽 단추 묶음: 기본 모양에서는 칸이 없는 것처럼(contents) 예전 그대로 놓이고, iOS 모양에서는 제목을 가운데 두려고 한 칸이 된다 (src/hig.css) */}
      <div data-slot="top-right" className="contents">{right}</div>
    </header>
  )
}

/**
 * 화면이 바뀌면 (12/19 접근성 A3) 그 화면 제목으로 초점을 옮기고 창 제목도 바꾼다.
 * 라우터 없이 screen 상태로 바꾸는 앱이라, 그냥 두면 화면 읽기 초점이 사라진 단추에 남아 새 화면을 알리지 않는다.
 * 제목이 처음 생길 때 한 번만 (학습 화면처럼 제목이 카드마다 바뀌어도 초점은 다시 안 옮긴다)
 */
export function useScreenTitle(title: string | undefined, ref: React.RefObject<HTMLElement | null>) {
  const done = useRef(false)
  useEffect(() => {
    if (title) document.title = `${title} - 발목 잡히지마!`
    if (done.current || !title) return
    done.current = true
    // 화면이 이미 답 칸에 autoFocus 를 줬으면 빼앗지 않는다 (Duet U1): 예전엔 제목으로 초점을 옮겨 키보드가 닫혔다
    // (단어 넣기, 오답 다시 풀기 첫 문제, 학습 첫 철자·듣기 카드). 입력 칸은 제 이름표를 읽어 주므로 화면 읽기에도 충분하다
    const active = document.activeElement
    if (active instanceof HTMLElement && active.matches('input, textarea, select, [contenteditable="true"]')) return
    ref.current?.focus({ preventScroll: true })
  }, [title, ref])
}

/** 남은 시간 막대. 마지막 40%는 경고색 */
export function TimerBar({ total, left }: { total: number; left: number }) {
  const r = Math.max(0, left / total)
  return (
    <div role="progressbar" aria-label="남은 시간" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(r * 100)} className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div
        className={r < 0.4 ? 'h-full bg-warning transition-[width] duration-100' : 'h-full bg-primary transition-[width] duration-100'}
        style={{ width: `${r * 100}%` }}
      />
    </div>
  )
}
