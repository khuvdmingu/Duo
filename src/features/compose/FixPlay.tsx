import { Fragment, useState } from 'react'
import { useCardClock } from '@/lib/fold'
import { Lightbulb } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { buzz } from '@/lib/sfx'
import { gradeFix, type Graded } from './grade'
import { ZERO } from './items'
import { FIX_HINT, subExplain, subName } from './labels'
import { endPunct, gapsAfter, gapsOf, type Lexicon } from './tokens'
import type { RoundItem } from './round'
import { ItemHead, NextButtons, ResultPanel, type Answered } from './ComposeScreen'
import { usePendingAnswer, usePlayCovered } from './playState'

/*
 * 틀린 곳 고치기 (12/12, docs/handoff/sentence-plus.md 4장): 한 군데만 틀린 문장을 보여 주고 찾아서 고치게 한다.
 * 두 걸음 — ① 틀린 낱말 누르기 (낱말이 빠진 문장이면 그 뒤 낱말) → 「여기를 고칠게요」 ② 바른 말 고르기 · 바른 꼴 쓰기 → 「확인」
 * - ① 에서 못 짚어도 자리를 알려 주고 ② 로 간다 (못 짚고 고치면 「거의 맞았어요」)
 * - 힌트 = 어느 쪽 문제인지 한 줄 (힌트를 쓰면 약점 셈에서 뺀다)
 * - 「보여 준 문장도 맞아요」 → 결과 self (셈에서 빼고 기록만 — 문항 만드는 규칙이 틀렸는지 나중에 본다)
 */
