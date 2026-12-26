import { useEffect, useRef, useSyncExternalStore } from 'react'
import { lines } from '@/components/Lines'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { askNow, onAsk, type AskItem } from '@/lib/ask'
import { useUiLook } from '@/lib/uiLook'

/** 확인 묻기 창 (lib/ask.ts). 앱에 하나만 두고, 다른 창(단어 창 등) 위에도 뜬다. 뒤로 키, 바깥 누르기, 끌어내리기는 「취소」 */
export function AskHost() {
  const q = useSyncExternalStore(onAsk, askNow)
  return q ? <AskSheet key={q.id} q={q} /> : null
}

function AskSheet({ q }: { q: AskItem }) {
  // 두 번 빠르게 누르면 둘째 누름이 막 뜬 창에 들어간다: 0.3초는 받지 않는다 (12/14 공용 규칙)
  const shownAt = useRef(0)
  useEffect(() => {
    shownAt.current = performance.now()
  }, [])
  const answer = (ok: boolean) => performance.now() - shownAt.current >= 300 && q.done(ok)
  // iOS 화면 모양 (12/25): 애플의 액션 시트 모양. 묻는 글은 작게 위에, 할 일은 그 아래 한 줄(지우는 일은 빨간 글씨),
  // 「취소」는 따로 떨어진 맨 아래 줄 (HIG: 스스로 고른 동작에 딸린 선택은 알림창이 아니라 액션 시트, 취소는 맨 아래)
  const ios = useUiLook() === 'ios'
  if (ios)
    return (
      <Sheet label={q.title} onClose={() => answer(false)} z="z-[70]" className="sheet-in flex w-full max-w-[440px] flex-col gap-2 bg-transparent px-2 pb-sheet">
        {/* shrink-0: 창이 화면보다 길면(큰 글자, 가로 화면) 카드가 눌려 단추가 잘리지 않고 창이 스크롤되게 */}
        <div data-slot="ask-card" className="flex shrink-0 flex-col overflow-hidden rounded-2xl bg-card">
          <div className="flex flex-col gap-1 px-4 py-4 text-center">
            <h2 className="text-meta font-semibold text-muted-foreground">{lines(q.title)}</h2>
            {q.text && <p className="text-meta leading-5 text-muted-foreground">{lines(q.text)}</p>}
            {q.facts && (
              <dl className="mt-1 flex flex-col gap-1 text-left text-meta">
                {q.facts.map(([k, v]) => (
                  <div key={k} className="flex items-baseline justify-between gap-4">
                    <dt className="shrink-0 text-muted-foreground">{k}</dt>
                    <dd className="min-w-0 text-right font-semibold break-words tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <button data-slot="ask-action" className={q.danger ? 'min-h-14 border-t px-4 py-3 text-big text-danger' : 'min-h-14 border-t px-4 py-3 text-big text-primary'} onClick={() => answer(true)}>
            {q.yes}
          </button>
        </div>
        <button data-slot="ask-action" className="min-h-14 shrink-0 rounded-2xl bg-card px-4 py-3 text-big font-semibold text-primary" onClick={() => answer(false)}>
          {q.no ?? '취소'}
        </button>
      </Sheet>
    )
  return (
    <Sheet label={q.title} onClose={() => answer(false)} z="z-[70]">
      <h2 className="text-lg font-bold">{lines(q.title)}</h2>
      {q.facts && (
        <dl className="flex flex-col gap-1 rounded-md bg-muted/60 px-4 py-3 text-note">
          {q.facts.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4">
              <dt className="shrink-0 text-muted-foreground">{k}</dt>
              <dd className="min-w-0 text-right font-semibold break-words tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {q.text && <p className="text-sm leading-6 text-muted-foreground">{lines(q.text)}</p>}
      <Button size="lg" className={q.danger ? 'mt-2 bg-danger text-background' : 'mt-2'} onClick={() => answer(true)}>
        {q.yes}
      </Button>
      <Button size="lg" variant="ghost" onClick={() => answer(false)}>
        {q.no ?? '취소'}
      </Button>
    </Sheet>
  )
}
