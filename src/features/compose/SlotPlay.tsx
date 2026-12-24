import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { useCardClock } from '@/lib/fold'
import { Lightbulb } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { buzz } from '@/lib/sfx'
import type { Lexicon } from './tokens'
import { ZERO, type Slot } from './items'
import { gradeSlots, type Graded, type SlotResult } from './grade'
import type { RoundItem } from './round'
import { ItemHead, NextButtons, ResultPanel, type Answered } from './ComposeScreen'
import { usePendingAnswer, usePlayCovered } from './playState'

/*
 * L4 빈칸 여럿 (12/11, 문서 3.6·4.2): 목표 단어 자리는 직접 쓰고(글자 수만 보여 줌), 작은 말 1~3곳은 고른다(∅ 포함).
 * 고르기 보기는 아래쪽(엄지 쪽)에 뜬다. 힌트 = 쓰는 칸의 첫 글자 (힌트를 쓰면 약점 셈에서 뺀다).
 */
export function SlotPlay({ item, lex, onDone }: { item: RoundItem; lex: Lexicon; onDone: (a: Answered) => void }) {
  const picks = item.slots.filter((s) => s.kind === 'pick')
  const typedSlot = item.slots.find((s) => s.kind === 'type')!
  const [vals, setVals] = useState<Record<number, string>>({})
  const [active, setActive] = useState<number | null>(picks[0]?.id ?? null)
  const [hint, setHint] = useState(false)
  const [graded, setGraded] = useState<(Graded & { slots: SlotResult[] }) | null>(null)
  const [ms, setMs] = useState(0)
  const { elapsed } = useCardClock(item.key, usePlayCovered())
  /** 「다음」을 누를 때 넘기는 답 (self = 내 답도 맞다고 고름) */
  const out = (g: Graded, self: boolean): Answered => ({ res: self ? 'self' : g.res, diffs: g.diffs, ms, hint, typed: vals[typedSlot.id] })
  usePendingAnswer(graded ? () => out(graded, false) : null)
  const filled = item.slots.every((s) => (vals[s.id] ?? '').trim())
  const result = useMemo(() => new Map(graded?.slots.map((x) => [x.id, x]) ?? []), [graded])

  const choose = (s: Slot, v: string) => {
    const next = { ...vals, [s.id]: v }
    setVals(next)
    const after = picks.find((p) => p.id !== s.id && !next[p.id])
    setActive(after?.id ?? null)
  }
  const check = () => {
    setMs(elapsed())
    setGraded(gradeSlots(item, vals, lex))
    setActive(null)
    buzz(10)
  }

  // 문장 줄: 토큰 사이사이에 칸을 끼운다 (∅ 자리 = 토큰 앞에 끼운 칸)
  const parts: ReactNode[] = []
  for (let k = 0; k < item.ans.length; k++) {
    for (const s of item.slots.filter((x) => x.len === 0 && x.at === k)) parts.push(<Fragment key={`s${s.id}`}>{slotBox(s)}</Fragment>)
    const s = item.slots.find((x) => x.len > 0 && x.at === k)
    if (s) {
      parts.push(<Fragment key={`s${s.id}`}>{slotBox(s)}</Fragment>)
      k += s.len - 1
      continue
    }
    const t = item.ans[k].t
    parts.push(
      <span key={`t${k}`} className="py-1">
        {k === 0 ? t[0].toUpperCase() + t.slice(1) : t}
      </span>,
    )
  }

  // 부품이 아니라 함수로 부른다 (안에서 부품을 만들면 렌더마다 입력 칸이 새로 생겨 초점을 잃는다)
  function slotBox(s: Slot) {
    const r = result.get(s.id)
    const tone = r ? (r.ok ? 'border-success text-success' : r.diff && !r.diff.hard ? 'border-muted-foreground' : 'border-danger text-danger') : ''
    if (s.kind === 'type')
      return (
        <input lang="en"
          value={vals[s.id] ?? ''}
          onChange={(e) => setVals({ ...vals, [s.id]: e.target.value })}
          // 받아쓰기·고치기처럼 Enter 로 확인 (Duet C6)
          onKeyDown={(e) => {
            if (e.key === 'Enter' && filled && !graded) check()
          }}
          enterKeyHint="done"
          disabled={!!graded}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          aria-label={`목표 단어 쓰기, ${s.answer.length}글자`}
          placeholder={hint ? s.answer[0] + '_'.repeat(s.answer.length - 1) : '_'.repeat(s.answer.length)}
          style={{ width: `${Math.max(4, s.answer.length + 1.5)}ch` }}
          className={cn('rounded-t-md rounded-b-none border-b-2 border-primary bg-primary/5 px-1 py-1 font-word text-big outline-none', tone)}
        />
      )
    const v = vals[s.id]
    return (
      <button lang="en"
        disabled={!!graded}
        onClick={() => setActive(s.id)}
        // 고른 값과 맞음·틀림을 읽어 준다 (Duet C5: 「고르기 칸」만 읽혀 무엇을 골랐는지·맞았는지 몰랐다)
        aria-label={`고르기 칸, ${v === ZERO ? '낱말 없음' : v ?? '비어 있음'}${r ? (r.ok ? ', 맞음' : ', 틀림') : ''}`}
        className={cn(
          'min-w-12 rounded-md border-2 border-dashed px-2 py-1 font-word text-lead',
          active === s.id && !graded ? 'border-primary bg-primary/10' : 'border-border',
          v === ZERO && 'text-muted-foreground',
          tone,
        )}
      >
        {v ? (v === ZERO ? '∅' : v) : ' '}
      </button>
    )
  }

  const act = picks.find((p) => p.id === active)
  return (
    <>
      <div className="card-in flex flex-1 flex-col gap-4 px-4 pt-2 break-keep">
        <ItemHead item={item} />
        <div lang="en" className="flex flex-wrap items-center gap-x-1.5 gap-y-2 font-word text-big leading-8">{parts}</div>
        {!graded && <p className="text-meta text-muted-foreground">목표 단어는 직접 쓰고({typedSlot.answer.length}글자), 네모 칸은 눌러서 골라요. ∅ 칸은 아무것도 쓰지 않는 자리예요.</p>}
        {graded && <ResultPanel item={item} graded={graded} />}
      </div>
      <div className="action-bar flex flex-col gap-3">
        {!graded ? (
          <>
            {act && (
              <div className="grid grid-cols-4 gap-2" role="group" aria-label="보기">
                {act.options!.map((o) => (
                  <button lang="en"
                    key={o}
                    onClick={() => choose(act, o)}
                    className={cn('rounded-lg border bg-card px-2 py-2.5 font-word text-lead active:scale-[0.96]', vals[act.id] === o && 'border-primary bg-primary/10')}
                  >
                    {o === ZERO ? '∅ 없음' : o}
                  </button>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <Button variant="outline" size="lg" className="gap-1.5 px-3" onClick={() => setHint(true)} disabled={hint}>
                <Lightbulb className="size-4" /> 첫 글자
              </Button>
              <Button size="lg" className="flex-1" disabled={!filled} onClick={check}>
                확인
              </Button>
            </div>
          </>
        ) : (
          <NextButtons
            graded={graded}
            selfLabel="내 답도 맞아요"
            onNext={(self) => onDone(out(graded, self))}
          />
        )}
      </div>
    </>
  )
}
