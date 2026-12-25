import { BarChart3, BookOpen, CalendarDays, Headphones, Target, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useNavLabels } from '@/lib/navPrefs'
import { useUiLook } from '@/lib/uiLook'
import { buzz } from '@/lib/sfx'
import { Emoji } from '@/components/Emoji'

/*
 * 떠 있는 아래 메뉴 (12/19, 접근성 검토 S1 「홈이 모든 것의 입구」).
 * 12/19 밤 사용자: 「가운데 올라간 단추는 옛날 앱 같다, 떠 있되 요즘 스타일로, 아이콘은 3D 이모지, iOS HIG 나 Material 가이드대로(리플 같은 것)」
 *  - 탭 넷(오늘 · 연습 · 듣기 · 기록)은 떠 있는 알약 막대 하나에, 학습 시작은 그 옆 같은 높이의 둥근 단추로.
 *    iOS 26 탭 막대(탭 막대 + 옆 동작 단추)와 Material 3 Expressive 의 떠 있는 도구 막대 + FAB 가 같은 짜임.
 *    학습은 탭(장소)이 아니라 동작이라 탭 줄에 끼우지 않는다 (HIG: 탭 막대는 이동만).
 *  - 아이콘은 3D 이모지(Fluent Emoji 3D, public/emoji). 고르지 않은 탭은 색을 빼고 흐리게, 고른 탭은 제 색 + 통 튀기.
 *  - 고른 탭 뒤 알약(Material 3 active indicator)이 가운데서 옆으로 펴진다. 누르면 리플(lib/ripple.ts), 탭 바꿀 때 짧은 진동.
 * 화면 읽기: nav + aria-current, 단추마다 이름, 누르는 칸 48px 이상
 *
 * iOS 화면 모양 (12/25, lib/uiLook.ts): 애플 화면 지침대로 탭마다 이름표가 늘 보이고(「Include tab labels」), 그림은 3D 이모지 대신
 * 선으로 그린 기호(SF Symbols 와 같은 결)이며, 고른 탭은 강조색으로 물든다. 통 튀기와 리플은 없다. 떠 있는 유리 막대는 iOS 26 탭 막대와 같아 그대로 둔다.
 */
export type Tab = 'home' | 'practice' | 'hear' | 'records'

const ITEMS: { key: Tab; label: string; emoji: string; glyph: LucideIcon }[] = [
  { key: 'home', label: '오늘', emoji: 'calendar', glyph: CalendarDays },
  { key: 'practice', label: '연습', emoji: 'bullseye', glyph: Target },
  { key: 'hear', label: '듣기', emoji: 'headphone', glyph: Headphones },
  { key: 'records', label: '기록', emoji: 'chart-increasing', glyph: BarChart3 },
]

/** 탭 첫 화면 아래를 이만큼 비운다 (내용이 메뉴 뒤로 숨지 않게) */
export const NAV_SPACE = 'pb-32'

/** 떠 있는 유리 막대 겉모습 (탭 막대와 학습 단추가 같이 쓴다).
 *  테두리는 글자색의 8% (12/23): 흰색 8% 로 두면 밝은 테마에서 흰 바탕에 묻혀 가장자리가 사라진다. 어두운 테마에서는 흰색 8% 와 거의 같다 */
const GLASS = 'border border-foreground/[0.08] bg-card/80 shadow-[0_12px_32px_-10px_rgb(0_0_0/0.75),inset_0_1px_0_rgb(255_255_255/0.06)] backdrop-blur-2xl backdrop-saturate-150'

