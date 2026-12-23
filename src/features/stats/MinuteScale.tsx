import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { lines } from '@/components/Lines'
import { cn } from '@/lib/utils'
import type { GoalForecast } from '@/srs/forecast'
import { goalMinutes, minTicks, pctTicks, scaleAt, xOf, type ScalePoint } from '@/srs/forecastScale'

/*
 * 「하루 시간을 바꾸면」 눈금 (12/23, 사용자: 「우리 앱에 노모그램 기법 적용이 가능할까?」): 목표 예상 카드 안에 넣는다.
 * 노모그램의 양쪽 눈금 한 줄 — 위쪽은 하루 공부 시간(고른 간격), 아래쪽은 목표 날짜의 달성률(고르지 않은 간격).
 * 손잡이를 끌면 읽는 선이 따라가고 윗줄 글이 바뀐다. 거꾸로 읽기(목표 비율이면 몇 분)는 아래 단추가 대신 한다.
 * - 누르는 곳은 보이지 않는 range 막대(키보드 · 화면 읽기 그대로), 보이는 것은 그 밑에 직접 그린다.
 *   range 의 손잡이 폭을 1.75rem 으로 정해 두고 막대를 양옆으로 그 절반씩 넓혀서, 손잡이 가운데가 눈금의 0%~100% 를 그대로 오간다.
 * - 눈금 글이 서로 안 붙게 자리 간격(gap)을 앱 글자 크기에 맞춰 벌린다: 100% 면 눈금 길이의 10.5%, 150% 면 16% (폭 360 기준).
 * - 값은 몇 번 굴린 점을 곧게 이은 어림이다 (srs/forecastScale.ts).
 */
const pctText = (x: number) => `${Math.round(x * 100)}%`
const about = (n: number) => (Math.round(n / 10) * 10).toLocaleString()

