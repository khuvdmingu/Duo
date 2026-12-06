import { palText } from '@/components/clawd'
import { Button } from '@/components/ui/button'
import { Emoji } from '@/components/Emoji'
import { Confetti } from '@/components/Confetti'
import { KiwiStage } from '@/components/KiwiStage'
import { getKV, setKV } from '@/db/db'
import { CHANGELOG } from '@/data/changelog'
import { dayKey, type DayMap } from '@/srs/streak'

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
  if (a?.last === today) return null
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
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-6 backdrop-blur-[2px]" onClick={onClose}>
      {att.milestone && <Confetti burst={90} />}
      <div
        role="dialog"
        aria-label={`${att.count}번째 출석`}
        className="card-in flex w-full max-w-[360px] flex-col items-center gap-3 rounded-[32px] bg-card px-6 pt-6 pb-6 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <Emoji name={att.milestone ? 'wrapped-gift' : 'calendar'} className="size-16 animate-[pop_600ms_ease-out]" />
        <p className="text-[15px] font-semibold text-muted-foreground">출석 도장 쾅</p>
        <p className="text-3xl font-bold">
          <span className="text-primary tabular-nums">{att.count}</span>번째 출석
        </p>
        <p className="text-[15px] leading-6">{lineFor(att.count, att.milestone)}</p>
        <KiwiStage count={att.milestone ? 3 : 1} mood={att.milestone ? 'joy' : 'bow'} pool={att.milestone ? 'gladhop' : 'hello'} height={72} className="w-full" />
        {streak > 1 && (
          <p className="flex items-center gap-1 text-[13px] text-muted-foreground">
            <Emoji name="fire" className="size-4" /> 연속 학습 {streak}일째 이어 가는 중
          </p>
        )}
        <Button size="lg" className="mt-1 w-full" onClick={onClose}>
          오늘도 해 볼까요
        </Button>
      </div>
    </div>
  )
}

export async function hasUnseenChanges(): Promise<boolean> {
  return (await getKV<string>('seenChangelog', '')) !== CHANGELOG[0].id
}

export function UpdatesSheet({ onClose }: { onClose: () => void }) {
  void setKV('seenChangelog', CHANGELOG[0].id)
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px]" onClick={onClose}>
      <div
        role="dialog"
        aria-label="업데이트 소식"
        className="sheet-in flex max-h-[80vh] w-full max-w-[440px] flex-col gap-4 rounded-t-[38px] border-t bg-card px-4 pt-6 pb-[max(20px,calc(env(safe-area-inset-bottom)+12px))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-1">
          <Emoji name="bell" className="size-10" />
          <h2 className="text-lg font-bold">업데이트 소식</h2>
        </div>
        <div className="flex flex-col gap-4 overflow-y-auto px-1">
          {CHANGELOG.map((c, i) => (
            <section key={c.id} className="flex flex-col gap-2">
              <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
                {c.date}
                {i === 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">새 소식</span>}
              </p>
              <h3 className="text-[15px] font-semibold">{c.title}</h3>
              <ul className="flex flex-col gap-1.5 text-[14px] leading-6 text-foreground/85">
                {c.items.map((t) => (
                  <li key={t} className="flex gap-2">
                    <span className="text-primary">•</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <Button size="lg" variant="outline" className="w-full" onClick={onClose}>
          닫기
        </Button>
      </div>
    </div>
  )
}
