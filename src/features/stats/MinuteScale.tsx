import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { lines } from '@/components/Lines'
import { labelGap, ScaleBar, ScaleMarkIcon, useScaleGap, type ScaleMark } from '@/components/ScaleBar'
import { cn } from '@/lib/utils'
import type { GoalForecast } from '@/srs/forecast'
import { goalMinutes, minTicks, pctTicks, reached, scaleAt, xOf, type ScalePoint } from '@/srs/forecastScale'

/*
 * 「하루 시간을 바꾸면」 눈금 (12/23, 사용자: 「우리 앱에 노모그램 기법 적용이 가능할까?」): 목표 예상 카드 안에 넣는다.
 * 노모그램의 양쪽 눈금 한 줄 — 위쪽은 하루 공부 시간(고른 간격), 아래쪽은 목표 날짜의 달성률(고르지 않은 간격).
 * 손잡이를 끌면 읽는 선이 따라가고 윗줄 글이 바뀐다. 거꾸로 읽기(목표 비율이면 몇 분)는 아래 단추가 대신 한다.
 * - 줄을 그리고 손잡이를 받는 일은 components/ScaleBar.tsx (「떠올릴 확률」 눈금과 같이 쓴다).
 * - 값은 몇 번 굴린 점을 곧게 이은 어림이다 (srs/forecastScale.ts).
 */
const pctText = (x: number) => `${Math.round(x * 100)}%`
const about = (n: number) => (Math.round(n / 10) * 10).toLocaleString()

export function MinuteScale({ f, scale }: { f: GoalForecast; scale: ScalePoint[] }) {
  const id = useId()
  const hi = scale[scale.length - 1].min
  const topPct = scale[scale.length - 1].pct
  /** 하루 몫을 다 하는 시간: 여기부터는 더 오르지 않는다 */
  const capMin = scale.find((p) => p.pct >= topPct)!.min
  const avail = Math.min(hi, Math.max(0, f.availMin))
  const [min, setMin] = useState(avail)
  const at = scaleAt(scale, min)
  // 반올림해서 목표와 같은 숫자면 닿은 것으로 (12/24 QA R2: 79.6% 를 「80%」로 적고 주의 색을 칠했다. RecallScale 과 같게)
  const goalMin = goalMinutes(scale, f.goalRatio - 0.005)
  const reach = reached(at.pct, f.goalRatio)
  const gap = useScaleGap()
  // 위쪽: 하루 분 (고른 간격), 아래쪽: 달성률 (자리가 고르지 않다)
  const top = minTicks(hi, labelGap(gap, hi)).map((m) => ({ x: xOf(scale, m), label: m === hi ? `${m}분` : String(m) }))
  const bottom = pctTicks(scale, gap).map((t, i, all) => ({ x: t.x, label: i === all.length - 1 ? pctText(t.pct) : String(Math.round(t.pct * 100)) }))
  // 요즘 하루 평균 · 목표에 닿는 자리
  const marks: ScaleMark[] = [{ x: xOf(scale, avail), kind: 'ring' }]
  if (goalMin !== null && goalMin > 0) marks.push({ x: xOf(scale, goalMin), kind: 'diamond' })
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
            at.newWords >= 5 ? `목표 날짜까지 새 단어 약 ${about(at.newWords)}개를 배워요.` : '새 단어는 배우지 않아요.',
            at.backlog >= 20 ? `그날 복습 약 ${about(at.backlog)}장이 밀려 있어요.` : '',
            min >= capMin ? `하루 몫(${f.dailyNew ? `새 단어 ${f.how?.endsWith('|reviewFirst') ? '최대 ' : ''}${f.dailyNew}개와 복습` : '복습'})을 다 하는 시간이라 더 늘려도 오르지 않아요.` : '',
          ]
            .filter(Boolean)
            .join(' '),
        )}
      </p>

      <ScaleBar value={min} max={hi} onChange={setMin} label="하루 공부 시간" valueText={`하루 ${min}분, 목표 단어의 ${pctText(at.pct)}`} top={top} bottom={bottom} marks={marks} />

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" className="rounded-full font-medium" onClick={() => setMin(avail)}>
          <ScaleMarkIcon kind="ring" />
          {f.minBasis === 'avg14' ? `요즘 평균 ${f.availMin}분` : `요즘 ${f.availMin}분쯤`}
        </Button>
        {goalMin !== null && goalMin > 0 && (
          <Button variant="outline" size="sm" className="rounded-full font-medium" onClick={() => setMin(goalMin)}>
            <ScaleMarkIcon kind="diamond" />
            <span>
              <span className="whitespace-nowrap">목표 {pctText(f.goalRatio)}는</span> <span className="whitespace-nowrap">{goalMin}분부터</span>
            </span>
          </Button>
        )}
      </div>
    </section>
  )
}
