import { useRef, type ReactNode } from 'react'
import { ChevronRight, Settings as SettingsIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Emoji } from '@/components/Emoji'
import { useScreenTitle } from '@/components/TopBar'
import { NAV_SPACE } from '@/components/NavBar'
import { cn } from '@/lib/utils'

/*
 * 탭 첫 화면 틀 (12/19): 큰 제목(h1) + 설정 단추, 묶음 제목(h2), 한 줄 입구(48px 넘게).
 * 「연습」·「듣기」·「기록」이 같이 쓴다. 아래는 떠 있는 메뉴 자리만큼 비운다.
 */
export function HubScreen({ title, sub, onSettings, children }: { title: string; sub?: string; onSettings: () => void; children: ReactNode }) {
  const h1 = useRef<HTMLHeadingElement>(null)
  useScreenTitle(title, h1)
  return (
    <div className={cn('flex min-h-full flex-col', NAV_SPACE)}>
      <header className="top-bar pt-safe flex min-h-16 items-center justify-between gap-2 px-4">
        <div className="flex min-w-0 flex-col py-2">
          <h1 ref={h1} tabIndex={-1} data-slot="large-title" className="text-title2 font-bold outline-none">
            {title}
          </h1>
          {sub && <p className="text-meta text-muted-foreground">{sub}</p>}
        </div>
        <Button variant="ghost" size="icon" className="-mr-2.5" aria-label="설정" onClick={onSettings}>
          <SettingsIcon />
        </Button>
      </header>
      <div className="flex flex-1 flex-col gap-6 px-4 pt-2">{children}</div>
    </div>
  )
}

export function HubGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 data-slot="rows-title" className="px-1 text-note font-semibold text-muted-foreground">{title}</h2>
      <div data-slot="rows" className="flex flex-col gap-2">{children}</div>
    </section>
  )
}

/** 한 줄 입구: 그림, 이름, 지금 상태 한 줄 */
export function HubRow({ emoji, title, sub, onClick, accent, coach }: { emoji: string; title: string; sub?: ReactNode; onClick: () => void; accent?: boolean; /** 클라드 안내가 비출 이름 (features/tour) */ coach?: string }) {
  return (
    <button
      onClick={onClick}
      data-coach={coach}
      data-slot="row"
      data-accent={accent ? '' : undefined}
      className={cn('flex min-h-16 items-center gap-3 rounded-lg border bg-card px-4 py-3 text-left active:scale-[0.99]', accent && 'border-primary/50 bg-primary/5')}
    >
      {/* 3D 그림이 없는 것은 글자 이모지로 (기능 안내 목록과 같게) */}
      {/^[a-z0-9-]+$/.test(emoji) ? (
        <Emoji name={emoji} className="size-9" />
      ) : (
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center text-[1.75rem] leading-none">
          {emoji}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span data-slot="row-title" className="text-body font-semibold">{title}</span>
        {sub && <span className="text-meta leading-5 text-muted-foreground">{sub}</span>}
      </span>
      <ChevronRight data-slot="chevron" className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  )
}
