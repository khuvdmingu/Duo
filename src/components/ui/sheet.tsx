import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useBackGuard } from '@/lib/backKey'
import { useDragClose } from '@/lib/dragClose'

/** 지금 떠 있는 창들. 겹쳐 있으면(단어 창 위의 확인 창) 키보드는 맨 위 창만 받는다 (12/23) */
const open: object[] = []

/**
 * 창이 하나라도 떠 있는 동안 뒤 화면이 굴러가지 않게 잠근다. 몇 개가 떠 있는지 세어 마지막 창이 닫힐 때만 푼다
 * (12/24 QA: 창마다 열릴 때의 값을 기억했다가 되돌려서, 겹친 두 창 중 먼저 연 창이 먼저 닫히면 나중 창이 「잠금」으로 되돌려 놓아
 * 그 뒤로 화면이 굴러가지 않았다)
 */
let locks = 0
let overflowBefore = ''
export function lockScroll(): () => void {
  if (locks++ === 0) {
    overflowBefore = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  let done = false
  return () => {
    if (done) return
    done = true
    if (--locks === 0) document.body.style.overflow = overflowBefore
  }
}

/** 창 제목 줄 오른쪽의 닫기 단추. 아래에 「닫기」나 「확인」이 없는 창에 붙인다 */
export function SheetClose({ onClose, className }: { onClose: () => void; className?: string }) {
  return (
    <Button variant="ghost" size="icon" data-slot-close="" className={cn('shrink-0 text-muted-foreground', className)} aria-label="닫기" onClick={onClose}>
      <X />
    </Button>
  )
}

/**
 * 아래에서 올라오는 창 (12/19 접근성 S2·A5). 화면마다 따로 만들던 12곳을 하나로.
 * - 화면 읽기: role="dialog" aria-modal, 열리면 창으로 초점, 닫히면 연 단추로 초점을 되돌린다
 * - 휴대폰 뒤로 키·Esc·바깥 누르기·아래로 끌어내리기 = 닫기 (dismissable=false 면 넷 다 막음, 꼭 골라야 하는 창)
 * - 끌어내리기는 아래에서 올라오는 창만 (center 는 빼고). 끌 수 있다는 표시로 맨 위에 짧은 막대가 붙는다 (12/22)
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
  const shade = useRef<HTMLDivElement>(null)
  const drag = dismissable && !center
  const close = useRef(onClose)
  close.current = onClose
  useBackGuard(dismissable ? () => close.current() : undefined)
  useDragClose(ref, shade, drag, onClose)
  // 여는 단추를 두 번 누르면 둘째 누름이 바깥에 닿아 열리자마자 닫혔다 (12/28)
  const openedAt = useRef(0)
  useEffect(() => {
    openedAt.current = performance.now()
  }, [])
  const me = useRef({})
  useEffect(() => {
    const m = me.current
    open.push(m)
    return () => void open.splice(open.indexOf(m), 1)
  }, [])
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const panel = ref.current
    panel?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (open.at(-1) !== me.current) return
      // 뒤 화면의 단축키(학습의 Enter 등, window 에서 받는다)가 창 뒤에서 같이 눌리지 않게
      e.stopPropagation()
      if (e.key === 'Escape' && dismissable) close.current()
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
    const unlock = lockScroll()
    return () => {
      document.removeEventListener('keydown', onKey)
      unlock()
      if (prev && document.body.contains(prev)) prev.focus({ preventScroll: true })
    }
  }, [dismissable])
  return (
    <div ref={shade} data-slot="sheet-shade" className={cn('fixed inset-0 flex justify-center bg-black/55 backdrop-blur-[2px]', center ? 'items-center px-side-6' : 'items-end px-side-0', z)} onClick={dismissable ? () => performance.now() - openedAt.current >= 300 && close.current() : undefined}>
      {backdrop}
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        data-slot="sheet"
        data-center={center ? '' : undefined}
        // 어떤 창이든 화면보다 길어지면 스크롤된다 (글자 150%, 12/23). 가운데만 스크롤하는 창은 className 의 max-h 가 이긴다
        className={cn('max-h-[92dvh] overflow-y-auto overscroll-contain', className ?? 'sheet-in flex w-full max-w-[440px] flex-col gap-2 rounded-t-sheet border-t bg-card px-4 pt-5 pb-sheet', 'relative outline-none')}
        onClick={(e) => e.stopPropagation()}
      >
        {drag && <span aria-hidden data-slot="grabber" className="pointer-events-none absolute top-2 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-muted-foreground/40" />}
        {children}
      </div>
    </div>
  )
}
