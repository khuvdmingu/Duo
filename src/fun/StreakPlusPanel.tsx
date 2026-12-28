import { Snowflake, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { lines } from '@/components/Lines'
import { cn } from '@/lib/utils'
import type { CSSProperties } from 'react'
import './fine/fine.css'
import { Fresh, useWas } from '@/components/beat/Beat'
import { fineMotion } from './lab'
import { KEEP_CARDS, dayKey, keptDay } from '@/srs/streak'
import { FREEZE_MAX, placeWager, wagerView, type StreakPlusState } from './streakPlus'

const WEEK = ['월', '화', '수', '목', '금', '토', '일']

/** 홈 「연속 학습」 카드 안 (실험실 「연속 기록 다시 짜기」를 켰을 때) */
export function StreakPlusPanel({ sp, streak, idle = false, onQuick, onChange }: { sp: StreakPlusState; streak: number; /** 오늘 낼 복습도 새 단어도 없다 */ idle?: boolean; onQuick: () => void; onChange: (sp: StreakPlusState) => void }) {
  const today = sp.days[dayKey()]
  const keptToday = keptDay(today)
  const cards = today?.cards ?? 0
  const { wager, week, canPlace } = sp.view
  // 이번 주 칸 (12/27): 처음 볼 때와 이어진 날이 늘었을 때만 왼쪽부터 통통 튄다. 그대로면 가만히
  const keptN = week.filter(Boolean).length
  const keptWas = useWas('home.sp.week', keptN)
  const fine = fineMotion()
  const pop = fine && (keptWas === undefined || keptN > keptWas)
  return (
    <div className="flex flex-col gap-3" data-coach="streak-panel">
      {sp.events.map((e) => (
        <p key={e} className={cn('rounded-md bg-primary/10 px-3 py-2 text-meta leading-5 font-semibold text-primary', fine && 'fx-note')}>
          {lines(e)}
        </p>
      ))}

      {/* 오늘: 10장이면 이어진다 */}
      {!keptToday && (
        <div className="flex flex-col gap-1">
          <p className="text-meta text-muted-foreground">
            오늘 카드 <b className="text-foreground tabular-nums">{KEEP_CARDS}장</b>이면 {streak > 0 ? '연속이 이어져요' : '연속 1일이 돼요'} ({Math.min(cards, KEEP_CARDS)}/{KEEP_CARDS})
          </p>
          <Progress label={null} value={Math.min(1, cards / KEEP_CARDS)} className="h-1.5" grow={260} seen="home.sp.keep" />
          {/* 「복습만」이거나 다 외운 날: 낼 것이 없어도 1분 퀴즈가 곧 나올 카드를 당겨 온다 (12/28: 채울 길이 안 보여 연속이 끊겼다) */}
          {idle && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-meta leading-5 text-muted-foreground">{lines('오늘 낼 복습이 없어요. 1분 퀴즈로 채울 수 있어요.')}</span>
              <Button size="sm" variant="outline" className="shrink-0" onClick={onQuick}>
                1분 퀴즈
              </Button>
            </div>
          )}
        </div>
      )}

      {/* 되살리기 */}
      {sp.repair && (
        <div className="flex flex-col gap-1.5 rounded-md bg-warning/10 px-3 py-2">
          <p className="flex items-center gap-1.5 text-meta font-semibold">
            <Wrench className="size-4 text-warning" aria-hidden />
            어제 하루 빠졌어요
          </p>
          <p className="text-meta leading-5 text-muted-foreground">
            {lines(`오늘 카드 ${sp.repair.need}장을 풀면 어제가 되살아나서 ${sp.repair.run}일 기록이 그대로 이어져요.`)}
          </p>
          <div className="flex items-center gap-2">
            <Progress label={null} value={Math.min(1, sp.repair.have / sp.repair.need)} className="h-1.5" grow={260} seen="home.sp.repair" />
            <span className="w-12 shrink-0 text-right text-cap tabular-nums text-muted-foreground">
              {Math.min(sp.repair.have, sp.repair.need)}/{sp.repair.need}
            </span>
          </div>
        </div>
      )}

      {/* 이번 주 7일 지키기 */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-meta font-semibold">이번 주 7일 지키기</span>
          {sp.wagerWins > 0 && <span className="text-cap text-muted-foreground">지킨 주 {sp.wagerWins}번</span>}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {week.map((k, i) => (
            <span
              key={i}
              className={cn(
                'flex h-7 items-center justify-center rounded-md text-cap font-semibold',
                k === null ? 'bg-muted/40 text-muted-foreground' : k ? 'bg-warning/25 text-foreground' : 'bg-muted text-muted-foreground',
              )}
            >
              {k ? (
                <span className={cn('inline-block', pop && 'fx-day')} style={pop ? ({ '--i': i } as CSSProperties) : undefined}>
                  🔥
                </span>
              ) : (
                WEEK[i]
              )}
            </span>
          ))}
        </div>
        {wager ? (
          <p className={cn('text-meta leading-5', wager.result === 'lost' ? 'text-muted-foreground' : 'text-primary')}>
            {wager.result === 'lost'
              ? lines('이번 주 걸기는 놓쳤어요. 다음 주 월요일에 다시 걸어요.')
              : wager.result === 'won'
                ? '이번 주 지켰어요!'
                : lines(`걸었어요! 일요일까지 하루도 안 빠지면 쉬는 날 카드 1장을 받아요.`)}
          </p>
        ) : canPlace ? (
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            onClick={async () => {
              const w = await placeWager()
              onChange({ ...sp, view: wagerView(sp.days, w) })
            }}
          >
            {sp.freezes >= FREEZE_MAX ? '이번 주 걸기' : '이번 주 걸기, 지키면 쉬는 날 카드 1장'}
          </Button>
        ) : (
          <p className="text-meta text-muted-foreground">{lines('이번 주는 이미 하루 빠졌어요. 다음 주 월요일에 걸 수 있어요.')}</p>
        )}
      </div>

      {/* 쉬는 날 카드 */}
      <p className="flex flex-wrap items-center gap-x-1.5 text-meta text-muted-foreground">
        <Snowflake className="size-4 text-sky-500" aria-hidden />
        <span className="whitespace-nowrap">
          쉬는 날 카드{' '}
          <b className="text-foreground tabular-nums">
            <Fresh k="home.sp.freeze" value={sp.freezes} />
          </b>
          /{FREEZE_MAX}장,
        </span>
        <span className="text-cap whitespace-nowrap">하루 빠지면 저절로 막아 줘요</span>
      </p>
    </div>
  )
}
