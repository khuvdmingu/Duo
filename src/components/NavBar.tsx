import { BarChart3, BookOpenCheck, Dumbbell, Headphones, House } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useNavLabels } from '@/lib/navPrefs'

/*
 * 떠 있는 아래 메뉴 (12/19, 접근성 검토 S1 「홈이 모든 것의 입구」).
 * 오늘 · 연습 · (가운데 학습 시작) · 듣기 · 기록. 탭 첫 화면에서만 보이고, 학습·연습 같은 꽉 찬 화면에선 숨긴다.
 * 가운데 큰 단추 = 오늘 학습 시작(엄지 자리, 예전 홈 아래 큰 단추). 어느 탭에서 눌러도 오늘 탭의 시작 창이 뜬다.
 * 화면 읽기: nav + aria-current, 단추마다 이름, 누르는 칸 48px 이상
 */
export type Tab = 'home' | 'practice' | 'hear' | 'records'

const ITEMS: { key: Tab; label: string; Icon: typeof House }[] = [
  { key: 'home', label: '오늘', Icon: House },
  { key: 'practice', label: '연습', Icon: Dumbbell },
  { key: 'hear', label: '듣기', Icon: Headphones },
  { key: 'records', label: '기록', Icon: BarChart3 },
]

/** 탭 첫 화면 아래를 이만큼 비운다 (내용이 메뉴 뒤로 숨지 않게) */
export const NAV_SPACE = 'pb-32'

export function NavBar({ tab, onTab, onStart, startLabel }: { tab: Tab; onTab: (t: Tab) => void; onStart: () => void; startLabel: string }) {
  // 이름표(설정 「글자, 보기」, 기본 켬). 끄면 글자는 화면 읽기에만 남고 메뉴가 낮아진다
  const labels = useNavLabels()
  const item = ({ key, label, Icon }: (typeof ITEMS)[number]) => {
    const on = tab === key
    return (
      <button
        key={key}
        onClick={() => onTab(key)}
        aria-current={on ? 'page' : undefined}
        className={cn('flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-cap leading-tight font-semibold whitespace-nowrap transition-colors active:scale-[0.97]', labels ? 'min-h-[56px]' : 'min-h-[48px]', on ? 'text-primary' : 'text-muted-foreground')}
      >
        {/* 메뉴 칸 크기는 px 로: 설정 「글자 크기」를 키워도 다섯 칸이 폭 안에 들어가게 (글자만 커진다) */}
        <span className={cn('flex h-[32px] w-full max-w-[48px] items-center justify-center rounded-full transition-colors', on && 'bg-primary/15')}>
          <Icon className="size-[20px]" aria-hidden />
        </span>
        <span className={labels ? undefined : 'sr-only'}>{label}</span>
      </button>
    )
  }
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(12px,calc(env(safe-area-inset-bottom)+8px))]">
      <nav
        aria-label="주요 메뉴"
        className="pointer-events-auto flex w-full max-w-[408px] items-center gap-[2px] rounded-full border bg-card/85 px-[6px] py-[4px] shadow-[0_12px_32px_-8px_rgb(0_0_0/0.7),0_0_0_1px_rgb(255_255_255/0.04)] backdrop-blur-xl"
      >
        {item(ITEMS[0])}
        {item(ITEMS[1])}
        <button
          onClick={onStart}
          aria-label={startLabel}
          className={cn('flex shrink-0 -translate-y-3 flex-col', labels ? 'size-[64px]' : 'size-[56px]', 'items-center justify-center gap-0 rounded-full bg-primary text-primary-foreground shadow-[0_10px_24px_-6px_rgb(0_0_0/0.75)] ring-4 ring-background active:scale-[0.96]')}
        >
          <BookOpenCheck className="size-[24px]" aria-hidden />
          {labels && <span className="text-cap leading-4 font-bold">학습</span>}
        </button>
        {item(ITEMS[2])}
        {item(ITEMS[3])}
      </nav>
    </div>
  )
}
