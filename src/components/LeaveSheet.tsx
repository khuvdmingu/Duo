import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'

/**
 * 중간에 나갈 때 묻는 창 (거르기·아는 단어 확인 등): 저장하고 나가기 / 저장하지 않고 나가기 / 계속하기.
 * 학습 화면(Study)의 ExitSheet 와 같은 모양.
 * autoSaved: 고를 때마다 이미 저장한 화면 (거르기). 「저장하지 않기」 대신 「이번 판 지우기」
 * practice (12/10): 답마다 이미 남는 연습 화면(헷갈리는 짝 · 해석 연습). 「결과 보고 나가기」 · 「바로 나가기」(묻지 않음)
 * canSave = false: 아직 저장할 수 없을 때(어휘량 재기 절반 전 · 단어 없이 뜻만 쓴 때) 저장 단추를 숨긴다. note 로 이유를 말한다
 */
export function LeaveSheet({
  summary,
  onSave,
  onDiscard,
  onStay,
  autoSaved = false,
  practice = false,
  canSave = true,
  note,
  confirmNote,
}: {
  summary: string
  onSave: () => void
  onDiscard: () => void
  onStay: () => void
  autoSaved?: boolean
  practice?: boolean
  canSave?: boolean
  note?: string
  confirmNote?: string
}) {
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
          {confirm
            ? (confirmNote ?? (autoSaved ? '지우면 이번 판에 고른 것이 모두 사라져요.' : '저장하지 않으면 이번에 고른 것이 모두 사라져요.'))
            : (note ??
              (practice
                ? '푼 것은 이미 남아 있어요. 그냥 나가도 돼요.'
                : autoSaved
                  ? '고른 것은 누를 때마다 저장해 뒀어요. 그냥 나가도 남아요.'
                  : '저장하면 지금까지 고른 것만 반영해요.'))}
        </p>
        {!confirm ? (
          <>
            {canSave && (
              <Button size="lg" onClick={onSave}>
                {autoSaved || practice ? '결과 보고 나가기' : '저장하고 나가기'}
              </Button>
            )}
            <Button size="lg" variant="outline" className={practice ? '' : 'text-danger'} onClick={() => (practice ? onDiscard() : setConfirm(true))}>
              {practice ? '바로 나가기' : autoSaved ? '이번 판 지우고 나가기' : '저장하지 않고 나가기'}
            </Button>
            <Button size="lg" variant="ghost" onClick={onStay}>
              계속하기
            </Button>
          </>
        ) : (
          <>
            <Button size="lg" className="bg-danger text-background" onClick={onDiscard}>
              {autoSaved ? '지우고 나가기' : '모두 취소하고 나가기'}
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
