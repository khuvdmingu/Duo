import { useEffect, useState } from 'react'
import { BarChart } from '@/components/BarChart'
import { ReportCard } from './ReportCard'
import { TopBar } from '@/components/TopBar'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { loadStats, type Stats } from './stats'

const SKILL_KO = { meaning: '뜻', spelling: '빈칸 문장', listening: '듣기', sense: '다른 뜻' } as const
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–')

export function StatsScreen({ onExit }: { onExit: () => void }) {
  const [s, setS] = useState<Stats | null>(null)
  useEffect(() => {
    void loadStats(14).then(setS)
  }, [])

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="학습 통계" onBack={onExit} />
      {!s ? (
        <p className="p-8 text-center text-muted-foreground">불러오는 중…</p>
      ) : (
        <div className="flex flex-col gap-3 px-4 pb-8">
          <ReportCard />
          <div className="grid grid-cols-3 gap-2">
            <Tile label="누적 복습" value={s.totalCards.toLocaleString()} />
            <Tile label="답한 시간" value={`${s.totalMinutes}분`} />
            <Tile label="30일 정답률" value={s.totalCards ? `${Math.round(s.accuracy30 * 100)}%` : '–'} />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>날짜별 푼 카드 (최근 14일)</CardTitle>
            </CardHeader>
            <CardContent>
              <BarChart
                tickEvery={2}
                bars={s.days.map((d) => ({
                  label: d.label,
                  value: d.cards,
                  detail: `카드 ${d.cards}장 · 정답률 ${pct(d.correct, d.cards)} · 새 단어 ${d.newWords}개 · ${Math.round(d.minutes)}분`,
                }))}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>요일별 하루 평균 (최근 8주)</CardTitle>
              <p className="text-sm text-muted-foreground">
                {s.monthBest ? `한 달 최고 기록: ${s.monthBest.label} 하루 ${s.monthBest.cards}장` : '공부한 날이 쌓이면 한 달 최고 기록을 보여 줘요.'}
              </p>
            </CardHeader>
            <CardContent>
              <BarChart
                defaultIndex={new Date().getDay()}
                bars={s.weekdays.map((w) => ({ label: w.label, value: w.avg, detail: `평균 ${w.avg}장 · 공부한 날 ${w.studied}/${w.total}` }))}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>시간대별 푼 카드 (최근 30일)</CardTitle>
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
                bars={s.hours.map((h) => ({
                  label: `${h.hour}시`,
                  value: h.cards,
                  detail: `카드 ${h.cards}장 · 정답률 ${pct(h.correct, h.cards)}`,
                }))}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>앞으로 7일 복습 예보</CardTitle>
            </CardHeader>
            <CardContent>
              <BarChart defaultIndex={0} bars={s.forecast.map((f) => ({ label: f.label, value: f.cards, detail: `복습 ${f.cards}장 예정` }))} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>카드 종류별 (최근 30일)</CardTitle>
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

          <details className="rounded-lg border bg-card p-4 text-sm">
            <summary className="cursor-pointer font-semibold">날짜별 기록 표로 보기</summary>
            <table className="mt-3 w-full tabular-nums">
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
          </details>
        </div>
      )}
    </div>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border bg-card px-3 py-3">
      <p className="text-xl font-bold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  )
}
