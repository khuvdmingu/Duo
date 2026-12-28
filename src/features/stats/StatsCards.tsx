import { useMemo, useState } from 'react'
import { Sheet } from '@/components/ui/sheet'
import { SceneArt } from '@/components/SceneArt'
import { BarChart3, CalendarDays, ChevronLeft, ChevronRight, Clock, HelpCircle, Layers, Sprout, Target, TrendingUp } from 'lucide-react'
import { lines } from '@/components/Lines'
import { BarChart } from '@/components/BarChart'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Emoji } from '@/components/Emoji'
import { dayText } from '@/lib/calendar'
import { scrub } from '@/lib/scrub'
import { cn } from '@/lib/utils'
import { addDays, dayKey } from '@/srs/streak'
import type { Rank } from '@/srs/rank'
import type { Insights } from './insights'

/* 통계 탭 조각들 (말해보카 학습 통계의 기간별 · 학습별 · 어휘력을 1인 앱에 맞게) */

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–')

/** 가볍게 띄우는 설명 창 (? 를 눌렀을 때) */
export function HelpSheet({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <Sheet label={title} onClose={onClose} className="sheet-in flex max-h-[80vh] w-full max-w-[440px] flex-col gap-4 overflow-y-auto rounded-t-sheet border-t bg-card px-5 pt-6 pb-sheet text-note leading-6 break-keep">
        <h2 className="text-lg font-bold">{title}</h2>
        {children}
        <Button size="lg" className="w-full" onClick={onClose}>
          확인
        </Button>
    </Sheet>
  )
}

function HelpButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button aria-label={`${label} 설명`} className="-m-2 rounded-full p-2 text-muted-foreground active:bg-muted" onClick={onClick}>
      <HelpCircle className="size-4" />
    </button>
  )
}

/* ---------------- 기간별 ---------------- */

/** 연간 학습 잔디: 반년씩 두 덩어리, 칸 색은 그날 푼 카드 수 */
export function YearHeatmap({ ins }: { ins: Insights }) {
  const [year, setYear] = useState(new Date().getFullYear())
  // 누르거나 문지른 칸의 날 (12/23: 예전엔 title 말풍선이라 폰에서는 그날 장수를 볼 수 없었다)
  const [picked, setPicked] = useState(dayKey())
  const level = (n: number) => (n === 0 ? 'bg-muted' : n < 10 ? 'bg-primary/30' : n < 30 ? 'bg-primary/55' : n < 60 ? 'bg-primary/80' : 'bg-primary')
  const total = Object.entries(ins.days).filter(([k]) => k.startsWith(String(year))).reduce((a, [, d]) => a + (d.cards ?? 0), 0)
  const studied = Object.entries(ins.days).filter(([k, d]) => k.startsWith(String(year)) && d.cards).length
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <CalendarDays className="size-4 text-primary" aria-hidden />
          연간 학습
        </CardTitle>
        <span className="flex items-center gap-1">
          <button aria-label="이전 해" className="tap-44 rounded-full p-1 text-muted-foreground active:bg-muted" onClick={() => setYear(year - 1)}>
            <ChevronLeft className="size-4" />
          </button>
          <span className="text-sm font-semibold tabular-nums">{year}</span>
          <button aria-label="다음 해" className="tap-44 rounded-full p-1 text-muted-foreground active:bg-muted disabled:opacity-30" disabled={year >= new Date().getFullYear()} onClick={() => setYear(year + 1)}>
            <ChevronRight className="size-4" />
          </button>
        </span>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-meta text-muted-foreground">
          <span className="whitespace-nowrap">
            공부한 날 <b className="text-foreground tabular-nums">{studied}</b>일
          </span>
          {', '}
          <span className="whitespace-nowrap">
            푼 카드 <b className="text-foreground tabular-nums">{total.toLocaleString()}</b>장
          </span>
        </p>
        {[0, 6].map((m0) => (
          <HalfYear key={m0} year={year} m0={m0} days={ins.days} level={level} picked={picked} onPick={setPicked} />
        ))}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-cap text-muted-foreground">
          <span aria-live="polite">
            {picked.startsWith(String(year)) ? (
              <>
                {dayText(picked, true)} <b className="text-foreground tabular-nums">{ins.days[picked]?.cards ?? 0}</b>장
              </>
            ) : (
              '칸을 누르면 그날 장수가 보여요'
            )}
          </span>
          <span className="flex items-center gap-1">
            적게
            {['bg-muted', 'bg-primary/30', 'bg-primary/55', 'bg-primary/80', 'bg-primary'].map((c) => (
              <span key={c} className={cn('size-2.5 rounded-[3px]', c)} />
            ))}
            많이
          </span>
        </div>
      </CardContent>
    </Card>
  )
}

