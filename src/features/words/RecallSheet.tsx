import { useEffect, useState } from 'react'
import { lines } from '@/components/Lines'
import { RecallScale, type RecallMark } from '@/components/RecallScale'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose } from '@/components/ui/sheet'
import type { CardRow, Skill } from '@/data/types'
import { cn } from '@/lib/utils'
import { reviewDay, scaleEnd } from '@/srs/recallScale'
import { RETENTION, recallCurve, reviveCard, schedulerPromise, State, type Scheduler } from '@/srs/scheduler'

/*
 * 단어 상세 → 「떠올릴 확률 보기」 (12/23): 이 단어의 내 카드로 「복습하고 며칠 지나면」 눈금을 연다 (components/RecallScale.tsx).
 * 동그라미는 오늘, 마름모는 복습 날. 복습 날은 계산한 값이 아니라 카드에 적힌 날이다
 * (당분간 안 보기로 미뤘거나 시험 전에 당겨진 날, 간격 흔들기가 들어간 날 그대로).
 */
const DAY = 86_400_000
const SKILL_KO: Record<Skill, string> = { meaning: '뜻', sense: '다른 뜻', spelling: '빈칸', listening: '듣기' }
// 문장 안에 넣는 날짜라 「12. 20.」 대신 「12월 20일」
const fmtDate = (d: Date | number) => {
  const x = new Date(d)
  return `${x.getMonth() + 1}월 ${x.getDate()}일`
}
const pct = (x: number) => `${Math.round(x * 100)}%`

/** 눈금을 그릴 수 있는 카드: 열려 있고 한 번은 복습한 것 */
export const recallable = (cards: CardRow[]) => cards.filter((c) => c.unlocked === 1 && c.fsrs.reps > 0 && !!c.fsrs.lastReviewAt)

/** resting: 나머지 뜻을 배우기 전에 쉬는 카드의 id (srs/depth.ts) */
export function RecallSheet({ lemma, cards, resting, onClose }: { lemma: string; cards: CardRow[]; resting?: ReadonlySet<string>; onClose: () => void }) {
  const list = recallable(cards)
  const [s, setS] = useState<Scheduler | null>(null)
  const [id, setId] = useState(list[0]?.id)
  const [now] = useState(() => Date.now())
  useEffect(() => {
    let off = false
    void schedulerPromise.then((x) => {
      if (!off) setS(x)
    })
    return () => {
      off = true
    }
  }, [])
  const c = list.find((x) => x.id === id) ?? list[0]
  return (
    <Sheet label="떠올릴 확률" onClose={onClose}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">
          <span lang="en" className="font-word">
            {lemma}
          </span>{' '}
          떠올릴 확률
        </h2>
        <SheetClose onClose={onClose} className="-mr-2" />
      </div>
      {list.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="카드 고르기">
          {list.map((x) => (
            <Button key={x.id} variant={x.id === c.id ? 'default' : 'outline'} size="sm" className={cn('rounded-full font-medium', x.id === c.id && 'border border-transparent')} aria-pressed={x.id === c.id} onClick={() => setId(x.id)}>
              {SKILL_KO[x.skill]}
              {x.skill === 'sense' && x.sense !== undefined ? ` ${x.sense + 1}` : ''}
            </Button>
          ))}
        </div>
      )}
      {s && c && <CardScale key={c.id} s={s} c={c} now={now} resting={!!resting?.has(c.id)} />}
    </Sheet>
  )
}

function CardScale({ s, c, now, resting }: { s: Scheduler; c: CardRow; now: number; resting: boolean }) {
  const card = reviveCard(c.fsrs)
  const last = card.lastReviewAt!.getTime()
  const curve = recallCurve(s, card)
  const today = Math.max(0, (now - last) / DAY)
  const due = Math.max(0, (c.due - last) / DAY)
  const target = RETENTION[c.skill]
  const marks: RecallMark[] = [
    { key: 'today', days: today, kind: 'ring', text: `오늘 ${pct(curve(today))}` },
    { key: 'due', days: due, kind: 'diamond', text: `복습 날 ${fmtDate(c.due)}` },
  ]
  // 익히는 단계(1분, 10분 뒤 다시)는 확률과 상관없이 날이 잡힌다
  const steps = card.state !== State.Review
  // 졸업한 카드(한 달 뒤 확인), 쉬워서 멀리 미룬 확인 카드, 목표일에 맞춰 당긴 카드는 확률과 다른 날에 나온다
  // (12/24 QA R6: 그런 카드에도 「확률이 N%까지 내려올 즈음」이라 적었다)
  // 복습 날은 일부러 조금 흔든다(ts-fsrs fuzz, 10일이면 ±2일, 30일이면 ±3.5일쯤). 그 폭과 하루를 넘게 벗어날 때만 「따로」 (12/24 QA X1)
  const ideal = reviewDay(curve, target)
  const fuzz = 1 + 0.15 * Math.min(4.5, Math.max(0, ideal - 2.5)) + 0.1 * Math.min(13, Math.max(0, ideal - 7)) + 0.05 * Math.max(0, ideal - 20)
  const ownDay = !steps && (!!c.grad || Math.abs(due - ideal) > fuzz + 1)
  return (
    <RecallScale
      curve={curve}
      hi={scaleEnd(Math.max(today, due, 1) * 1.15)}
      start={today}
      marks={marks}
      must={[target]}
      target={target}
      note={lines(
        [
          `마지막 복습은 ${fmtDate(last)}이에요.`,
          resting ? '지금은 쉬는 중이라 복습에 나오지 않아요.' : steps ? '아직 익히는 단계라 복습 날이 짧게 잡혀요.' : ownDay ? '이 카드는 복습 날이 따로 잡혀 있어요.' : `이 카드는 떠올릴 확률이 ${pct(target)}까지 내려올 즈음 다시 나와요.`,
          !resting && c.due <= now ? '복습할 때가 됐어요.' : '',
        ]
          .filter(Boolean)
          .join(' '),
      )}
    />
  )
}
