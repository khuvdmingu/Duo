import { Burst, Hero, Rise, Swap, useBeat, useCue } from '@/components/beat/Beat'
import { cues, HERO_HIT } from '@/components/beat/cue'
import { useEffect, useState, type CSSProperties } from 'react'
import { ChevronRight } from 'lucide-react'
import { palText } from '@/components/clawd'
import { Sheet } from '@/components/ui/sheet'
import { stick } from '@/components/Lines'
import { Button } from '@/components/ui/button'
import { Emoji } from '@/components/Emoji'
import { Confetti } from '@/components/Confetti'
import { Letter, LETTER_UP } from '@/components/beat/Letter'
import { feelSfx } from '@/lib/feelSfx'
import { cn } from '@/lib/utils'
import { KiwiStage } from '@/components/KiwiStage'
import { getKV, setKV } from '@/db/db'
import { CHANGELOG } from '@/data/changelog'
import { addDays, dayKey, type DayMap } from '@/srs/streak'
import { loadUsage, untried } from '@/features/tour/usage'
import type { FeatureGo } from '@/features/tour/tourScripts'

/*
 * 홈에서 뜨는 창 둘
 * - 출석: 하루 처음 들어왔을 때 「N번째 출석」. 공부를 안 해도 들어온 것만으로 센다 (들어오는 습관부터).
 * - 업데이트 소식: 종을 누르면 최근 바뀐 것.
 */
export interface Attendance {
  count: number
  milestone: boolean
}

const MILESTONES = new Set([1, 7, 10, 30, 50, 100, 150, 200, 300, 365, 500])

/** 오늘 처음이면 출석을 하나 올리고 돌려준다. 오늘 이미 셌으면 null */
export async function checkAttendance(days: DayMap): Promise<Attendance | null> {
  const today = dayKey()
  const a = await getKV<{ count: number; last: string } | null>('attendance', null)
  // 12/27: 비행기로 날짜가 하루 돌아가면 같은 날을 두 번 세었다. 마지막 날이 오늘이거나 그 뒤면 이미 센 것으로 본다.
  // 이틀 넘게 뒤면 폰 시계가 앞섰던 것이라, 수는 두고 날짜만 오늘로 맞춘다 (그대로 두면 그날까지 출석이 안 오른다)
  if (a && a.last >= today) {
    if (a.last > dayKey(addDays(new Date(), 1))) await setKV('attendance', { count: a.count, last: today })
    return null
  }
  // 처음 켠 사람은 지금까지 공부한 날을 출석으로 쳐 준다
  const base = a ? a.count : Object.keys(days).filter((k) => k !== today).length
  const count = base + 1
  await setKV('attendance', { count, last: today })
  return { count, milestone: MILESTONES.has(count) || count % 100 === 0 }
}

const LINES = [
  '오늘도 발목 안 잡히고 왔네요',
  '키위가 문 앞에서 기다리고 있었어요',
  '들어온 것부터가 절반이에요',
  '어제의 나보다 한 단어만 더',
  '키위는 못 날아도 매일 걸어요',
  '자주 본 단어가 결국 내 단어가 돼요',
  '지하철 두 정거장이면 열 단어예요',
  '오늘의 출석, 내일의 135점',
]

function lineFor(count: number, milestone: boolean): string {
  return palText(lineOf(count, milestone))
}

function lineOf(count: number, milestone: boolean): string {
  if (count === 1) return '첫 출석! 키위랑 같이 시작해요'
  if (count === 7) return '일주일 출석! 습관이 자리 잡는 중이에요'
  if (milestone) return `${count}번째라니, 키위가 춤추는 중이에요`
  return LINES[count % LINES.length]
}

export function AttendanceSheet({ att, streak, onClose }: { att: Attendance; streak: number; onClose: () => void }) {
  // 도장 쾅 (12/27): 도장이 내려앉는 순간에 숫자가 바뀌고 조각이 터진다. 글과 친구는 그 뒤에 차례로
  const on = useBeat()
  const T = cues([['hero', 160], ['hit', HERO_HIT], ['line', 200], ['rest', 160]] as const)
  const hit = useCue(T.hit, on)
  return (
    <Sheet
      center
      label={`${att.count}번째 출석`}
      onClose={onClose}
      backdrop={att.milestone && hit ? <Confetti burst={90} /> : undefined}
      className="card-in flex w-full max-w-[360px] flex-col items-center gap-3 rounded-2xl bg-card px-6 pt-6 pb-6 text-center"
    >
        <div className="relative">
          <Hero on={on} at={T.hero} className={cn(!on && 'motion-safe:animate-[pop_600ms_ease-out]')}>
            <Emoji name={att.milestone ? 'wrapped-gift' : 'calendar'} className="size-16" />
          </Hero>
          <Burst on={on} at={T.hit} n={att.milestone ? 10 : 6} dist={att.milestone ? 70 : 54} ring={att.milestone} seed={att.count} />
        </div>
        <p className="text-body font-semibold text-muted-foreground">출석 도장 쾅</p>
        <p className="text-3xl font-bold">
          <span className="text-primary tabular-nums">
            <Swap on={on} at={T.hit} from={att.count > 1 ? att.count - 1 : undefined} to={att.count} />
          </span>
          번째 출석
        </p>
        <Rise on={on} at={T.line}>
          <p className="text-body leading-6">{lineFor(att.count, att.milestone)}</p>
        </Rise>
        <KiwiStage count={att.milestone ? 3 : 1} mood={att.milestone ? 'joy' : 'bow'} pool={att.milestone ? 'gladhop' : 'hello'} height={72} className="w-full" />
        {streak > 1 && (
          <Rise on={on} at={T.rest}>
            <p className="flex items-center gap-1 text-meta text-muted-foreground">
              <Emoji name="fire" className="size-4" /> 연속 학습 {streak}일째 이어 가는 중
            </p>
          </Rise>
        )}
        <Button size="lg" className="mt-1 w-full" onClick={onClose}>
          오늘도 해 볼까요
        </Button>
    </Sheet>
  )
}

