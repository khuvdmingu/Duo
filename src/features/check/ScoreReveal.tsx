import { Burst, useBeat } from '@/components/beat/Beat'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Progress } from '@/components/ui/progress'
import { Emoji } from '@/components/Emoji'
import { Confetti } from '@/components/Confetti'
import { KiwiStage, type KiwiPool } from '@/components/KiwiStage'
import { getKV } from '@/db/db'
import { sfx } from '@/lib/sfx'
import { cn } from '@/lib/utils'
import { DET_MEAN, type Rank } from '@/srs/rank'
import { cheerOf, halfWidth, isDown, isUp, moodOf, trendOf, type SessionStats, type Trend } from './scoreFx'

/*
 * 거르기·어휘량 재기 결과의 점수 연출 (12/9 사용자 요청)
 * - 위: 캐릭터가 「두구두구」 하는 동안 숫자가 전 점수에서 새 점수로 세어지고(똑딱 소리), 다 세면 오르내림에 맞춘 소리·동작·꽃가루·응원
 * - 아래 「숫자로 보기」: 이번 판 수준별 결과, 95% 범위, 다음 등급 확률, DET 평균과 비교, 30일 추세와 다음 등급까지 예상
 * 「움직임 줄이기」면 세지 않고 바로 보여 준다 (꽃가루도 Confetti 가 알아서 안 뿌림)
 */

type Kind = 'placement' | 'screening' | 'study'
const COUNT_MS = 1400
const START_DELAY = 450
const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** from → to 로 세는 숫자. 세는 동안 onStep(0~7), 다 세면 onDone 한 번 */
function useCountUp(from: number, to: number, onStep: (i: number) => void, onDone: () => void, delay = START_DELAY) {
  const [v, setV] = useState(from)
  const [going, setGoing] = useState(false)
  const cb = useRef({ onStep, onDone })
  cb.current = { onStep, onDone }
  useEffect(() => {
    if (reduced() || from === to) {
      setV(to)
      setGoing(true)
      const t = setTimeout(() => cb.current.onDone(), from === to ? delay : 0)
      return () => clearTimeout(t)
    }
    let raf = 0
    let last = -1
    const timer = setTimeout(() => {
      setGoing(true)
      const t0 = performance.now()
      const f = (t: number) => {
        const u = Math.min(1, (t - t0) / COUNT_MS)
        const e = 1 - (1 - u) ** 3
        setV(Math.round(from + (to - from) * e))
        const k = Math.floor(u * 8)
        if (k > last && k < 8) {
          last = k
          cb.current.onStep(k)
        }
        if (u < 1) raf = requestAnimationFrame(f)
        else cb.current.onDone()
      }
      raf = requestAnimationFrame(f)
    }, delay)
    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(raf)
    }
  }, [from, to, delay])
  return { v, going }
}

/**
 * compact (12/9 학습 끝 화면): 위에 이미 친구·꽃가루·축하 소리가 있어서 캐릭터와 꽃가루는 빼고, 축하 소리가 끝난 뒤(delay)에 세기 시작한다
 */
