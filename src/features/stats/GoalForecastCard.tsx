import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { lines } from '@/components/Lines'
import { daysUntil } from '@/lib/utils'
import { getSettings } from '@/srs/session'
import { computeGoalForecast, forecastFits, lastGoalForecast, shownPct, type GoalForecast } from '@/srs/forecast'
import { goalMinutes, reached } from '@/srs/forecastScale'
import { MinuteScale } from './MinuteScale'

/*
 * 1월 목표 예상 (12/9): 지금 카드 상태·내 속도·하루 공부 시간으로 목표 날짜까지 굴려 본다 (srs/forecast.ts).
 * 몇 초 걸려서 누를 때만 계산하고, 결과는 남겨 두었다가 다음에 연 때도 보여 준다(계산한 날짜와 함께).
 * 화면 글은 「목표 예상」·「예상 보기」·「다시 계산하기」 (12/9 사용자: 「셈하기」·「예보」가 어색함 — 예보는 날씨 말)
 * 12/10 (결정 ⑬): 「이대로면」은 최근 2주 하루 평균(쉰 날 0분)으로. 그 전에 계산해 둔 예상(minBasis 없음)은 예전 글 그대로.
 * 12/23 「하루 시간을 바꾸면」 눈금(MinuteScale): 세 줄의 숫자가 먼저 나오고, 눈금은 몇 번 더 굴린 뒤에 붙는다.
 *   「목표에 닿으려면 하루 N분쯤」의 N 도 눈금에서 거꾸로 읽은 값으로 (예전엔 하루 몫을 다 할 때의 평균 분). 그 전에 계산해 둔 예상(scale 없음)은 예전 글 그대로.
 */
const pct = (x: number) => `${Math.round(x * 100)}%`
const md = (ymd: string) => {
  const [, m, d] = ymd.split('-').map(Number)
  return `${m}월 ${d}일`
}