export async function hasUnseenChanges(): Promise<boolean> {
  return (await getKV<string>('seenChangelog', '')) !== CHANGELOG[0].id
}

/** 소식에서 그 기능으로 가는 단추 글 */
const goLabel = (go: FeatureGo) => (go.startsWith('settings-') || go === 'lab' ? '설정 열기' : go === 'guide' ? '읽어 보기' : go === 'stats' || go === 'rank' || go === 'widgets' ? '보러 가기' : '해 보기')

export function UpdatesSheet({ onClose, onGo, onTour }: { onClose: () => void; /** 소식의 기능으로 바로 가기 */ onGo: (to: FeatureGo) => void; onTour: () => void }) {
  // 지난번에 본 것보다 새 소식 수. 하루에 여러 번 나온 날도 못 본 것 모두에 「새 소식」을 붙인다 (예전엔 맨 위 하나만, 12/22)
  const [fresh, setFresh] = useState(0)
  const on = useBeat()
  /** 못 본 소식이 있으면 종 대신 편지가 열린다 (12/28) */
  const [mail, setMail] = useState<boolean | null>(null)
  const [left, setLeft] = useState(0)
  useEffect(() => {
    void getKV<string>('seenChangelog', '').then((seen) => {
      const at = CHANGELOG.findIndex((c) => c.id === seen)
      setFresh(at < 0 ? 1 : at)
      setMail(at !== 0)
      if (at !== 0 && on) feelSfx.cue('letter')
      return setKV('seenChangelog', CHANGELOG[0].id)
    })
    void loadUsage()
      .then((u) => setLeft(untried(u).size))
      .catch(() => {})
  }, [])
  return (
    <Sheet label="업데이트 소식" onClose={onClose} className="sheet-in flex max-h-[80vh] w-full max-w-[440px] flex-col gap-4 rounded-t-sheet border-t bg-card px-4 pt-6 pb-sheet">
        <div className="flex items-center gap-3 px-1">
          {mail && on ? <Letter /> : <Emoji name="bell" className={cn('size-10', mail === null && 'invisible')} />}
          <h2 className="text-lg font-bold">업데이트 소식</h2>
        </div>
        <div className="flex flex-col gap-4 overflow-y-auto overscroll-contain px-1">
          <button
            onClick={() => {
              onClose()
              onTour()
            }}
            className="flex min-h-12 shrink-0 items-center gap-3 rounded-lg border bg-secondary/40 px-4 py-3 text-left active:scale-[0.99]"
          >
            <Emoji name="light-bulb" className="size-8" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-note font-semibold">앱 둘러보기</span>
              <span className="text-meta leading-5 text-muted-foreground">{left ? `아직 안 해 본 기능이 ${left}개 있어요` : '이 앱으로 할 수 있는 걸 모았어요'}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </button>
          {CHANGELOG.map((c, i) => (
            <section key={c.id} className={cn('flex flex-col gap-2', i < fresh && on && 'bt-rise')} style={i < fresh ? ({ '--at': LETTER_UP + i * 90 } as CSSProperties) : undefined}>
              <p className="flex items-center gap-2 text-meta text-muted-foreground">
                {c.date}
                {i < fresh && <span className="rounded-full bg-primary px-2 py-0.5 text-cap font-bold text-primary-foreground">새 소식</span>}
              </p>
              <h3 className="text-body font-semibold">{c.title}</h3>
              <ul className="flex flex-col gap-1.5 text-note leading-6 text-foreground/85">
                {c.items.map((t) => (
                  <li key={t} className="flex gap-2">
                    <span className="text-primary">•</span>
                    <span>{stick(t)}</span>
                  </li>
                ))}
              </ul>
              {c.go && (
                <Button
                  variant="outline"
                  size="sm"
                  className="self-start pr-2 pl-4"
                  aria-label={`${c.title}: ${goLabel(c.go)}`}
                  onClick={() => {
                    onClose()
                    onGo(c.go!)
                  }}
                >
                  {goLabel(c.go)} <ChevronRight aria-hidden />
                </Button>
              )}
            </section>
          ))}
        </div>
        <Button size="lg" variant="outline" className="w-full" onClick={onClose}>
          닫기
        </Button>
    </Sheet>
  )
}