export function ScoreReveal({ before, after, kind, compact = false, delay }: { before: Rank | null; after: Rank; kind: Kind; compact?: boolean; delay?: number }) {
  const prev = before?.measured ? before : null
  const mood = moodOf(prev, after)
  const cheer = useMemo(() => cheerOf(mood, prev, after, kind, Date.now()), []) // eslint-disable-line react-hooks/exhaustive-deps
  const up = isUp(mood)
  const down = isDown(mood)
  const d = prev ? after.words - prev.words : 0
  const [done, setDone] = useState(false)
  const beat = useBeat()
  const { v, going } = useCountUp(
    prev ? prev.words : 0,
    after.words,
    (i) => sfx.tick(i, !down),
    () => {
      setDone(true)
      if (mood === 'tierUp') sfx.levelUp()
      else if (up) sfx.scoreUp(mood === 'bigUp' || mood === 'first')
      else if (down) sfx.scoreDown()
      else sfx.steady()
    },
    delay ?? (compact ? 1100 : START_DELAY),
  )
  const pool: KiwiPool = mood === 'tierUp' || mood === 'bigUp' ? 'combo' : up ? 'gladhop' : 'study'
  // 등급 막대: 같은 등급이면 전 자리에서, 올라왔으면 0 에서, 내려왔으면 끝에서 출발
  const startIn = prev ? (prev.tier.key === after.tier.key ? prev.inTier : up ? 0 : 1) : 0
  const pct = (x: number) => `${Math.round(Math.max(0, Math.min(1, x)) * 100)}%`
  const dPlace = prev?.place != null && after.place != null ? prev.place - after.place : null

  return (
    <div className={cn('relative flex w-full flex-col items-center gap-1 overflow-hidden rounded-2xl border bg-card px-4 pb-4 text-center', compact ? 'pt-4' : 'pt-2')}>
      {done && (mood === 'tierUp' || (!compact && (mood === 'bigUp' || mood === 'first' || mood === 'up'))) && <Confetti burst={mood === 'tierUp' ? 180 : mood === 'up' ? 45 : 110} />}
      {!compact && <KiwiStage
        count={1}
        mood={up ? 'joy' : down ? 'think' : 'nod'}
        pool={pool}
        react={done ? { pool, id: 1 } : undefined}
        say={done ? cheer.say : going ? '두구두구…' : undefined}
        height={92}
        className="-mb-1 w-full max-w-64"
      />}
      {done && mood === 'tierUp' && (
        <span className="flex items-center gap-1.5 rounded-full bg-warning/15 px-3 py-1 text-note font-bold text-warning motion-safe:animate-[banner-pop_0.55s_ease-out]">
          <Emoji name={after.tier.emoji} className="size-5" /> {after.tier.name} 승급!
        </span>
      )}
      <span className="text-meta text-muted-foreground">추정 어휘, Oxford 5000 기준</span>
      <div
        key={done ? 'end' : 'run'}
        className={cn('relative flex items-baseline gap-1.5', done && up && 'motion-safe:animate-[score-pop_0.5s_ease-out]', done && down && 'motion-safe:animate-[score-sink_0.7s_ease-out]')}
      >
        {/* 다 센 순간 (12/27): 올랐으면 숫자 둘레로 조각이 터진다. 승급이면 더 많이, 더 멀리 */}
        {done && up && <Burst on={beat} at={0} n={mood === 'tierUp' ? 10 : 6} dist={mood === 'tierUp' ? 96 : 64} ring={mood === 'tierUp'} color="var(--success)" />}
        <span className="text-5xl font-bold tabular-nums">{v.toLocaleString()}</span>
        <span className="text-body font-semibold text-muted-foreground">단어</span>
      </div>
      <div className="flex h-7 items-center">
        {done &&
          (prev ? (
            <span
              className={cn(
                'flex items-center gap-1 rounded-full px-2.5 py-0.5 text-note font-bold tabular-nums motion-safe:animate-[delta-in_0.45s_ease-out]',
                up ? 'bg-success/15 text-success' : down ? 'bg-danger-soft text-danger' : 'bg-muted text-muted-foreground',
              )}
            >
              <span className={cn(up && 'motion-safe:animate-[arrow-bob_0.6s_ease-in-out_3]', down && 'motion-safe:animate-[arrow-dip_0.6s_ease-in-out_2]')}>{up ? '▲' : down ? '▼' : '='}</span>
              {d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '0'}
            </span>
          ) : (
            <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-meta font-semibold text-primary motion-safe:animate-[delta-in_0.45s_ease-out]">첫 기록</span>
          ))}
      </div>
      <p className={cn('min-h-12 px-2 text-body leading-6 font-semibold', !done && 'invisible')}>{cheer.line}</p>

      {/* 등급 막대: 지금 등급에서 다음 등급까지 */}
      <div className="mt-1 flex w-full flex-col gap-1.5">
        <div className="flex items-center justify-between text-meta">
          <span className="flex items-center gap-1 font-semibold">
            <Emoji name={after.tier.emoji} className="size-5" />
            {after.tier.name} <span className="font-normal text-muted-foreground">{after.cefr}</span>
          </span>
          <span className="text-muted-foreground">{after.next ? `${after.next.name}까지 ${after.toNext.toLocaleString()}단어` : '가장 높은 등급'}</span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-[width] ease-out motion-reduce:transition-none" style={{ width: pct(going ? after.inTier : startIn), transitionDuration: `${COUNT_MS}ms` }} />
        </div>
      </div>

      {after.det !== null && (
        <div className={cn('mt-2 grid w-full grid-cols-2 gap-2 text-left transition-opacity duration-500', done ? 'opacity-100' : 'opacity-0')}>
          <div className="flex flex-col rounded-lg bg-secondary/50 px-3 py-2">
            <span className="text-cap text-muted-foreground">비슷한 DET 점수</span>
            <span className="text-lead font-bold tabular-nums">
              {prev?.det != null && prev.det !== after.det && <span className="text-meta font-semibold text-muted-foreground">{prev.det} → </span>}
              {after.det}점
            </span>
          </div>
          <div className="flex flex-col rounded-lg bg-secondary/50 px-3 py-2">
            <span className="text-cap text-muted-foreground">응시자 중 상위</span>
            <span className="text-lead font-bold tabular-nums">
              {prev?.topExact != null && prev.topExact !== after.topExact && <span className="text-meta font-semibold text-muted-foreground">{prev.topExact.toFixed(1)} → </span>}
              {after.topExact?.toFixed(1)}%
            </span>
          </div>
          {after.place !== null && (
            <p className="col-span-2 text-center text-meta text-muted-foreground">
              DET 응시자 1,000명 중 <b className="text-foreground tabular-nums">{after.place}등</b>
              {dPlace ? <span className={dPlace > 0 ? 'text-success' : 'text-danger'}> ({Math.abs(dPlace)}명{dPlace > 0 ? ' 제침' : '에게 잠깐 밀림'})</span> : null}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

/** 「숫자로 보기」: 연출 아래에 붙는 통계 */
export function ScoreStats({ before, after, kind, session }: { before: Rank | null; after: Rank; kind: Kind; session?: SessionStats }) {
  const prev = before?.measured ? before : null
  const [trend, setTrend] = useState<Trend | null>(null)
  useEffect(() => {
    void getKV<{ day: string; words: number }[]>('rankHistory', []).then((h) => setTrend(trendOf(h, after.toNext)))
  }, [after.toNext])
  const hwA = halfWidth(after)
  const hwB = prev ? halfWidth(prev) : null
  const d = prev ? after.words - prev.words : 0
  const pct = (x: number) => `${Math.round(x * 100)}%`
  const sameNext = prev?.next && after.next && prev.next.key === after.next.key && prev.nextProb !== null

  const rangeNote =
    !prev || hwB === null
      ? '거르고 복습할수록 이 범위가 좁아져요'
      : kind === 'screening'
        ? hwB - hwA >= 3
          ? `±${hwB} → ±${hwA}단어. 거른 만큼 추정이 실제 기록으로 바뀌어서 좁아졌어요`
          : '거르고 복습할수록 이 범위가 좁아져요'
        : Math.abs(d) > hwA
          ? `이번 변화(${d > 0 ? '+' : ''}${d})는 범위(±${hwA})를 넘는 뚜렷한 변화예요`
          : `이번 변화(${d > 0 ? '+' : ''}${d})는 범위(±${hwA}) 안이에요. 다음 재기에서 한 번 더 보면 확실해요`

  return (
    <div className="flex flex-col gap-4 rounded-lg border bg-card px-4 py-4 text-note">
      <span className="font-semibold">📊 숫자로 보기</span>

      {session && (
        <div className="flex flex-col gap-2">
          <span className="text-meta text-muted-foreground">이번 판, 수준별로 안 단어</span>
          {session.byLevel.map((x) => (
            <div key={x.level} className="flex items-center gap-3">
              <span className="w-8 text-meta font-semibold">{x.level}</span>
              <Progress label={null} value={x.n ? x.ok / x.n : 0} className="h-2.5" />
              <span className="w-20 text-right text-meta tabular-nums">
                {x.ok}/{x.n} <span className="text-muted-foreground">{pct(x.n ? x.ok / x.n : 0)}</span>
              </span>
            </div>
          ))}
          <span className="text-cap text-muted-foreground">한 단어에 평균 {(session.avgMs / 1000).toFixed(1)}초 걸렸어요</span>
        </div>
      )}

      <Row label="실제 어휘량 범위 (95% 확률)" value={`${after.low.toLocaleString()}–${after.high.toLocaleString()}단어`} note={rangeNote} />

      {after.next && after.nextProb !== null && (
        <Row
          label={`지금 ${after.next.name} 이상일 확률`}
          value={sameNext ? `${pct(prev!.nextProb!)} → ${pct(after.nextProb)}` : pct(after.nextProb)}
          note={after.nextProb >= 0.5 ? '절반을 넘었어요. 다음 재기에서 승급이 보일 수 있어요' : `${after.next.name}까지 ${after.toNext.toLocaleString()}단어 남았어요`}
        />
      )}

      {after.det !== null && (
        <Row
          label="DET 응시자 평균보다"
          value={`${Math.abs(Math.round((after.det - DET_MEAN) * 10) / 10)}점 ${after.det - DET_MEAN >= 0 ? '높아요' : '낮아요'}`}
          note={`평균 ${DET_MEAN.toFixed(1)}점 (2024.7–2025.6 응시자). 어휘만 본 추정이라 실제 시험과는 달라요`}
        />
      )}

      <div className="flex flex-col gap-2">
        <span className="text-meta text-muted-foreground">최근 30일 추정 어휘</span>
        {trend && trend.points.length >= 2 ? (
          <>
            <Sparkline points={trend.points} />
            <span className="text-meta leading-5">
              {trend.perDay !== 0 ? (
                <>
                  하루 평균 <b className={trend.perDay > 0 ? 'text-success' : 'text-danger'}>{trend.perDay > 0 ? '+' : ''}{trend.perDay}단어</b>
                  {trend.daysToNext !== null && after.next && <>, 이 속도면 {after.next.name}까지 약 <b>{trend.daysToNext}일</b></>}
                </>
              ) : (
                <span className="text-muted-foreground">기록이 며칠 더 쌓이면 하루 몇 단어씩 느는지 보여요</span>
              )}
            </span>
          </>
        ) : (
          <span className="text-meta text-muted-foreground">오늘이 첫 기록이에요. 며칠 쌓이면 여기 선이 그려져요</span>
        )}
      </div>
    </div>
  )
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-meta text-muted-foreground">{label}</span>
        <span className="font-semibold tabular-nums">{value}</span>
      </div>
      {note && <span className="text-cap leading-5 text-muted-foreground">{note}</span>}
    </div>
  )
}

/** 30일 추세 선 (한 줄). 누르거나 끌면 그날 값이 보인다 */
function Sparkline({ points }: { points: { t: number; words: number }[] }) {
  const [sel, setSel] = useState<number | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const t0 = points[0].t
  const t1 = points.at(-1)!.t
  let lo = Math.min(...points.map((p) => p.words))
  let hi = Math.max(...points.map((p) => p.words))
  if (hi - lo < 20) {
    const mid = (hi + lo) / 2
    lo = mid - 10
    hi = mid + 10
  }
  const pad = (hi - lo) * 0.15
  lo -= pad
  hi += pad
  const X = (t: number) => (t1 === t0 ? 50 : ((t - t0) / (t1 - t0)) * 100)
  const Y = (w: number) => 100 - ((w - lo) / (hi - lo)) * 100
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(2)},${Y(p.words).toFixed(2)}`).join(' ')
  const day = (t: number) => `${new Date(t).getMonth() + 1}/${new Date(t).getDate()}`
  const pickAt = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const x = ((clientX - r.left) / r.width) * 100
    let best = 0
    for (let i = 1; i < points.length; i++) if (Math.abs(X(points[i].t) - x) < Math.abs(X(points[best].t) - x)) best = i
    setSel(best)
  }
  const shown = sel ?? points.length - 1
  const p = points[shown]
  const first = points[0]
  const last = points.at(-1)!
  return (
    <div className="flex flex-col gap-1">
      <div
        ref={ref}
        role="img"
        aria-label={`${day(first.t)} ${first.words.toLocaleString()}단어에서 ${day(last.t)} ${last.words.toLocaleString()}단어로`}
        className="relative mt-7 h-16 w-full touch-none select-none"
        onPointerDown={(e) => pickAt(e.clientX)}
        onPointerMove={(e) => (e.buttons || e.pointerType === 'mouse') && pickAt(e.clientX)}
        onPointerLeave={() => setSel(null)}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible text-primary">
          <path d={d} fill="none" stroke="currentColor" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
          {sel !== null && <line x1={X(p.t)} x2={X(p.t)} y1={0} y2={100} stroke="var(--border)" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
        </svg>
        <span
          className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-card"
          style={{ left: `${X(p.t)}%`, top: `${Y(p.words)}%` }}
        />
        <span
          className="absolute rounded-md border bg-card px-1.5 py-0.5 text-cap whitespace-nowrap tabular-nums shadow-sm"
          style={{ left: `${Math.min(82, Math.max(18, X(p.t)))}%`, top: `${Y(p.words)}%`, transform: 'translate(-50%, calc(-100% - 8px))' }}
        >
          {day(p.t)}, {p.words.toLocaleString()}단어
        </span>
      </div>
      <div className="flex justify-between text-cap text-muted-foreground tabular-nums">
        <span>{day(first.t)}</span>
        <span>{day(last.t)}</span>
      </div>
    </div>
  )
}
