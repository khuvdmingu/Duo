import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose } from '@/components/ui/sheet'
import { lines } from '@/components/Lines'
import { LIGHT, NEXT_TOPICS, planOf, type LightGo, type NextChoice, type NextPlan } from './nextRound'

/* 「다음 판 고르기」 창 (12/24): 셋 중 하나, 또는 그만하기. 규칙은 nextRound.ts */

function face(c: NextChoice): { emoji: string; title: string; sub: string; en?: string } {
  if (c.kind === 'review') return { emoji: '🔁', title: `복습 ${c.reviews}장`, sub: '잊기 전에 떠올리면 가장 오래 남아요' }
  if (c.kind === 'go') return LIGHT[c.to]
  const t = NEXT_TOPICS[c.topic]
  return { emoji: t.emoji, title: t.name, en: `${c.sample.join(', ')}...`, sub: `새 단어 ${c.ids.length}개${c.reviews ? `, 복습 ${c.reviews}장 먼저` : ''}` }
}

export function NextSheet({ choices, tired, onPlan, onGo, onHome, onClose }: { choices: NextChoice[]; tired: boolean; onPlan: (p: NextPlan) => void; onGo: (to: LightGo) => void; onHome: () => void; onClose: () => void }) {
  return (
    <Sheet label="다음 판 고르기" onClose={onClose} className="sheet-in flex max-h-[88dvh] w-full max-w-[440px] flex-col gap-4 overflow-y-auto rounded-t-[38px] border-t bg-card px-4 pt-6 pb-sheet">
      <div className="flex items-start justify-between gap-2 pl-2">
        <div className="flex flex-col gap-1">
          <h2 className="text-title2 font-bold">다음 판, 뭐로 할까요?</h2>
          <p className="text-note leading-5 text-muted-foreground">{lines(tired ? '오늘은 여기까지만 해도 충분해요. 더 하고 싶으면 가볍게 골라요.' : '마음 가는 걸로 골라요. 안 골라도 괜찮아요.')}</p>
        </div>
        <SheetClose onClose={onClose} />
      </div>
      <ul className="flex flex-col gap-2">
        {choices.map((c) => {
          const f = face(c)
          return (
            <li key={f.title}>
              <button className="flex min-h-18 w-full items-center gap-3 rounded-2xl bg-muted px-4 py-3 text-left active:scale-[0.99]" onClick={() => (c.kind === 'go' ? onGo(c.to) : onPlan(planOf(c)))}>
                <span aria-hidden className="w-[1.5em] shrink-0 text-center text-title2">
                  {f.emoji}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-body font-semibold break-keep">{f.title}</span>
                  {f.en && (
                    <span lang="en" className="text-note text-primary">
                      {f.en}
                    </span>
                  )}
                  <span className="text-meta leading-5 break-keep text-muted-foreground">{f.sub}</span>
                </span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
              </button>
            </li>
          )
        })}
      </ul>
      <Button size="lg" variant="outline" className="w-full" onClick={onHome}>
        오늘은 여기까지
      </Button>
    </Sheet>
  )
}