export function MinuteScale({ f, scale }: { f: GoalForecast; scale: ScalePoint[] }) {
  const id = useId()
  const hi = scale[scale.length - 1].min
  const top = scale[scale.length - 1].pct
  /** 하루 몫을 다 하는 시간: 여기부터는 더 오르지 않는다 */
  const capMin = scale.find((p) => p.pct >= top)!.min
  const avail = Math.min(hi, Math.max(0, f.availMin))
  const [min, setMin] = useState(avail)
  const at = scaleAt(scale, min)
  const goalMin = goalMinutes(scale, f.goalRatio)
  const left = (m: number) => `${xOf(scale, m) * 100}%`
  const reach = at.pct >= f.goalRatio
  // 앱 글자 크기(설정 「글자, 보기」)는 html 글자 크기로 걸린다
  const [gap] = useState(() => Math.min(0.2, Math.max(0.105, (0.105 * parseFloat(getComputedStyle(document.documentElement).fontSize)) / 16)))
  const mTicks = minTicks(hi, gap)
  const pTicks = pctTicks(scale, gap)
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3">
      <h3 id={id} className="text-note font-semibold">
        하루 시간을 바꾸면
      </h3>
      {/* 두 줄로 고정: 한 줄에 두면 폭 360 에서 「를 알아요」만 다음 줄로 넘어간다 */}
      <p className="text-note leading-7">
        {min === 0 ? (
          '공부를 안 하면'
        ) : (
          <>
            하루 <b className="text-big tabular-nums">{min}분</b>씩 하면
          </>
        )}
        <br />
        목표 단어의{' '}
        {/* 글자를 키워 줄이 넘칠 때 숫자와 조사가 갈리지 않게 */}
        <span className="whitespace-nowrap">
          <b className={cn('text-big tabular-nums', reach ? 'text-success' : 'text-warning')}>{pctText(at.pct)}</b>를 알아요.
        </span>
      </p>
      <p className="text-cap leading-5 text-muted-foreground">
        {lines(
          [
            `목표 날짜까지 새 단어 약 ${about(at.newWords)}개를 배워요.`,
            at.backlog >= 20 ? `그날 복습 약 ${about(at.backlog)}장이 밀려 있어요.` : '',
            min >= capMin ? `하루 몫(새 단어 ${f.dailyNew}개와 복습)을 다 하는 시간이라 더 늘려도 오르지 않아요.` : '',
          ]
            .filter(Boolean)
            .join(' '),
        )}
      </p>

      <div className="relative mx-3.5 mt-1">
        {/* 위쪽 눈금: 하루 분 */}
        <div className="relative h-5" aria-hidden="true">
          {mTicks.map((m) => (
            <span key={m} className="absolute bottom-0 -translate-x-1/2 text-cap leading-5 whitespace-nowrap text-muted-foreground tabular-nums" style={{ left: left(m) }}>
              {m === hi ? `${m}분` : m}
            </span>
          ))}
        </div>
        <div className="relative h-11">
          <input
            type="range"
            min={0}
            max={hi}
            step={1}
            value={min}
            onChange={(e) => setMin(Number(e.target.value))}
            aria-label="하루 공부 시간"
            aria-valuetext={`하루 ${min}분, 목표 단어의 ${pctText(at.pct)}`}
            className="peer absolute inset-y-0 -left-3.5 z-10 m-0 h-full w-[calc(100%+1.75rem)] cursor-pointer touch-pan-y appearance-none bg-transparent opacity-0 [&::-moz-range-thumb]:size-7 [&::-moz-range-thumb]:border-0 [&::-webkit-slider-thumb]:size-7 [&::-webkit-slider-thumb]:appearance-none"
          />
          {/* 가운데 줄과 눈금 금 */}
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-muted-foreground/50" />
          {mTicks.map((m) => (
            <div key={`m${m}`} className="pointer-events-none absolute bottom-1/2 h-2 w-px -translate-x-1/2 bg-muted-foreground/70" style={{ left: left(m) }} />
          ))}
          {pTicks.map((t) => (
            <div key={`p${t.x}`} className="pointer-events-none absolute top-1/2 h-2 w-px -translate-x-1/2 bg-muted-foreground/70" style={{ left: `${t.x * 100}%` }} />
          ))}
          {/* 요즘 하루 평균 · 목표에 닿는 자리 */}
          <div className="pointer-events-none absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground bg-card" style={{ left: left(avail) }} />
          {goalMin !== null && goalMin > 0 && (
            <div className="pointer-events-none absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-success" style={{ left: left(goalMin) }} />
          )}
          {/* 읽는 선과 손잡이 */}
          <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-primary/70" style={{ left: left(min) }} />
          <div
            className="pointer-events-none absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary shadow-md peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
            style={{ left: left(min) }}
          />
        </div>
        {/* 아래쪽 눈금: 달성률 (자리가 고르지 않다) */}
        <div className="relative h-5" aria-hidden="true">
          {pTicks.map((t, i, all) => (
            <span key={t.x} className="absolute top-0 -translate-x-1/2 text-cap leading-5 whitespace-nowrap text-muted-foreground tabular-nums" style={{ left: `${t.x * 100}%` }}>
              {i === all.length - 1 ? pctText(t.pct) : Math.round(t.pct * 100)}
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" className="rounded-full font-medium" onClick={() => setMin(avail)}>
          <span className="size-3 shrink-0 rounded-full border-2 border-foreground" aria-hidden="true" />
          {f.minBasis === 'avg14' ? `요즘 평균 ${f.availMin}분` : `요즘 ${f.availMin}분쯤`}
        </Button>
        {goalMin !== null && goalMin > 0 && (
          <Button variant="outline" size="sm" className="rounded-full font-medium" onClick={() => setMin(goalMin)}>
            <span className="size-2.5 shrink-0 rotate-45 bg-success" aria-hidden="true" />
            <span>
              <span className="whitespace-nowrap">목표 {pctText(f.goalRatio)}는</span> <span className="whitespace-nowrap">{goalMin}분부터</span>
            </span>
          </Button>
        )}
      </div>
    </section>
  )
}