export function FixPlay({ item, lex, onDone }: { item: RoundItem; lex: Lexicon; onDone: (a: Answered) => void }) {
  const f = item.fix!
  const [sel, setSel] = useState<number | null>(null)
  const [stage, setStage] = useState<'find' | 'fix'>('find')
  const [located, setLocated] = useState(false)
  const [val, setVal] = useState('')
  const [hint, setHint] = useState(false)
  const [graded, setGraded] = useState<Graded | null>(null)
  const [ms, setMs] = useState(0)
  const { elapsed } = useCardClock(item.key, usePlayCovered())
  /** 「다음」을 누를 때 넘기는 답 (self = 보여 준 문장도 맞다고 고름) */
  const out = (g: Graded, self: boolean): Answered => ({ res: self ? 'self' : g.res, diffs: g.diffs, ms, hint, typed: f.how === 'type' ? val.trim() : undefined })
  usePendingAnswer(graded ? () => out(graded, false) : null)
  // 원문의 쉼표와 가운데 문장부호를 살린다 (12/27). 못 찾으면 끝 부호만
  const more = f.shown.length - item.ans.length
  const src = gapsOf(item.en, item.ans)
  const gaps = src ? gapsAfter(src, more > 0 ? 'ins' : more < 0 ? 'del' : 'sub', f.at) : [...f.shown.map((_, k) => (k ? ' ' : '')), endPunct(item.en)]
  /** k 낱말의 앞뒤에 붙는 부호 (빈칸은 뺀다) */
  const pre = (k: number) => (k ? gaps[k].replace(/^\S*/, '') : gaps[0]).trim()
  const post = (k: number) => gaps[k + 1].match(/^\S*/)![0]
  const cap = (k: number, t: string) => (k === 0 ? t[0].toUpperCase() + t.slice(1) : t)

  const commit = () => {
    setLocated(sel !== null && f.hit.includes(sel))
    setStage('fix')
  }
  const check = () => {
    setMs(elapsed())
    setGraded(gradeFix(item, located, val, lex))
    buzz(10)
  }

  // 틀린 자리를 드러낸 문장 (② 와 채점 화면): 틀린 낱말엔 색, 빠진 자리엔 빈칸 표시
  const marked = (small = false) => (
    <p lang="en" className={cn('text-left font-word', small ? 'text-body leading-6 text-muted-foreground' : 'text-title leading-9')}>
      {f.shown.map((t, k) => (
        <Fragment key={k}>
          {f.gap === k && <span className="mr-1 rounded border border-dashed border-danger px-1.5 text-danger">＿</span>}
          {pre(k)}
          <span className={cn(f.bad === k && 'rounded bg-danger-soft px-0.5 text-danger')}>{cap(k, t.t)}</span>
          {post(k)}{' '}
        </Fragment>
      ))}
    </p>
  )

  const optLabel = (o: string) => (o === ZERO ? (f.bad !== undefined ? '∅ 지우기' : '∅ 없음') : o)
  return (
    <>
      <div className="card-in flex flex-1 flex-col gap-4 px-4 pt-2 break-keep">
        <ItemHead item={item} />
        {stage === 'find' ? (
          <>
            {/* 낱말마다 누를 수 있게: 고른 낱말만 테두리 */}
            <div className="flex flex-wrap gap-x-1 gap-y-2" role="group" aria-label="틀린 낱말 고르기">
              {f.shown.map((t, k) => (
                <button lang="en"
                  key={k}
                  aria-pressed={sel === k}
                  onClick={() => setSel(k)}
                  className={cn('rounded-md border px-1.5 py-1.5 font-word text-title active:scale-[0.97]', sel === k ? 'border-primary bg-primary/10' : 'border-transparent bg-muted/50')}
                >
                  {pre(k)}
                  {cap(k, t.t)}
                  {post(k)}
                </button>
              ))}
            </div>
            <p className="text-meta leading-5 text-muted-foreground">
              {hint ? (FIX_HINT[f.gp] ?? '') : '틀린 낱말을 누르세요. 낱말이 빠진 것 같으면 그 뒤 낱말을 누르세요.'}
            </p>
          </>
        ) : !graded ? (
          <>
            {marked()}
            <p className="text-note text-muted-foreground">{located ? '맞아요, 여기예요. 어떻게 고칠까요?' : '틀린 곳은 여기였어요. 어떻게 고칠까요?'}</p>
            {f.how === 'type' && (
              <label className="flex items-center gap-2 text-body">
                <s lang="en" className="font-word text-muted-foreground">{f.wrong}</s>
                <span aria-hidden>→</span>
                <input lang="en"
                  value={val}
                  onChange={(e) => setVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing && val.trim()) check()
                  }}
                  enterKeyHint="done"
                  autoCapitalize="off"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label="바른 꼴 쓰기"
                  placeholder="바른 꼴"
                  className="min-w-0 flex-1 rounded-t-md rounded-b-none border-b-2 border-primary bg-primary/5 px-2 py-1.5 font-word text-big outline-none"
                />
              </label>
            )}
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1 rounded-lg bg-muted/50 px-3 py-2.5">
              <span className="text-cap text-muted-foreground">보여 준 문장</span>
              {marked(true)}
            </div>
            <ResultPanel item={item} graded={graded} />
            {/* 맞혔을 때도 어떤 문제였는지 한 줄 (ResultPanel 은 틀린 갈래만 보여 준다) */}
            {!graded.diffs.length && (
              <div className="flex flex-col gap-0.5 rounded-lg border px-3 py-2">
                <span className="text-note font-semibold text-muted-foreground">{subName(f.gp, f.sub)}</span>
                <span className="text-meta leading-5 text-muted-foreground">{subExplain(f.gp, f.sub)}</span>
              </div>
            )}
          </>
        )}
      </div>
      <div className="action-bar flex flex-col gap-3">
        {stage === 'find' ? (
          <div className="flex gap-2">
            <Button variant="outline" size="lg" className="gap-1.5 px-3" onClick={() => setHint(true)} disabled={hint}>
              <Lightbulb className="size-4" /> 어느 쪽?
            </Button>
            <Button size="lg" className="flex-1" disabled={sel === null} onClick={commit}>
              여기를 고칠게요
            </Button>
          </div>
        ) : !graded ? (
          <>
            {f.how === 'pick' && (
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="보기">
                {f.options!.map((o) => (
                  <button lang="en"
                    key={o}
                    aria-pressed={val === o}
                    onClick={() => setVal(o)}
                    className={cn('rounded-lg border bg-card px-2 py-2.5 font-word text-lead active:scale-[0.96]', val === o && 'border-primary bg-primary/10')}
                  >
                    {optLabel(o)}
                  </button>
                ))}
              </div>
            )}
            <Button size="lg" disabled={!val.trim()} onClick={check}>
              확인
            </Button>
          </>
        ) : (
          <NextButtons graded={graded} selfLabel="보여 준 문장도 맞아요" onNext={(self) => onDone(out(graded, self))} />
        )}
      </div>
    </>
  )
}