export function NavBar({ tab, onTab, onStart, startLabel }: { tab: Tab; onTab: (t: Tab) => void; onStart: () => void; startLabel: string }) {
  // 이름표(설정 「글자, 보기」, 기본 끔). 끄면 글자는 화면 읽기에만 남고 메뉴가 낮아진다
  const ios = useUiLook() === 'ios'
  const labels = useNavLabels() || ios
  const h = labels ? 'h-[60px]' : 'h-[48px]'
  const icon = ios ? 'size-[24px]' : labels ? 'size-[26px]' : 'size-[28px]'
  return (
    <div data-slot="nav" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-side-4 pb-[max(12px,calc(env(safe-area-inset-bottom)+8px))]">
      <div className="pointer-events-auto flex w-full max-w-[408px] items-center gap-[8px]">
        <nav aria-label="주요 메뉴" data-coach="nav-tabs" className={cn('flex min-w-0 flex-1 items-center rounded-full p-[4px]', GLASS)}>
          {ITEMS.map(({ key, label, emoji, glyph: Glyph }) => {
            const on = tab === key
            return (
              <button
                key={key}
                onClick={() => {
                  if (!on) buzz(8)
                  onTab(key)
                }}
                aria-current={on ? 'page' : undefined}
                // 12/20 사용자 「리플이 두 번 물결친다」: 다른 탭을 누르면 알약이 가운데서 옆으로 퍼지는데 리플도 같이 퍼져 물결이 두 번 지나갔다.
                // 고르지 않은 탭은 알약 하나로만 반응(Material 3 내비게이션 막대처럼), 이미 고른 탭을 다시 누를 때만 리플 (lib/ripple.ts)
                data-no-ripple={on ? undefined : ''}
                // 메뉴 칸 크기는 px 로: 설정 「글자 크기」를 키워도 네 칸이 폭 안에 들어가게 (글자만 커진다)
                className={cn('relative flex min-w-0 flex-1 flex-col items-center justify-center gap-[2px] overflow-hidden rounded-full whitespace-nowrap', h)}
              >
                {/* 고른 탭 뒤 알약: 가운데서 옆으로 펴진다 */}
                <span aria-hidden className={cn('absolute inset-0 rounded-full bg-primary/[0.16] transition-[scale,opacity] duration-300 ease-[cubic-bezier(0.2,0,0,1)]', on ? 'scale-x-100 opacity-100' : 'scale-x-50 opacity-0')} />
                {ios ? (
                  <Glyph aria-hidden strokeWidth={on ? 2.4 : 2} className={cn('relative transition-colors duration-200', icon, on ? 'text-primary' : 'text-muted-foreground')} />
                ) : (
                  <span key={on ? 'on' : 'off'} className={cn('relative', icon, on && 'nav-pop')}>
                    <Emoji name={emoji} className={cn('size-full transition-[filter,opacity] duration-200', on ? '' : 'opacity-60 saturate-[0.15]')} />
                  </span>
                )}
                <span className={cn('relative text-cap leading-tight', labels ? undefined : 'sr-only', ios ? (on ? 'font-semibold text-primary' : 'font-medium text-muted-foreground') : on ? 'font-bold text-foreground' : 'font-medium text-muted-foreground')}>{label}</span>
              </button>
            )
          })}
        </nav>
        {/* 학습 시작: 탭이 아니라 동작이라 막대 옆 둥근 단추 (같은 높이, 올라가지 않음).
            12/19 밤 사용자 「맨 오른쪽 아이콘도 색 안 넣어도 될 것 같다」: 색 채움 없이 탭 막대와 같은 유리, 그림만 제 색 */}
        <button
          onClick={() => {
            buzz(10)
            onStart()
          }}
          aria-label={startLabel}
          data-coach="nav-start"
          className={cn('flex shrink-0 flex-col items-center justify-center gap-[2px] rounded-full text-foreground', GLASS, labels ? 'size-[68px]' : 'size-[56px]')}
        >
          {ios ? <BookOpen aria-hidden strokeWidth={2.2} className={cn('relative text-primary', icon)} /> : <Emoji name="open-book" className={cn('relative', icon)} />}
          {labels && <span className={cn('relative text-cap leading-tight', ios ? 'font-semibold text-primary' : 'font-bold')}>학습</span>}
        </button>
      </div>
    </div>
  )
}
