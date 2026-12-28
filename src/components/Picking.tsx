import { TopBar } from './TopBar'
import { Button } from './ui/button'

/** 낼 문제를 고르는 동안과 고르지 못했을 때 (12/28: 저장된 자료를 읽지 못하면 「고르는 중…」에 머물고 뒤로 갈 단추도 없었다) */
export function Picking({ title, text = '불러오는 중…', failed, onRetry, onBack }: { title: string; text?: string; failed: boolean; onRetry: () => void; onBack: () => void }) {
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title={title} onBack={onBack} />
      {failed ? (
        <div className="flex flex-col items-start gap-4 px-4 pt-6">
          <p role="alert" className="text-body text-danger">불러오지 못했어요. 공부한 기록은 그대로 있어요.</p>
          <Button onClick={onRetry}>다시 불러오기</Button>
        </div>
      ) : (
        <p className="p-8 text-center text-muted-foreground">{text}</p>
      )}
    </div>
  )
}
