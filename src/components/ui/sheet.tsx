import { useEffect, useRef, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { useBackGuard } from '@/lib/backKey'

/**
 * 아래에서 올라오는 창 (12/19 접근성 S2·A5). 화면마다 따로 만들던 12곳을 하나로.
 * - 화면 읽기: role="dialog" aria-modal, 열리면 창으로 초점, 닫히면 연 단추로 초점을 되돌린다
 * - 휴대폰 뒤로 키·Esc·바깥 누르기 = 닫기 (dismissable=false 면 셋 다 막음, 꼭 골라야 하는 창)
 * - Tab 이 창 밖으로 나가지 않는다, 뒤 화면은 스크롤되지 않는다
 */
export function Sheet({
  label,
  onClose,
  children,
  className,
  dismissable = true,
  z = 'z-50',
  center = false,
  backdrop,
}: {
  label: string
  onClose: () => void
  children: ReactNode
  /** 창 모양을 통째로 바꿀 때 (주면 기본 모양 대신 이것) */
  className?: string
  dismissable?: boolean
  z?: string
  /** 가운데 뜨는 작은 창 (출석 도장처럼) */
  center?: boolean
  /** 창 뒤에 같이 그릴 것 (색종이 등) */
  backdrop?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useBackGuard(dismissable ? () => close.current() : undefined)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const panel = ref.current
    panel?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissable) {
        e.stopPropagation()
        close.current()
      }
      if (e.key === 'Tab' && panel) {
        const items = [...panel.querySelectorAll<HTMLElement>('button:not([disabled]),[href],input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])')]
        if (!items.length) return
        const first = items[0]
        const last = items[items.length - 1]
        if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      if (prev && document.body.contains(prev)) prev.focus({ preventScroll: true })
    }
  }, [dismissable])
  return (
    <div className={cn('fixed inset-0 flex justify-center bg-black/55 backdrop-blur-[2px]', center ? 'items-center px-6' : 'items-end', z)} onClick={dismissable ? () => close.current() : undefined}>
      {backdrop}
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={cn(className ?? 'sheet-in flex w-full max-w-[440px] flex-col gap-2 rounded-t-[38px] border-t bg-card px-4 pt-5 pb-sheet', 'outline-none')}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}
