import { useEffect, useState } from 'react'
import { PenLine } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { GP_DISTANCE, GP_NAME, LV_NAME, MODE_NAME, subName } from './labels'
import { loadComposeSummary, type ComposeSummary } from './stats'

/*
 * 통계 화면 「학습별」 카드 (12/11, 문서 8.5): 지점별 맞힌 비율(최근 30일, 그 전 30일과 견줌), 지금 단, 푼 문항 수,
 * 가장 자주 틀린 갈래 3개. 지점 이름 옆에 문법 거리 한 줄 — 틀려도 꾸짖지 않는 글로.
 */
export function ComposeStatsCard() {
  const [sum, setSum] = useState<ComposeSummary | null>(null)
  useEffect(() => {
    void loadComposeSummary().then((x) => setSum(x.sum))
  }, [])
  if (!sum) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PenLine className="size-4 text-primary" aria-hidden />
          문장 만들기
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {sum.items ? `지금 L${sum.lv} ${LV_NAME[sum.lv] ?? ''}, 푼 문항 ${sum.items.toLocaleString()}개` : '한 판을 풀면 어디서 자주 틀리는지 보여 줘요.'}
        </p>
      </CardHeader>
      {sum.gps.length > 0 && (
        <CardContent className="flex flex-col gap-3">
          {/* 최근 30일 기록이 있을 때만 (Duet C8: 그 전 30일 기록만 있으면 제목만 있고 줄이 없었다) */}
          {sum.gps.some((g) => g.now.n > 0) && (
          <div className="flex flex-col gap-2">
            <span className="text-meta text-muted-foreground">맞힌 비율, 최근 30일 (그 전 30일)</span>
            {sum.gps
              .filter((g) => g.now.n > 0)
              .map((g) => {
                const r = g.now.ok / g.now.n
                const p = g.prev.n ? g.prev.ok / g.prev.n : null
                return (
                  <div key={g.gp} className="flex flex-col gap-0.5">
                    <div className="flex items-baseline gap-2 text-note">
                      <span className="w-24 shrink-0 font-semibold">{GP_NAME[g.gp]}</span>
                      <span className="tabular-nums">{Math.round(r * 100)}%</span>
                      <span className="text-cap text-muted-foreground tabular-nums">
                        {g.now.n}문항{p !== null && ` (${Math.round(p * 100)}%)`}
                      </span>
                      {p !== null && Math.abs(r - p) >= 0.05 && <span className={cn('text-cap', r > p ? 'text-success' : 'text-warning')}>{r > p ? '올랐어요' : '내려갔어요'}</span>}
                    </div>
                    {GP_DISTANCE[g.gp] && <span className="pl-26 text-cap text-muted-foreground">{GP_DISTANCE[g.gp]}</span>}
                  </div>
                )
              })}
          </div>
          )}
          {sum.top.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-meta text-muted-foreground">자주 틀린 곳</span>
              {sum.top.map((t) => (
                <span key={`${t.gp}.${t.sub}`} className="text-note">
                  {subName(t.gp, t.sub)}, {t.n}번
                </span>
              ))}
            </div>
          )}
          {sum.soft > 0 && <p className="text-meta text-muted-foreground">틀리지는 않은 작은 차이 {sum.soft}번 (a와 the를 바꿔 쓴 것 같은)</p>}
        </CardContent>
      )}
      {/* 연습 꼴 (12/12): 듣고 쓰기 · 고치기 — 최근 30일 */}
      {sum.modes.length > 0 && (
        <CardContent className="flex flex-col gap-1">
          <span className="text-meta text-muted-foreground">다른 연습, 최근 30일</span>
          {sum.modes.map((x) => (
            <span key={x.m} className="text-note">
              <span className="font-semibold">{MODE_NAME[x.m]}</span> <span className="tabular-nums">{x.counted ? `${Math.round((x.ok / x.counted) * 100)}%` : '–'}</span>{' '}
              <span className="text-cap text-muted-foreground tabular-nums">
                {x.n}문항{x.top && `, 자주 틀린 곳 ${subName(x.top.gp, x.top.sub)}`}
              </span>
            </span>
          ))}
        </CardContent>
      )}
    </Card>
  )
}