export function GoalForecastCard() {
  const [f, setF] = useState<GoalForecast | null>(null)
  const [busy, setBusy] = useState(false)
  /** 이미 지난 목표 날짜 (지난 날을 예상하고 「0일을 굴려 봤어요」라고 했다, 12/22) */
  const [over, setOver] = useState<string | null>(null)
  useEffect(() => {
    void getSettings().then(async (s) => {
      if (daysUntil(s.goalDate) < 0) return setOver(s.goalDate)
      const last = await lastGoalForecast()
      // 목표 날짜나 비율, 공부 방식을 바꾼 뒤에는 옛 예상을 보이지 않는다 (홈과 같게)
      if (last && forecastFits(last, s)) setF(last)
    })
  }, [])
  /** 계산이 실패함: 예전에는 단추가 아무 말 없이 제자리로 돌아오기만 했다 (12/25 QA 2차) */
  const [failed, setFailed] = useState(false)
  const run = async () => {
    setBusy(true)
    setFailed(false)
    try {
      // 세 줄의 숫자를 먼저 보여 주고(setF), 눈금이 붙은 결과로 한 번 더 바꾼다
      setF(await computeGoalForecast(await getSettings(), Date.now(), setF))
    } catch (e) {
      console.warn('목표 예상 실패', e)
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  if (over)
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">목표 예상</CardTitle>
        </CardHeader>
        <CardContent className="text-note leading-6 text-muted-foreground">
          <p>{lines(`${md(over)} 목표가 끝났어요. 설정 「목표, 실력」에서 다음 목표 날짜를 정하면 예상을 다시 볼 수 있어요.`)}</p>
        </CardContent>
      </Card>
    )
  const stale = f && new Date(f.at).toDateString() !== new Date().toDateString()
  const avg = f?.minBasis === 'avg14'
  /** 「복습 위주」로 굴린 예상 */
  const byReview = !!f?.how?.endsWith('|reviewFirst')
  const pace = f ? (avg ? `최근 2주 하루 평균 ${f.availMin}분` : `하루 ${f.availMin}분쯤`) : ''
  const scale = f?.scale && f.scale.length > 1 ? f.scale : null
  /** 글에 쓰는 두 달성률: 눈금과 같은 값 (12/24, srs/forecast.ts shownPct) */
  const shown = f ? shownPct(f) : { now: 0, full: 0 }
  /** 목표에 닿는 하루 분: 눈금에서 거꾸로 읽는다 (눈금이 없으면 하루 몫을 다 할 때의 평균 분) */
  const need = f ? ((scale && goalMinutes(scale, f.goalRatio - 0.005)) || Math.ceil(f.full.avgMinutes)) : 0
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{f ? `${md(f.goalDate)} 목표 예상` : '목표 예상'}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-note leading-6">
        {f ? (
          <>
            <p>
              이대로면({pace}) {md(f.goalDate)}에 목표 단어의 <b className="tabular-nums">{pct(shown.now)}</b>를 알아요. 목표는 {pct(f.goalRatio)}예요.
            </p>
            {f.screenFirst && !!f.unscreened && (
              <p>
                목표 단어 중 아직 안 거른 {f.unscreened.toLocaleString()}개(아마 아는 {(f.likelyKnown ?? 0).toLocaleString()}개)를 먼저 거르면{' '}
                <b className="tabular-nums text-success">{pct(f.screenFirst.pct)}</b>, 거르는 데 약 {f.screenMin}분
              </p>
            )}
            <p className="text-muted-foreground">
              {!f.dailyNew ? '새 단어 없이 복습을 다 하면' : byReview ? '복습을 다 하고 남는 몫만 새 단어를 배우면' : `하루 새 단어 ${f.dailyNew}개를 다 하면`} <b className="text-foreground tabular-nums">{pct(shown.full)}</b>, 하루 평균 {Math.round(f.full.avgMinutes)}분(많은 날 {Math.round(f.full.peakMinutes)}분)이 들어요.
            </p>
            <p className={reached(shown.now, f.goalRatio) ? 'text-success' : 'text-warning'}>
              {lines(
                reached(shown.now, f.goalRatio)
                  ? '지금 속도로 목표에 닿아요.'
                  : reached(shown.full, f.goalRatio)
                    ? `목표에 닿으려면 하루 ${need}분쯤 필요해요. ${avg ? `최근 2주는 하루 평균 ${f.availMin}분(쉰 날 포함)이에요.` : `지금은 하루 ${f.availMin}분쯤 공부해요.`}`
                    : !f.dailyNew
                      ? `새 단어 없이는 ${pct(f.goalRatio)}에 못 미쳐요. 설정 「하루 공부」의 복습 단어 비율에서 「복습만」을 다른 것으로 바꿔 보세요.`
                      : byReview
                        ? `「복습 위주」로는 ${pct(f.goalRatio)}에 못 미쳐요. 설정 「하루 공부」의 복습 단어 비율을 「일반」으로 바꾸면 새 단어가 더 나와요.`
                        : `하루 ${f.dailyNew}개로는 ${pct(f.goalRatio)}에 못 미쳐요. 하루 새 단어를 늘리거나, 거르기로 원래 아는 목표 단어를 더 빼 보세요.`,
              )}
            </p>
            {scale ? (
              <MinuteScale key={f.at} f={f} scale={scale} />
            ) : (
              <p className="text-muted-foreground">{busy ? '하루 시간을 바꿔 보는 눈금을 그리는 중이에요…' : '다시 계산하면 하루 시간을 바꿔 보는 눈금이 나와요.'}</p>
            )}
            <p className="text-xs text-muted-foreground">
              {lines(
                `어림값이에요. 내 기록의 속도, 채점과 FSRS 기억 모형으로 ${f.limited.days}일을 굴려 봤어요. 새 단어는 목표 단어에서 나온다고 봐서 조금 후할 수 있어요.${scale ? ` 눈금은 하루 시간을 바꿔 ${scale.length}번 굴린 값을 곧게 이은 거예요.` : ''}${stale ? ` ${new Date(f.at).getMonth() + 1}월 ${new Date(f.at).getDate()}일에 계산한 거예요.` : ''}`,
              )}
            </p>
          </>
        ) : (
          <p className="text-muted-foreground">{lines('지금 속도로 목표 날짜에 닿는지 계산해 봐요. 몇 초 걸려요.')}</p>
        )}
        {failed && (
          <p role="alert" className="text-warning">
            {lines('예상을 계산하지 못했어요. 잠시 뒤에 다시 눌러 주세요.')}
          </p>
        )}
        <Button variant={f ? 'outline' : 'default'} disabled={busy} onClick={() => void run()}>
          {busy ? '계산하는 중…' : f ? '다시 계산하기' : '예상 보기'}
        </Button>
      </CardContent>
    </Card>
  )
}
