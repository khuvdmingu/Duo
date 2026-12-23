import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BookOpen, Play, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose } from '@/components/ui/sheet'
import { lines } from '@/components/Lines'
import { cn } from '@/lib/utils'
import { speaker } from '@/speech/tts'
import { TodayFrame } from './TodayFrame'
import { KIND_LABEL, agoText, bigImage, fullDate, kindFor, loadToday, todayKey, youtubeUrl, type HomeTop, type TodayDay, type TodayItem, type TodayKind } from './todayData'

/** 밖으로 나가는 단추 (ui/button 의 outline 과 같은 모양) */
const LINK = 'flex min-h-12 items-center justify-center gap-2 rounded-md border bg-card px-3 py-2 text-sm leading-tight font-semibold active:scale-[0.98]'

/**
 * 홈 맨 위 「오늘의 역사」. 누르면 큰 사진과 이야기 창이 열린다.
 * fallback = 원래 있던 응원과 명언. 설정이 「명언」이거나 그날 자료가 없으면 그대로 보인다
 */
export function TodayHeader({ top, seed, rate, fallback }: { top: HomeTop; seed: number; rate: number; fallback: ReactNode }) {
  const key = todayKey()
  const [got, setGot] = useState<{ key: string; day: TodayDay | null } | null>(null)
  const [open, setOpen] = useState<TodayKind | null>(null)
  const on = top !== 'quote'
  useEffect(() => {
    if (!on) return
    let alive = true
    void loadToday(key).then((day) => alive && setGot({ key, day }))
    return () => {
      alive = false
    }
  }, [key, on])

  if (!on) return fallback
  // 자료를 읽는 짧은 동안은 자리만 비워 둔다 (명언이 깜빡였다 바뀌지 않게)
  if (got?.key !== key) return <div className="h-28" />
  const kind = kindFor(top, got.day, seed)
  const item = kind && got.day?.[kind]
  if (!kind || !item || !got.day) return fallback

  return (
    <>
      <button onClick={() => setOpen(kind)} className="flex min-h-28 items-center gap-3 rounded-lg pt-2 pb-1 text-left active:scale-[0.99]" aria-haspopup="dialog">
        <span className="shrink-0">
          <TodayFrame kind={kind} item={item} day={key} />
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
      </button>
      {open && <TodaySheet day={got.day} dayKey={key} kind={open} setKind={setOpen} rate={rate} onClose={() => setOpen(null)} />}
    </>
  )
}

function TodaySheet({ day, dayKey, kind, setKind, rate, onClose }: { day: TodayDay; dayKey: string; kind: TodayKind; setKind: (k: TodayKind) => void; rate: number; onClose: () => void }) {
  const [showKo, setShowKo] = useState(false)
  const item = day[kind] as TodayItem
  const kinds = (['media', 'history'] as const).filter((k) => day[k])
  const body = useRef<HTMLDivElement>(null)
  // 방송과 역사를 바꾸면 새 이야기의 처음부터
  useEffect(() => {
    setShowKo(false)
    body.current?.scrollTo(0, 0)
  }, [kind])
  // 창을 닫으면 읽던 소리도 멈춘다
  useEffect(() => () => speaker.stop(), [])
  return (
    <Sheet label="오늘의 역사" onClose={onClose} className="sheet-in flex max-h-[88dvh] w-full max-w-[440px] flex-col rounded-t-[38px] border-t bg-card pt-4">
      {/* 제목 줄은 고정, 아래만 스크롤: 어디까지 읽었든 닫기가 보인다 (12/22) */}
      <div className="flex items-center justify-between gap-2 pr-2 pb-1 pl-5">
        <h2 className="text-lg font-bold">오늘의 역사</h2>
        <SheetClose onClose={onClose} />
      </div>
      <div ref={body} className="flex flex-col gap-4 overflow-y-auto overscroll-contain px-4 pb-sheet *:shrink-0">
        {kinds.length > 1 && (
          <div className="grid grid-cols-2 gap-2">
            {kinds.map((k) => (
              <button key={k} onClick={() => setKind(k)} aria-pressed={k === kind} className={cn('min-h-11 rounded-md border px-2 py-1 text-sm font-semibold', k === kind ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}>
                {k === 'media' ? '📺' : '🏛️'} {KIND_LABEL[k]}
              </button>
            ))}
          </div>
        )}
        <Photo item={item} />
        <div className="flex flex-col gap-1">
          <p className="text-meta text-muted-foreground">{fullDate(item.y, dayKey)}</p>
          <h3 className="text-title leading-7 font-bold text-pretty break-keep">{item.t}</h3>
        </div>
        <p className="text-body leading-6 break-keep">{lines(item.ko)}</p>
        <div className="flex flex-col gap-2 rounded-lg bg-secondary/60 p-4">
          <div className="flex items-start gap-2">
            <p lang="en" className="min-w-0 flex-1 font-word text-md leading-6">
              {item.en}
            </p>
            <Button variant="ghost" size="icon" className="-mt-2 -mr-2 shrink-0" aria-label="영어 문장 듣기" onClick={() => void speaker.speak(item.en, rate)}>
              <Volume2 />
            </Button>
          </div>
          {showKo ? (
            <p className="text-note leading-5 text-muted-foreground">{item.enKo}</p>
          ) : (
            <button onClick={() => setShowKo(true)} className="-my-1 min-h-11 self-start text-note font-semibold text-primary">
              해석 보기
            </button>
          )}
          <ul className="flex flex-col gap-1 border-t pt-3">
            {item.w.map((x) => (
              <li key={x.w} className="flex gap-2 text-note leading-5">
                <b lang="en" className="font-word">
                  {x.w}
                </b>
                <span className="text-muted-foreground">{x.ko}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <a href={youtubeUrl(item.yt)} target="_blank" rel="noreferrer" className={LINK}>
            <Play className="size-5 shrink-0" /> 영상 찾아보기
          </a>
          <a href={item.src} target="_blank" rel="noreferrer" className={LINK}>
            <BookOpen className="size-5 shrink-0" /> 더 읽어 보기
          </a>
        </div>
        <p className="text-cap leading-4 text-muted-foreground">이야기는 위키백과(CC BY-SA 4.0)와 위키데이터를 바탕으로 AI가 다시 썼어요.</p>
      </div>
    </Sheet>
  )
}

function Photo({ item }: { item: TodayItem }) {
  const [bad, setBad] = useState(false)
  useEffect(() => setBad(false), [item])
  const img = item.img
  if (!img || bad) return <div className="grid h-32 shrink-0 place-items-center rounded-lg bg-secondary text-[4rem] leading-none">{item.e}</div>
  return (
    <figure className="flex shrink-0 flex-col gap-1">
      <img src={bigImage(img)} alt={img.cap ?? item.t} width={img.w} height={img.h} referrerPolicy="no-referrer" onError={() => setBad(true)} className="h-auto max-h-64 w-full rounded-lg bg-secondary object-contain" />
      <figcaption className="text-cap leading-4 text-muted-foreground">
        {img.cap ? `${img.cap}, ` : ''}사진{' '}
        <a href={img.page} target="_blank" rel="noreferrer" className="underline">
          {img.by}, {img.lic}
        </a>
      </figcaption>
    </figure>
  )
}
