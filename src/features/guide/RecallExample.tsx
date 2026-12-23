import { useEffect, useId, useState } from 'react'
import { lines } from '@/components/Lines'
import { Button } from '@/components/ui/button'
import { RecallScale, type RecallMark } from '@/components/RecallScale'
import { cn } from '@/lib/utils'
import { recallExamples, reviewDay, scaleEnd, type RecallExample as Example } from '@/srs/recallScale'
import { RETENTION, recallCurve, schedulerPromise, type Scheduler } from '@/srs/scheduler'

/*
 * 「학습 알고리즘 알아보기」의 「복습하고 며칠 지나면」 눈금 (12/23): 보기 단어 넷의 기억 곡선을 실제 스케줄러로 굴려서 보여 준다.
 * 같은 단어라도 뜻 카드(목표 90%)와 빈칸, 듣기 카드(목표 80%)의 복습 날이 얼마나 다른지, 한 번 잊으면 얼마나 당겨지는지를 눈금에서 읽는다.
 * 숫자는 손으로 적지 않는다 — 스케줄러 설정이 바뀌면 같이 바뀐다 (srs/recallScale.ts recallExamples).
 */
const CHIPS: [Example['key'], string][] = [
  ['once', '한 번 맞힘'],
  ['twice', '두 번 맞힘'],
  ['thrice', '세 번 맞힘'],
  ['lapse', '잊었다가 맞힘'],
]

const MORE: Partial<Record<Example['key'], string>> = {
  thrice: '복습 간격은 가장 길어도 1년이에요.',
  lapse: '두 번 맞힌 뒤에 한 번 잊은 단어예요. 잊으면 난이도가 크게 올라서 훨씬 빨리 내려가요. 복습 간격은 가장 짧아도 하루예요.',
}

export function RecallExample() {
  const id = useId()
  const [ex, setEx] = useState<{ s: Scheduler; list: Example[] } | null>(null)
  const [key, setKey] = useState<Example['key']>('once')
  useEffect(() => {
    let off = false
    void schedulerPromise.then((s) => {
      if (!off) setEx({ s, list: recallExamples(s) })
    })
    return () => {
      off = true
    }
  }, [])
  if (!ex) return null
  const card = ex.list.find((e) => e.key === key)!.card
  const curve = recallCurve(ex.s, card)
  const meaning = reviewDay(curve, RETENTION.meaning)
  const skill = reviewDay(curve, RETENTION.spelling)
  const marks: RecallMark[] = [
    { key: 'meaning', days: meaning, kind: 'diamond', text: `뜻 카드 복습 ${Math.round(meaning)}일 뒤` },
    { key: 'skill', days: skill, kind: 'hollow', text: `빈칸, 듣기 복습 ${Math.round(skill)}일 뒤` },
  ]
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3">
      <h3 id={id} className="text-note font-semibold text-foreground">
        복습하고 며칠 지나면
      </h3>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="보기 단어">
        {CHIPS.map(([k, label]) => (
          <Button key={k} variant={key === k ? 'default' : 'outline'} size="sm" className={cn('rounded-full font-medium', key === k && 'border border-transparent')} aria-pressed={key === k} onClick={() => setKey(k)}>
            {label}
          </Button>
        ))}
      </div>
      {/* 보기 단어를 바꾸면 손잡이를 그 단어의 뜻 카드 복습 날로 */}
      <RecallScale
        key={key}
        curve={curve}
        hi={scaleEnd(skill)}
        start={meaning}
        marks={marks}
        must={[RETENTION.meaning, RETENTION.spelling]}
        note={lines([`기억 안정도 ${card.stability.toFixed(1)}일, 난이도 ${card.difficulty.toFixed(1)}인 단어예요.`, MORE[key] ?? ''].filter(Boolean).join(' '))}
      />
    </section>
  )
}
