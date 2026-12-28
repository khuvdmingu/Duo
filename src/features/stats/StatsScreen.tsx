import { useEffect, useState } from 'react'
import { Rise, useBeat } from '@/components/beat/Beat'
import { BookOpenCheck, CalendarClock, CalendarDays, CalendarRange, ChevronDown, Clock, Layers, Sparkles, Trophy, type LucideIcon } from 'lucide-react'
import { PatternTab } from './PatternTab'
import { BarChart } from '@/components/BarChart'
import { Button } from '@/components/ui/button'
import { ReportCard } from './ReportCard'
import { ComposeStatsCard } from '@/features/compose/ComposeStatsCard'
import { GoalForecastCard } from './GoalForecastCard'
import { TopBar } from '@/components/TopBar'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { beatOn } from '@/components/beat/cue'
import { cn } from '@/lib/utils'
import { computeRank, type Rank } from '@/srs/rank'
import { loadStats, type Stats } from './stats'
import { loadInsights, type Insights } from './insights'
import { WordMapCard } from './WordMapCard'
import { LevelCard, MeasureHistory, MyVocabCard, PeriodCard, SplitCard, StageCard, YearHeatmap } from './StatsCards'

/*
 * 학습 통계: 말해보카처럼 세 탭
 * - 기간별: 연간 잔디 · 주/월/년 학습 시간·학습량 · 요일별 평균 · 복습 예보
 * - 학습별: 복습 정답률 · 학습 단어 구분 · 카드 종류별 · 시간대별 · Claude 에게 데이터 보내기
 * - 어휘력: 나의 어휘력 · 어휘량 추이 · 수준별 학습 현황 · 숙련도별 학습 현황
 * - 내 패턴: 알 확률·약한 묶음·시간대·지치는 지점·카드 종류·안다고 한 단어 확인 (srs/model.ts)
 */
const SKILL_KO = { meaning: '뜻', spelling: '빈칸 문장', listening: '듣기', sense: '다른 뜻' } as const
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–')
type Tab = 'period' | 'study' | 'vocab' | 'pattern'
const TABS: [Tab, string, LucideIcon][] = [
  ['period', '기간별', CalendarDays],
  ['study', '학습별', BookOpenCheck],
  ['vocab', '어휘력', Trophy],
  ['pattern', '내 패턴', Sparkles],
]

