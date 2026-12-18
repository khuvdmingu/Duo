import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { useBackGuard } from '@/lib/backKey'

export function TopBar({ title, onBack, right }: { title?: string; onBack?: () => void; right?: ReactNode }) {
  // 휴대폰 뒤로 키도 이 화면의 「뒤로」와 같게 (12/14 U1, src/lib/backKey.ts)
  useBackGuard(onBack)
  return (
    <header className="top-bar pt-safe flex min-h-14 items-center gap-2 px-2">
      {onBack ? (
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="뒤로">
          <ChevronLeft />
        </Button>
      ) : (
        <div className="w-2" />
      )}
      <h1 className="flex-1 truncate text-base font-semibold">{title}</h1>
      {right}
    </header>
  )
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