function HalfYear({ year, m0, days, level, picked, onPick }: { year: number; m0: number; days: Insights['days']; level: (n: number) => string; picked: string; onPick: (day: string) => void }) {
  // 월요일부터 시작하는 주 단위 칸
  const start = new Date(year, m0, 1)
  const offset = (start.getDay() + 6) % 7
  const first = addDays(start, -offset)
  const end = new Date(year, m0 + 6, 0)
  const weeks = Math.ceil(((end.getTime() - first.getTime()) / 86_400_000 + 1) / 7)
  const today = dayKey()
  const months = Array.from({ length: 6 }, (_, i) => {
    const m = new Date(year, m0 + i, 1)
    return { label: `${m.getMonth() + 1}월`, col: Math.floor((m.getTime() - first.getTime()) / 86_400_000 / 7) }
  })
  return (
    <div className="flex gap-1.5">
      <div className="grid grid-rows-[1rem_repeat(7,minmax(0,1fr))] gap-[2px] text-cap leading-none text-muted-foreground">
        <span />
        {['월', '', '수', '', '금', '', '일'].map((d, i) => (
          // 글자가 줄 높이를 밀지 않게 높이는 0 (12/28: 글자를 키우면 칸 사이가 세로로 벌어지고 달 이름이 첫 줄에 겹쳤다)
          <span key={i} className="flex h-0 items-center self-center">
            {d}
          </span>
        ))}
      </div>
      <div {...scrub(onPick)} className="grid flex-1 touch-pan-y gap-[2px]" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))`, gridTemplateRows: '1rem repeat(7, auto)' }}>
        {months.map((m) => (
          <span key={m.label} className="text-cap leading-none whitespace-nowrap text-muted-foreground" style={{ gridColumn: m.col + 1, gridRow: 1 }}>
            {m.label}
          </span>
        ))}
        {Array.from({ length: weeks * 7 }, (_, i) => {
          const col = Math.floor(i / 7)
          const row = i % 7
          const d = addDays(first, col * 7 + row)
          const inRange = d >= start && d <= end
          const k = dayKey(d)
          const n = days[k]?.cards ?? 0
          return (
            <span
              key={i}
              data-k={inRange && k <= today ? k : undefined}
              className={cn('aspect-square rounded-[3px]', inRange ? level(n) : 'bg-transparent', inRange && k === picked ? 'ring-2 ring-foreground' : k === today && 'ring-1 ring-foreground')}
              style={{ gridColumn: col + 1, gridRow: row + 2 }}
            />
          )
        })}
      </div>
    </div>
  )
}

/** 학습 시간 · 학습량: 주 · 월 · 년 */
export function PeriodCard({ ins }: { ins: Insights }) {
  const [span, setSpan] = useState<'week' | 'month' | 'year'>('week')
  const [metric, setMetric] = useState<'minutes' | 'cards'>('minutes')
  const bars = ins[span]
  const sumMin = Math.round(bars.reduce((a, b) => a + b.minutes, 0))
  const sumCards = bars.reduce((a, b) => a + b.cards, 0)
  const unit = span === 'year' ? '달' : '날'
  const active = bars.filter((b) => b.cards).length
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3">
        <Segmented
          value={span}
          onChange={setSpan}
          options={[
            ['week', '주'],
            ['month', '월'],
            ['year', '년'],
          ]}
        />
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            {metric === 'minutes' ? <Clock className="size-4 text-primary" aria-hidden /> : <BarChart3 className="size-4 text-primary" aria-hidden />}
            {metric === 'minutes' ? '학습 시간' : '학습량'}
          </CardTitle>
          <Segmented
            small
            value={metric}
            onChange={setMetric}
            options={[
              ['minutes', '시간'],
              ['cards', '카드'],
            ]}
          />
        </div>
        <p className="text-meta text-muted-foreground">
          {sumCards
            ? `합계 ${sumMin}분, ${sumCards.toLocaleString()}장, 공부한 ${unit} 평균 ${active ? Math.round(sumMin / active) : 0}분`
            : '이 기간엔 학습 기록이 없어요.'}
        </p>
      </CardHeader>
      <CardContent>
        {/* 12/12: 기록이 없는 기간이면 빈 막대 대신 빈 달력 그림 */}
        {!sumCards ? (
          <SceneArt name="nolog" className="mx-auto max-w-48" />
        ) : (
          <BarChart
            key={span + metric}
            tickEvery={span === 'month' ? 5 : span === 'year' ? 2 : 1}
            defaultIndex={bars.length - 1}
            bars={bars.map((b) => ({ label: b.label, value: metric === 'minutes' ? b.minutes : b.cards, detail: `${Math.round(b.minutes)}분, 카드 ${b.cards}장` }))}
          />
        )}
      </CardContent>
    </Card>
  )
}

function Segmented<T extends string>({ value, onChange, options, small }: { value: T; onChange: (v: T) => void; options: [T, string][]; small?: boolean }) {
  return (
    <div role="tablist" className={cn('grid rounded-xl bg-muted p-1', small ? 'gap-0.5' : 'gap-1')} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(([v, label]) => (
        <button
          key={v}
          role="tab"
          aria-selected={value === v}
          onClick={() => onChange(v)}
          className={cn('tap-44 rounded-md font-semibold transition-colors', small ? 'px-3 py-1 text-cap' : 'py-1.5 text-meta', value === v ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground')}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/* ---------------- 학습별 ---------------- */

/** 학습 단어 구분 + 복습 정답률 */
export function SplitCard({ ins }: { ins: Insights }) {
  const [help, setHelp] = useState(false)
  const s = ins.split
  const a = ins.reviewAcc
  const rows: [string, number, number, string][] = [
    ['새로 배운 단어', s.learned, s.weekLearned, 'bg-primary'],
    ['이미 아는 단어', s.known, s.weekKnown, 'bg-primary/55'],
    ['복습한 단어', s.reviewed, s.weekReviewed, 'bg-primary/30'],
  ]
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <Target className="size-4 text-primary" aria-hidden />
          학습 단어와 복습 정답률
        </CardTitle>
        <HelpButton label="학습 단어와 복습 정답률" onClick={() => setHelp(true)} />
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-end gap-2">
          <span className="text-3xl font-bold text-primary tabular-nums">{pct(a.ok, a.n)}</span>
          <span className="pb-1 text-meta text-muted-foreground">
            복습 정답률 (최근 30일 {a.n}장{a.hint + a.overdue ? `, 힌트 ${a.hint}, 재도전 ${a.overdue}장 뺌` : ''})
          </span>
        </div>
        <table className="w-full text-sm tabular-nums">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 text-left font-normal">구분</th>
              <th className="py-1 text-right font-normal">전체</th>
              <th className="py-1 text-right font-normal">최근 7일</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, all, week, dot]) => (
              <tr key={label} className="border-t">
                <td className="py-2">
                  <span className={cn('mr-2 inline-block size-2 rounded-full', dot)} />
                  {label}
                </td>
                <td className="py-2 text-right">{all.toLocaleString()}</td>
                <td className="py-2 text-right">{week.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
      {help && (
        <HelpSheet title="학습 단어와 복습 정답률" onClose={() => setHelp(false)}>
          <section className="flex flex-col gap-2">
            <h3 className="font-semibold">처음 본 단어는</h3>
            <p>「모르겠어요」나 「외울게요」로 뜻을 보고 익힌 단어는 <b className="text-primary">새로 배운 단어</b>예요.</p>
            <p>「알 것 같아요」로 맞혔거나 「알아요」를 고른 단어는 <span className="whitespace-nowrap"><b className="text-primary">이미 아는 단어</b>예요.</span></p>
            <h3 className="mt-2 font-semibold">한 번이라도 다시 만난 단어는</h3>
            <p><b className="text-primary">복습한 단어</b>로 세요.</p>
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="font-semibold">복습 정답률</h3>
            <p>복습 카드에서 힌트 없이 맞힌 비율이에요.</p>
            <p>힌트를 보고 답한 카드와, 복습일을 지나쳐서 다시 도전한 <b className="text-primary">재도전</b> 카드는 빼고 계산해요.</p>
          </section>
        </HelpSheet>
      )}
    </Card>
  )
}

/* ---------------- 어휘력 ---------------- */

/** 나의 어휘력: 추정 어휘량 · 어휘 등급 · DET 응시자 중 위치 */
export function MyVocabCard({ rank, onRank, onMeasure }: { rank: Rank; onRank: () => void; onMeasure: () => void }) {
  if (!rank.measured)
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-3 pt-4">
          <Emoji name="trophy" className="size-14 opacity-60 grayscale" />
          <p className="text-body leading-6">「어휘량 재기」를 한 번 하면 내가 아는 어휘 수, 어휘 등급, DET 응시자 중 위치를 보여 줘요.</p>
          <Button onClick={onMeasure}>어휘량 재기</Button>
        </CardContent>
      </Card>
    )
  return (
    <button onClick={onRank} className="flex flex-col gap-4 rounded-lg border border-warning/40 bg-gradient-to-b from-warning/15 to-card p-4 text-left active:scale-[0.99]">
      <span className="flex items-center justify-between">
        <span className="text-body font-semibold">나의 어휘력</span>
        <span className="text-cap text-muted-foreground">{rank.sinceCheck !== null ? `${rank.sinceCheck}일 전 점검` : ''}</span>
      </span>
      <span className="flex items-center gap-4">
        <Emoji name="trophy" className="size-16" />
        <span className="grid flex-1 grid-cols-[repeat(auto-fit,minmax(4rem,1fr))] gap-2 text-center">
          <Stat label="아는 어휘" value={`${rank.words.toLocaleString()}개`} />
          <Stat label="어휘 등급" value={rank.cefr} />
          <Stat label="DET 응시자 중" value={rank.top !== null ? `상위 ${rank.top}%` : '–'} />
        </span>
      </span>
      <span className="flex flex-wrap justify-between gap-x-3 text-cap text-muted-foreground">
        <span>공인 결과가 아닌 추정값이에요</span>
        <span>자세히 보기 ›</span>
      </span>
    </button>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex flex-col gap-0.5">
      <span className="text-lg font-bold whitespace-nowrap tabular-nums">{value}</span>
      <span className="text-cap text-muted-foreground">{label}</span>
    </span>
  )
}

/** 어휘량 추이 (하루 한 번 기록한 추정 어휘량) */
export function MeasureHistory({ ins }: { ins: Insights }) {
  const h = ins.rankHistory.slice(-30)
  if (h.length < 2) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="size-4 text-primary" aria-hidden />
          어휘량 추이 (최근 {h.length}일)
        </CardTitle>
        <p className="text-meta text-muted-foreground">
          {h[0].words.toLocaleString()} → <b className="text-foreground">{h.at(-1)!.words.toLocaleString()}</b>단어 ({h.at(-1)!.words - h[0].words >= 0 ? '+' : ''}
          {(h.at(-1)!.words - h[0].words).toLocaleString()})
        </p>
      </CardHeader>
      <CardContent>
        <BarChart tickEvery={5} defaultIndex={h.length - 1} bars={h.map((x) => ({ label: x.day.slice(5).replace('-', '/'), value: x.words, detail: `${x.words.toLocaleString()}단어${x.top !== null ? `, 상위 ${x.top}%` : ''}` }))} />
      </CardContent>
    </Card>
  )
}

/** 수준별 학습 현황: 배운 · 원래 앎 · 알 가능성 높음 · 모를 가능성 높음 */
export function LevelCard({ ins }: { ins: Insights }) {
  const parts = [
    ['learned', '배운 단어', 'bg-primary'],
    ['knewBefore', '원래 알던 단어', 'bg-primary/60'],
    ['likelyKnown', '안 배웠지만 알 것 같은 단어', 'bg-primary/30'],
    ['unknown', '안 배웠고 모를 것 같은 단어', 'bg-muted'],
  ] as const
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Layers className="size-4 text-primary" aria-hidden />
          수준별 학습 현황 (Oxford 5000)
        </CardTitle>
        <div className="flex flex-col gap-1 text-cap text-muted-foreground">
          {parts.map(([, label, c]) => (
            <span key={label} className="flex items-center gap-2">
              <span className={cn('size-2 rounded-full', c)} />
              {label}
            </span>
          ))}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {ins.levels.map((r) => (
          <div key={r.level} className="flex items-center gap-3">
            <span className="w-7 text-sm font-semibold">{r.level}</span>
            <div className="flex h-3 flex-1 gap-[2px] overflow-hidden rounded-full">
              {parts.map(([k, , c]) =>
                r[k] > 0 ? <span key={k} className={c} style={{ width: `${(r[k] / r.total) * 100}%` }} /> : null,
              )}
            </div>
            <span className="w-20 text-right text-cap text-muted-foreground tabular-nums">
              {r.learned + r.knewBefore}/{r.total}
            </span>
          </div>
        ))}
        <p className="text-cap text-muted-foreground">「알 것 같은 단어」는 마지막 어휘량 재기의 수준별 정답률로 짐작한 수예요.</p>
      </CardContent>
    </Card>
  )
}

/** 숙련도별 학습 현황: 다음 복습까지 간격으로 3단계 + 재도전 */
export function StageCard({ ins }: { ins: Insights }) {
  const [help, setHelp] = useState(false)
  const s = ins.stages
  const total = s.s1 + s.s2 + s.s3 + s.retry
  const rows = [
    ['매우 숙달된 단어', s.s3, 'bg-primary', '121일 뒤~'],
    ['숙달된 단어', s.s2, 'bg-primary/65', '31~120일 뒤'],
    ['아직 서툰 단어', s.s1, 'bg-primary/35', '1~30일 뒤'],
    ['재도전 단어', s.retry, 'bg-warning', '복습일 지남'],
  ] as const
  // 최근 30일 칸을 고정으로 (기록 없는 날은 빈칸)
  const hist = useMemo(() => {
    const by = new Map(ins.stageHistory.map((h) => [h.day, h]))
    return Array.from({ length: 30 }, (_, i) => {
      const day = dayKey(addDays(new Date(), i - 29))
      return by.get(day) ?? { day, s1: 0, s2: 0, s3: 0, retry: 0, notYet: 0 }
    })
  }, [ins])
  const sum = (h: (typeof hist)[number]) => h.s1 + h.s2 + h.s3 + h.retry
  const max = Math.max(1, ...hist.map(sum))
  const [picked, setPicked] = useState(dayKey())
  const pickedDay = hist.find((h) => h.day === picked)
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <Sprout className="size-4 text-primary" aria-hidden />
          숙련도별 학습 현황
        </CardTitle>
        <HelpButton label="숙련도" onClick={() => setHelp(true)} />
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* 날짜별 쌓은 막대 (하루 한 번 기록) */}
        {pickedDay && (
          <p className="text-meta text-muted-foreground" aria-live="polite">
            {dayText(picked, true)} {sum(pickedDay) ? <><b className="text-foreground tabular-nums">{sum(pickedDay).toLocaleString()}</b>개</> : '기록이 없어요'}
          </p>
        )}
        {/* 칸 전체 높이가 눌리게 바깥 칸에 날짜를 단다 (막대가 낮은 날도) */}
        <div {...scrub(setPicked)} className="flex h-24 touch-pan-y gap-[2px]">
          {hist.map((h) => (
            <div key={h.day} data-k={h.day} className={cn('flex h-full flex-1 items-end transition-opacity', h.day !== picked && 'opacity-60')}>
              <div className="flex w-full flex-col-reverse overflow-hidden rounded-t-[3px]" style={{ height: `${(sum(h) / max) * 100}%` }}>
                {(
                  [
                    [h.s3, 'bg-primary'],
                    [h.s2, 'bg-primary/65'],
                    [h.s1, 'bg-primary/35'],
                    [h.retry, 'bg-warning'],
                  ] as const
                ).map(([n, c], i) => (n ? <span key={i} className={c} style={{ flexGrow: n }} /> : null))}
              </div>
            </div>
          ))}
        </div>
        <ul className="flex flex-col gap-2 text-sm">
          {rows.map(([label, n, c, cycle]) => (
            <li key={label} className="flex items-center gap-2">
              <span className={cn('size-2 rounded-full', c)} />
              <span className="flex-1">{label}</span>
              <span className="text-cap text-muted-foreground">{cycle}</span>
              <b className="w-12 text-right tabular-nums">{n.toLocaleString()}</b>
            </li>
          ))}
        </ul>
        <p className="flex items-center justify-between border-t pt-3 text-body font-semibold">
          총 학습 단어 <span className="tabular-nums">{total.toLocaleString()}개</span>
        </p>
        {s.notYet > 0 && <p className="-mt-2 text-cap text-muted-foreground">이 밖에 첫 복습을 기다리는 단어 {s.notYet}개 (「알아요」 확인 등)</p>}
      </CardContent>
      {help && (
        <HelpSheet title="숙련도 단계" onClose={() => setHelp(false)}>
          <p>{lines('학습 단어는 뜻 카드의 다음 복습 예정일까지 남은 간격으로 세 단계로 나눠요. 기억이 단단할수록 복습 간격이 길어져요.')}</p>
          <ul className="flex flex-col gap-1">
            <li>1단계 아직 서툰 단어: 1~30일 뒤 복습</li>
            <li>2단계 숙달된 단어: 31~120일 뒤 복습</li>
            <li>3단계 매우 숙달된 단어: 121일 뒤~</li>
          </ul>
          <p>
            <b className="text-warning">재도전 단어</b>는 복습 예정일을 지나쳐서 다시 도전해야 하는 단어예요.
            <br />
            이 단어의 답은 복습 정답률에 넣지 않아요.
          </p>
        </HelpSheet>
      )}
    </Card>
  )
}