export function StatsScreen({ onExit, onRank, onMeasure }: { onExit: () => void; onRank?: () => void; onMeasure?: () => void }) {
  const [s, setS] = useState<Stats | null>(null)
  const [ins, setIns] = useState<Insights | null>(null)
  const [rank, setRank] = useState<Rank | null>(null)
  const [tab, setTab] = useState<Tab>(() => {
    try {
      return (sessionStorage.getItem('statsTab') as Tab) || 'period'
    } catch {
      return 'period'
    }
  })
  useEffect(() => {
    void loadStats(14).then(setS)
    void loadInsights().then(setIns)
    void computeRank().then(setRank)
  }, [])
  const pick = (t: Tab) => {
    setTab(t)
    try {
      sessionStorage.setItem('statsTab', t)
    } catch {
      // 저장 못 해도 괜찮다
    }
  }

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="학습 통계" onBack={onExit} />
      {/* 윗줄은 상태 표시줄만큼 더 높다: 그만큼 내려서 붙인다 (12/24 QA: 아이폰에서 탭이 윗줄 뒤로 들어갔다) */}
      <div role="tablist" className="sticky top-[calc(env(safe-area-inset-top)+3.5rem)] @container z-10 mx-4 mt-2 mb-3 grid grid-cols-4 gap-1 rounded-xl bg-muted p-1">
        {TABS.map(([t, label, Icon]) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => pick(t)}
            className={cn('flex min-h-11 items-center justify-center gap-1 rounded-inner py-1 text-balance text-meta leading-tight font-semibold transition-colors', tab === t ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground')}
          >
            {/* 글자를 크게 하면 그림을 빼서 이름 넷이 들어가게 (12/28) */}
            <Icon className={cn('hidden size-4 shrink-0 @min-[18rem]:block', tab === t && 'text-primary')} aria-hidden />
            {label}
          </button>
        ))}
      </div>
      {!s || !ins ? (
        <p className="p-8 text-muted-foreground">불러오는 중…</p>
      ) : (
        <div className="flex flex-col gap-3 px-4 pb-8">
          {tab === 'period' && (
            <>
              <YearHeatmap ins={ins} />
              <PeriodCard ins={ins} />
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <CalendarRange className="size-4 text-primary" aria-hidden />
                    요일별 하루 평균 (최근 8주)
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {s.monthBest ? `한 달 최고 기록: ${s.monthBest.label} 하루 ${s.monthBest.cards}장` : '공부한 날이 쌓이면 한 달 최고 기록을 보여 줘요.'}
                  </p>
                </CardHeader>
                <CardContent>
                  <BarChart defaultIndex={new Date().getDay()} bars={s.weekdays.map((w) => ({ label: w.label, value: w.avg, detail: `평균 ${w.avg}장, 공부한 날 ${w.studied}/${w.total}` }))} />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <CalendarClock className="size-4 text-primary" aria-hidden />
                    앞으로 7일 복습 예정
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <BarChart defaultIndex={0} bars={s.forecast.map((f) => ({ label: f.label, value: f.cards, detail: `복습 ${f.cards}장 예정` }))} />
                </CardContent>
              </Card>
              <DayTable s={s} />
            </>
          )}

          {tab === 'study' && (
            <>
              {/* 글자를 크게 하면 두 칸씩: 숫자가 「64/0」처럼 가운데서 끊겼다 (12/28) */}
              <div className="grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-2">
                <Tile label="누적 답한 카드" value={s.totalCards.toLocaleString()} i={0} />
                <Tile label="답한 시간" value={`${s.totalMinutes}분`} i={1} />
                <Tile label="복습 정답률" value={pct(ins.reviewAcc.ok, ins.reviewAcc.n)} i={2} />
              </div>
              <SplitCard ins={ins} />
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Layers className="size-4 text-primary" aria-hidden />
                    카드 종류별 (최근 30일)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground">
                      <tr>
                        <th className="py-1 text-left font-normal">종류</th>
                        <th className="py-1 text-right font-normal">카드</th>
                        <th className="py-1 text-right font-normal">정답률</th>
                        <th className="py-1 text-right font-normal">답한 시간(중앙값)</th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {s.skills.map((k) => (
                        <tr key={k.skill} className="border-t">
                          <td className="py-2">{SKILL_KO[k.skill]}</td>
                          <td className="py-2 text-right">{k.cards}</td>
                          <td className="py-2 text-right">{pct(k.correct, k.cards)}</td>
                          <td className="py-2 text-right">{k.cards ? `${(k.medianMs / 1000).toFixed(1)}초` : '–'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Clock className="size-4 text-primary" aria-hidden />
                    시간대별 푼 카드 (최근 30일)
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {s.bestHour
                      ? `정답률이 가장 높은 시간: ${s.bestHour.hour}시 (${pct(s.bestHour.correct, s.bestHour.cards)})`
                      : '시간대별로 20장 넘게 쌓이면 공부가 가장 잘 되는 시간을 알려 줘요.'}
                  </p>
                </CardHeader>
                <CardContent>
                  <BarChart
                    tickEvery={6}
                    defaultIndex={s.bestHour?.hour ?? new Date().getHours()}
                    bars={s.hours.map((h) => ({ label: `${h.hour}시`, value: h.cards, detail: `카드 ${h.cards}장, 정답률 ${pct(h.correct, h.cards)}` }))}
                  />
                </CardContent>
              </Card>
              <ComposeStatsCard />
              <ReportCard />
            </>
          )}

          {tab === 'pattern' && <PatternTab />}
          {tab === 'vocab' && (
            <>
              {rank && <MyVocabCard rank={rank} onRank={() => onRank?.()} onMeasure={() => onMeasure?.()} />}
              <WordMapCard />
              <GoalForecastCard />
              <MeasureHistory ins={ins} />
              <LevelCard ins={ins} />
              <StageCard ins={ins} />
              {onMeasure && (
                <Button size="lg" onClick={onMeasure}>
                  어휘량 재기
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}

function DayTable({ s }: { s: Stats }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-lg border bg-card px-4 text-sm">
      <button type="button" aria-expanded={open} className="flex min-h-14 w-full items-center justify-between gap-2 text-left font-semibold" onClick={() => setOpen((o) => !o)}>
        날짜별 기록 표 (최근 14일)
        <ChevronDown className={cn('size-5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <table className={cn('mb-4 w-full tabular-nums', beatOn() && 'bt-open')}>
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 text-left font-normal">날짜</th>
              <th className="py-1 text-right font-normal">카드</th>
              <th className="py-1 text-right font-normal">정답률</th>
              <th className="py-1 text-right font-normal">새 단어</th>
              <th className="py-1 text-right font-normal">분</th>
            </tr>
          </thead>
          <tbody>
            {[...s.days].reverse().map((d) => (
              <tr key={d.key} className="border-t">
                <td className="py-2">{d.label}</td>
                <td className="py-2 text-right">{d.cards}</td>
                <td className="py-2 text-right">{pct(d.correct, d.cards)}</td>
                <td className="py-2 text-right">{d.newWords}</td>
                <td className="py-2 text-right">{Math.round(d.minutes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

/** i = 차례로 올라오는 순서 (12/27) */
function Tile({ label, value, i }: { label: string; value: string; i: number }) {
  return (
    <Rise on={useBeat()} at={60 + i * 70} className="rounded-lg border bg-card px-3 py-3">
      <p className="text-xl font-bold whitespace-nowrap tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </Rise>
  )
}
