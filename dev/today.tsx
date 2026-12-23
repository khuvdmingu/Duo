import { createRoot } from 'react-dom/client'
import '@/index.css'
import { TodayFrame } from '@/features/today/TodayFrame'
import { agoText, type TodayDay, type TodayItem, type TodayKind } from '@/features/today/todayData'

/**
 * 「몇 년 전 오늘」 틀 모아 보기. 홈 머리와 같은 배치로 여러 날을 늘어놓는다.
 * ?kind=media|history  ?light=1  ?days=12-21,12-23  ?x=2 (크게)
 */
const q = new URLSearchParams(location.search)
if (q.get('light')) document.documentElement.dataset.theme = 'light'
const x = Number(q.get('x') || 1)
const kinds = (q.get('kind') ? [q.get('kind')] : ['media', 'history']) as TodayKind[]
const days = (q.get('days') || '12-23,03-14,07-20,01-09').split(',')

const got = await Promise.all(
  days.map(async (d) => {
    const m = (await (await fetch(`/today/${d.slice(0, 2)}.json`)).json()) as Record<string, TodayDay>
    return [d, m[d]] as const
  }),
)
const list = kinds.flatMap((kind) => got.flatMap(([d, day]) => (day?.[kind] ? [{ d, kind, item: day[kind] as TodayItem }] : [])))

createRoot(document.getElementById('root')!).render(
  <div className="mx-auto flex max-w-[440px] flex-col gap-3 bg-background px-4 py-4 text-foreground" style={{ zoom: x }}>
    {list.map(({ d, kind, item }) => (
      <div key={d + kind} className="flex min-h-28 items-center gap-3 text-left">
        <span className="shrink-0">
          <TodayFrame kind={kind} item={item} day={d} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-cap font-semibold text-primary">
            {agoText(item.y)}, {item.y}년
          </span>
          <span className="line-clamp-2 text-lead leading-6 font-bold text-pretty break-keep">{item.t}</span>
          <span lang="en" className="line-clamp-2 font-word text-meta leading-[1.125rem] text-foreground/80">
            {item.en}
          </span>
        </span>
      </div>
    ))}
  </div>,
)
