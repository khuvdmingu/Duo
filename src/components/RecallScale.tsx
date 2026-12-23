import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { labelGap, ScaleBar, ScaleMarkIcon, useScaleGap, type ScaleMarkKind } from '@/components/ScaleBar'
import { cn } from '@/lib/utils'
import { dayTicks, recallTicks, type Curve } from '@/srs/recallScale'

/*
 * 「떠올릴 확률」 눈금 (12/23, 사용자: 노모그램 제안의 다음 것 「기억률 설명」): 카드 한 장의 기억 곡선을 눈금 한 줄로 읽는다.
 * 위쪽은 복습하고 지난 날(고른 간격), 아래쪽은 떠올릴 확률(고르지 않은 간격). 처음 며칠에 빨리 잊고 뒤로 갈수록 천천히 잊어서
 * 아래쪽 숫자 사이가 왼쪽은 좁고 오른쪽은 넓다. 손잡이를 끌어 며칠 뒤의 확률을 읽고, 거꾸로 읽기(그 확률이 되는 날)는 단추가 한다.
 * 쓰는 곳: 정보 → 「학습 알고리즘 알아보기」의 보기 단어(features/guide/RecallExample.tsx), 단어 상세의 내 카드(features/words/RecallSheet.tsx).
 * 계산은 srs/recallScale.ts, 줄 그리기는 components/ScaleBar.tsx.
 */
export interface RecallMark {
  key: string
  /** 복습하고 지난 날 (소수 그대로: 누르면 그 자리의 확률을 읽는다) */
  days: number
  kind: ScaleMarkKind
  /** 단추 글 */
  text: ReactNode
}

const pctText = (x: number) => `${Math.round(x * 100)}%`

export function RecallScale({
  curve,
  hi,
  start = 0,
  marks = [],
  must = [],
  target,
  note,
}: {
  curve: Curve
  /** 눈금 끝 날 (srs/recallScale.ts scaleEnd) */
  hi: number
  /** 처음 손잡이 자리 (날) */
  start?: number
  marks?: RecallMark[]
  /** 아래쪽 눈금에 꼭 적을 확률 (복습을 잡는 목표) */
  must?: number[]
  /** 주면 이 확률보다 낮을 때 숫자를 주의 색으로 (내 카드에서: 복습할 때가 지났다) */
  target?: number
  note?: ReactNode
}) {
  const clamp = (d: number) => Math.min(hi, Math.max(0, d))
  const [day, setDay] = useState(() => clamp(start))
  const r = curve(day)
  // 짧은 눈금(1주 이하)은 0.1일 단위로 (12/24 QA R4: 손잡이가 네 칸뿐이고, 1.4일 자리를 「1일」로 적었다)
  const fine = hi <= 7
  const n = fine ? Math.round(day * 10) / 10 : Math.round(day)
  const gap = useScaleGap()
  const top = dayTicks(hi, labelGap(gap, hi)).map((d) => ({ x: d / hi, label: d === hi ? `${d}일` : String(d) }))
  const bottom = recallTicks(curve, hi, gap, must).map((t, i, all) => ({ x: t.x, label: i === all.length - 1 ? pctText(t.pct) : String(Math.round(t.pct * 100)) }))
  return (
    <div className="flex flex-col gap-2">
      {/* 두 줄로 고정 (「하루 시간을 바꾸면」과 같은 꼴) */}
      <p className="text-note leading-7">
        {day === 0 ? (
          '복습한 바로 뒤에는'
        ) : n === 0 ? (
          // 하루가 안 지난 때다 (달력 날이 아니다. 12/24 QA R5: 어젯밤 복습을 아침에 「복습한 날」이라 했다)
          '복습하고 하루가 안 지나면'
        ) : (
          <>
            복습하고 <b className="text-big tabular-nums">{n}일</b> 지나면
          </>
        )}
        <br />
        떠올릴 확률이{' '}
        <span className="whitespace-nowrap">
          {/* 반올림해서 목표와 같은 숫자면 목표에 닿은 것으로 친다 */}
          <b className={cn('text-big tabular-nums', target !== undefined && (r >= target - 0.005 ? 'text-success' : 'text-warning'))}>{pctText(r)}</b>예요.
        </span>
      </p>
      {note && <p className="text-cap leading-5 text-muted-foreground">{note}</p>}

      <ScaleBar
        value={day}
        max={hi}
        onChange={setDay}
        step={fine ? 0.1 : 1}
        label="복습하고 지난 날"
        valueText={`복습하고 ${n}일 뒤, 떠올릴 확률 ${pctText(r)}`}
        top={top}
        bottom={bottom}
        marks={marks.filter((m) => m.days <= hi).map((m) => ({ x: m.days / hi, kind: m.kind }))}
      />

      {marks.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {marks.map((m) => (
            <Button key={m.key} variant="outline" size="sm" className="rounded-full font-medium" onClick={() => setDay(clamp(m.days))}>
              <ScaleMarkIcon kind={m.kind} />
              <span>{m.text}</span>
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
