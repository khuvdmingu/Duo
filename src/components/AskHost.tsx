import { useEffect, useRef, useSyncExternalStore } from 'react'
import { lines } from '@/components/Lines'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { askNow, onAsk, type AskItem } from '@/lib/ask'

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
