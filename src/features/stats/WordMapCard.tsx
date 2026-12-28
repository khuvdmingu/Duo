import { useEffect, useMemo, useState } from 'react'
import { LayoutGrid } from 'lucide-react'
import { lines } from '@/components/Lines'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Slider } from '@/components/ui/slider'
import { dayText } from '@/lib/calendar'
import { scrub } from '@/lib/scrub'
import { cn, plainDots } from '@/lib/utils'
import { dayKey } from '@/srs/streak'
import { loadWordMap, STEPS, stepOf, type MapWord } from './wordMap'

/** 쉬는 날을 며칠까지 볼지 */
const MAX_DAYS = 60

/**
 * 내 단어 한눈에 (12/28 사용자: 학습과 단어 통계의 시각화 검토): 배운 단어 하나가 칸 하나이고, 진할수록 또렷하다.
 * 손잡이는 「지금부터 쉬면」: 자리는 그대로 두고 색만 옅어진다. 색만으로 읽지 않게 단계마다 단어 수를 적고, 누른 칸은 글로 보여 준다
 */
export function WordMapCard() {
  const [ws, setWs] = useState<MapWord[] | null>(null)
  const [days, setDays] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  useEffect(() => {
    void loadWordMap().then(setWs)
  }, [])
  const steps = useMemo(() => ws?.map((w) => stepOf(w.at(days))) ?? [], [ws, days])
  const counts = STEPS.map((_, i) => steps.reduce((n, s) => n + Number(s === i), 0))
  if (!ws || ws.length < 10) return null // 몇 개뿐이면 그림이 되지 않는다
  const n = ws.length
  // 단어가 늘수록 칸을 줄인다. 360px 폭에서 세로로 화면 반을 넘지 않게
  const cols = n <= 150 ? 15 : n <= 500 ? 25 : n <= 1500 ? 38 : 52
  const at = Math.max(0, ws.findIndex((x) => x.word.id === picked))
  const w = picked ? ws[at] : undefined
  const clear = counts[0] + counts[1]
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LayoutGrid className="size-4 text-primary" aria-hidden />내 단어 한눈에
        </CardTitle>
        <p className="text-meta leading-5 text-muted-foreground">
          {lines(`칸 하나가 배운 단어 하나예요. ${days ? `복습하지 않고 ${days}일이 지나면` : '지금'} ${n.toLocaleString()}개 중 ${clear.toLocaleString()}개를 90% 넘게 떠올려요.`)}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* 화면 읽기와 키보드로도 칸을 옮겨 본다 (12/28): 밀어서 고르는 막대로 알리고, 단계별 수는 아래 목록이 읽힌다 */}
        <div
          {...scrub(setPicked)}
          tabIndex={0}
          role="slider"
          aria-label="배운 단어 칸"
          aria-valuemin={1}
          aria-valuemax={n}
          aria-valuenow={at + 1}
          aria-valuetext={w ? `${w.word.lemma}, ${plainDots(w.word.ko)}, ${Math.round(w.at(days) * 100)}%` : '아직 고르지 않음'}
          onKeyDown={(e) => {
            const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols, Home: -n, End: n }[e.key]
            if (!step) return
            e.preventDefault()
            setPicked(ws[Math.max(0, Math.min(n - 1, w ? at + step : 0))].word.id)
          }}
          className="grid touch-pan-y gap-[2px] rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {ws.map((x, i) => (
            <span key={x.word.id} data-k={x.word.id} className={cn('aspect-square', n > 1500 ? 'rounded-[1px]' : 'rounded-[3px] transition-colors duration-300', STEPS[steps[i]].tone, picked === x.word.id && 'ring-2 ring-foreground')} />
          ))}
        </div>
        <p className="min-h-10 text-meta leading-5 text-muted-foreground">
          {w ? (
            <>
              <b lang="en" className="font-word text-body text-foreground">{w.word.lemma}</b> {plainDots(w.word.ko)}
              <br />
              {days ? `${days}일 뒤` : '지금'} <b className="text-foreground tabular-nums">{Math.round(w.at(days) * 100)}%</b>, {w.due <= Date.now() ? '오늘 복습해요' : `다음 복습 ${dayText(dayKey(new Date(w.due)))}`}
            </>
          ) : (
            '칸을 누르거나 문지르면 어떤 단어인지 보여요.'
          )}
        </p>
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between text-meta">
            <span className="font-semibold">지금부터 쉬면</span>
            <span className="tabular-nums">{days ? `${days}일 뒤` : '오늘'}</span>
          </div>
          <Slider min={0} max={MAX_DAYS} step={1} value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="복습하지 않고 지나는 날" aria-valuetext={days ? `${days}일 뒤` : '오늘'} />
        </div>
        <ul className="flex flex-col gap-1.5 text-meta">
          {STEPS.map((s, i) => (
            <li key={s.label} className="flex items-center gap-2">
              <span aria-hidden className={cn('size-3 rounded-[3px]', s.tone)} />
              <span className="text-muted-foreground">{s.label}</span>
              <b className="ml-auto tabular-nums">{counts[i].toLocaleString()}</b>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
