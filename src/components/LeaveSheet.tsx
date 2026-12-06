import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'

/**
 * 중간에 나갈 때 묻는 창 (거르기·아는 단어 확인 등): 저장하고 나가기 / 저장하지 않고 나가기 / 계속하기.
 * 학습 화면(Study)의 ExitSheet 와 같은 모양.
 */
export function LeaveSheet({ summary, onSave, onDiscard, onStay }: { summary: string; onSave: () => void; onDiscard: () => void; onStay: () => void }) {
  const [confirm, setConfirm] = useState(false)
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px]" onClick={onStay}>
      <div
        role="dialog"
        aria-label="여기서 멈출까요?"
        className="sheet-in flex w-full max-w-[440px] flex-col gap-2 rounded-t-[38px] border-t bg-card px-4 pt-5 pb-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-bold">벌써 가요? 여기서 멈출까요?</h2>
        <p className="mb-2 text-sm text-muted-foreground">
          {summary}
          <br />
          {confirm ? '저장하지 않으면 이번에 고른 것이 모두 사라져요.' : '저장하면 지금까지 고른 것만 반영해요.'}
        </p>
        {!confirm ? (
          <>
            <Button size="lg" onClick={onSave}>
              저장하고 나가기
            </Button>
            <Button size="lg" variant="outline" className="text-danger" onClick={() => setConfirm(true)}>
              저장하지 않고 나가기
            </Button>
            <Button size="lg" variant="ghost" onClick={onStay}>
              계속하기
            </Button>
          </>
        ) : (
          <>
            <Button size="lg" className="bg-danger text-background" onClick={onDiscard}>
              모두 취소하고 나가기
            </Button>
            <Button size="lg" variant="ghost" onClick={() => setConfirm(false)}>
              돌아가기
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

/** 휴대폰 뒤로 가기도 화면의 「뒤로」와 같이 처리한다 (나갈지 묻기) */
export function useBackGuard(onBack: () => void) {
  const ref = useRef(onBack)
  ref.current = onBack
  useEffect(() => {
    window.history.pushState({ duoGuard: true }, '')
    const onPop = () => {
      window.history.pushState({ duoGuard: true }, '')
      ref.current()
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
}
