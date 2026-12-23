import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose } from '@/components/ui/sheet'
import { Wheel, WheelRow } from '@/components/ui/wheel'
import { WEEK, awayText, clampKey, dayText, joinTime, minuteItems, monthCells, monthKey, monthText, parseDay, shiftMonth, splitTime, timeText } from '@/lib/calendar'
import { cn } from '@/lib/utils'
import { addDays, dayKey } from '@/srs/streak'

/*
 * 날짜, 달, 시각, 목록 고르기 (12/23). input[type=date|month|time] 과 select 는 폰에서 안드로이드 기본 창을 띄워서 모두 이것으로 바꿨다.
 * 칸을 누르면 아래에서 창이 올라온다(ui/sheet.tsx). 날짜와 시각은 「확인」을 눌러야 바뀌고, 달과 목록은 누르는 대로 바뀌며 닫힌다.
 */

/** 누르면 창이 열리는 칸. 글 쓰는 칸(ui/input.tsx)과 같은 모양에 오른쪽 그림만 다르다 */
function PickButton({ label, text, icon: Icon, muted, disabled, className, onClick }: { label: string; text: string; icon: LucideIcon; muted?: boolean; disabled?: boolean; className?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={`${label}, ${text}`}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex min-h-12 w-full min-w-0 items-center gap-2 rounded-md border border-input bg-card px-4 py-2 text-left text-md tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring active:bg-muted disabled:opacity-50',
        muted && 'text-muted-foreground',
        className,
      )}
    >
      {/* 글자를 키워 자리가 모자라면 「2024년…」으로 자르지 않고 두 줄로 */}
      <span className="line-clamp-2 min-w-0 flex-1 leading-snug break-keep">{text}</span>
      <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  )
}

function PickSheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  return (
    <Sheet label={title} onClose={onClose} className="sheet-in flex max-h-[92dvh] w-full max-w-[440px] flex-col gap-4 rounded-t-[38px] border-t bg-card px-4 pt-6 pb-sheet">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{title}</h2>
        <SheetClose onClose={onClose} className="-mr-2" />
      </div>
      <div className="-mx-4 flex flex-col gap-4 overflow-y-auto overscroll-contain px-4 *:shrink-0">{children}</div>
      {footer}
    </Sheet>
  )
}

const Ok = ({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) => (
  <Button size="lg" className="rounded-full" onClick={onClick} disabled={disabled}>
    확인
  </Button>
)

/* ---------- 날짜 ---------- */

type DayProps = { value: string; onChange: (key: string) => void; label: string; min?: string; max?: string; className?: string }

/** 날짜 칸. short: 좁은 자리에서 올해면 해를 뺀다 */
export function DateField({ short, className, ...p }: DayProps & { short?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <PickButton label={p.label} text={dayText(p.value, short) || '날짜 고르기'} muted={!p.value} icon={CalendarDays} className={className} onClick={() => setOpen(true)} />
      {open && <DateSheet {...p} onClose={() => setOpen(false)} />}
    </>
  )
}

function DateSheet({ value, onChange, label, min, max, onClose }: DayProps & { onClose: () => void }) {
  const today = dayKey()
  const [sel, setSel] = useState(parseDay(value) ? value : clampKey(today, min, max))
  const [view, setView] = useState(sel.slice(0, 7))
  const [months, setMonths] = useState(false)
  const [y, m0] = [+view.slice(0, 4), +view.slice(5, 7) - 1]
  const grid = useRef<HTMLDivElement>(null)
  const byKey = useRef(false)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const ok = (k: string) => (!min || k >= min) && (!max || k <= max)
  const [minM, maxM] = [min?.slice(0, 7), max?.slice(0, 7)]
  // 달을 고르는 중이면 화살표가 해를 넘긴다
  const by = months ? 12 : 1
  const prev = clampKey(monthKey(y, m0 - by), minM, maxM)
  const next = clampKey(monthKey(y, m0 + by), minM, maxM)
  const canPrev = months ? !minM || +minM.slice(0, 4) < y : prev < view
  const canNext = months ? !maxM || +maxM.slice(0, 4) > y : next > view
  // 화살표 키로 옮기면 초점도 그 날로
  useEffect(() => {
    if (byKey.current) grid.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus()
    byKey.current = false
  }, [sel])
  const onKey = (e: React.KeyboardEvent) => {
    const d = parseDay(sel)!
    const moves: Record<string, () => string> = {
      ArrowLeft: () => dayKey(addDays(d, -1)),
      ArrowRight: () => dayKey(addDays(d, 1)),
      ArrowUp: () => dayKey(addDays(d, -7)),
      ArrowDown: () => dayKey(addDays(d, 7)),
      PageUp: () => shiftMonth(sel, -1),
      PageDown: () => shiftMonth(sel, 1),
    }
    const to = moves[e.key]?.()
    if (!to) return
    e.preventDefault()
    byKey.current = true
    const k = clampKey(to, min, max)
    setSel(k)
    setView(k.slice(0, 7))
  }
  return (
    <PickSheet
      title={label}
      onClose={onClose}
      footer={
        <Ok
          onClick={() => {
            onChange(sel)
            onClose()
          }}
        />
      }
    >
      <p className="flex flex-wrap items-baseline gap-x-2" aria-live="polite">
        <b className="text-title">{dayText(sel)}</b>
        <span className="text-meta text-muted-foreground">{awayText(sel)}</span>
      </p>
      <div className="flex items-center justify-between">
        <Arrow dir={-1} label={months ? '이전 해' : '이전 달'} disabled={!canPrev} onClick={() => setView(prev)} />
        <button type="button" aria-expanded={months} className="flex min-h-11 items-center gap-1 rounded-full px-3 text-md font-semibold whitespace-nowrap active:bg-muted" onClick={() => setMonths((v) => !v)}>
          {months ? `${y}년` : monthText(view)}
          <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', months && 'rotate-180')} aria-hidden />
        </button>
        <Arrow dir={1} label={months ? '다음 해' : '다음 달'} disabled={!canNext} onClick={() => setView(next)} />
      </div>
      {months ? (
        // 달력(44px 여섯 줄 + 요일)과 같은 높이라 창이 들썩이지 않는다
        <div className="flex min-h-[288px] flex-col justify-center">
          <MonthGrid
            y={y}
            value={view}
            min={minM}
            max={maxM}
            onChange={(k) => {
              setView(k)
              setMonths(false)
            }}
          />
        </div>
      ) : (
        <div
          ref={grid}
          role="group"
          aria-label={monthText(view)}
          className="grid grid-cols-7"
          onKeyDown={onKey}
          // 옆으로 밀면 달이 넘어간다
          onTouchStart={(e) => (swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
          onTouchEnd={(e) => {
            const s = swipe.current
            swipe.current = null
            if (!s) return
            const dx = e.changedTouches[0].clientX - s.x
            const dy = e.changedTouches[0].clientY - s.y
            if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return
            if (dx > 0 ? canPrev : canNext) setView(dx > 0 ? prev : next)
          }}
        >
          {WEEK.map((w) => (
            <span key={w} aria-hidden className="pb-2 text-center text-cap text-muted-foreground">
              {w}
            </span>
          ))}
          {monthCells(y, m0).map((k, i) => {
            // 줄 높이는 px 로 고정: 글자를 키워도 여섯 줄이 한눈에 들어오게 (숫자는 두 자리라 44px 안에 들어간다)
            if (!k) return <span key={i} className="h-[44px]" />
            const on = k === sel
            return (
              <button
                key={i}
                type="button"
                aria-pressed={on}
                aria-label={dayText(k) + (k === today ? ', 오늘' : '')}
                aria-current={k === today ? 'date' : undefined}
                disabled={!ok(k)}
                tabIndex={on || (sel.slice(0, 7) !== view && k.endsWith('-01')) ? 0 : -1}
                onClick={() => setSel(k)}
                className="group grid h-[44px] place-items-center text-md tabular-nums outline-none disabled:opacity-30"
              >
                <span
                  className={cn(
                    'grid size-[40px] place-items-center rounded-full transition-colors group-focus-visible:ring-2 group-focus-visible:ring-ring',
                    on ? 'bg-primary font-bold text-primary-foreground' : k === today ? 'border border-primary font-semibold text-primary' : 'group-active:bg-muted',
                  )}
                >
                  {+k.slice(8)}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </PickSheet>
  )
}

function Arrow({ dir, label, disabled, onClick }: { dir: 1 | -1; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="grid size-[48px] shrink-0 place-items-center rounded-full text-foreground active:bg-muted disabled:opacity-30">
      {dir > 0 ? <ChevronRight className="size-5" aria-hidden /> : <ChevronLeft className="size-5" aria-hidden />}
    </button>
  )
}

/* ---------- 달 ---------- */

/** 그 해의 달 열두 개 (value 는 'YYYY-MM', 아직 없으면 '') */
function MonthGrid({ y, value, min, max, onChange }: { y: number; value: string; min?: string; max?: string; onChange: (key: string) => void }) {
  const now = dayKey().slice(0, 7)
  return (
    <div className="grid grid-cols-4 gap-2">
      {Array.from({ length: 12 }, (_, i) => {
        const k = monthKey(y, i)
        const on = k === value
        return (
          <button
            key={i}
            type="button"
            aria-pressed={on}
            aria-label={monthText(k)}
            disabled={(!!min && k < min) || (!!max && k > max)}
            onClick={() => onChange(k)}
            className={cn(
              'min-h-12 rounded-md border text-md font-semibold tabular-nums active:bg-muted disabled:opacity-30',
              on ? 'border-primary bg-secondary text-secondary-foreground' : k === now ? 'border-primary/60 text-primary' : 'text-foreground',
            )}
          >
            {i + 1}월
          </button>
        )
      })}
    </div>
  )
}

/** 달 칸. 비워 둘 수 있다 (value 없음) */
export function MonthField({ value, onChange, label, min, max, className }: { value?: string; onChange: (key: string | undefined) => void; label: string; min?: string; max?: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const [y, setY] = useState(0)
  return (
    <>
      <PickButton label={label} text={monthText(value) || '달 고르기'} muted={!value} icon={CalendarDays} className={className} onClick={() => (setY(+(value || dayKey()).slice(0, 4)), setOpen(true))} />
      {open && (
        <PickSheet title={label} onClose={() => setOpen(false)}>
          <div className="flex items-center justify-between">
            <Arrow dir={-1} label="이전 해" disabled={!!min && y <= +min.slice(0, 4)} onClick={() => setY(y - 1)} />
            <span className="text-md font-semibold tabular-nums" aria-live="polite">
              {y}년
            </span>
            <Arrow dir={1} label="다음 해" disabled={!!max && y >= +max.slice(0, 4)} onClick={() => setY(y + 1)} />
          </div>
          <MonthGrid
            y={y}
            value={value ?? ''}
            min={min}
            max={max}
            onChange={(k) => {
              onChange(k)
              setOpen(false)
            }}
          />
          {value && (
            <Button
              variant="ghost"
              className="text-muted-foreground"
              onClick={() => {
                onChange(undefined)
                setOpen(false)
              }}
            >
              비우기
            </Button>
          )}
        </PickSheet>
      )}
    </>
  )
}

/* ---------- 시각 ---------- */

/** 시각 칸 ('HH:MM', 5분 간격) */
export function TimeField({ value, onChange, label, disabled, className }: { value: string; onChange: (t: string) => void; label: string; disabled?: boolean; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <PickButton label={label} text={timeText(value)} icon={Clock} disabled={disabled} className={className} onClick={() => setOpen(true)} />
      {open && <TimeSheet value={value} onChange={onChange} label={label} onClose={() => setOpen(false)} />}
    </>
  )
}

const HOURS = Array.from({ length: 12 }, (_, i) => String(i || 12))

function TimeSheet({ value, onChange, label, onClose }: { value: string; onChange: (t: string) => void; label: string; onClose: () => void }) {
  const [t, setT] = useState(() => splitTime(value))
  const [mins] = useState(() => minuteItems(t.min))
  return (
    <PickSheet
      title={label}
      onClose={onClose}
      footer={
        <Ok
          onClick={() => {
            onChange(joinTime(t.pm, t.h, t.min))
            onClose()
          }}
        />
      }
    >
      <WheelRow>
        <Wheel label="오전, 오후" items={['오전', '오후']} index={t.pm} onChange={(i) => setT((c) => ({ ...c, pm: i as 0 | 1 }))} className="w-24" />
        <Wheel label="시" items={HOURS} index={t.h} onChange={(i) => setT((c) => ({ ...c, h: i }))} className="w-20" />
        <span aria-hidden className="relative self-center pb-1 text-title2 font-bold">
          :
        </span>
        <Wheel label="분" items={mins.map((m) => String(m).padStart(2, '0'))} index={mins.indexOf(t.min)} onChange={(i) => setT((c) => ({ ...c, min: mins[i] }))} className="w-20" />
      </WheelRow>
      <p className="sr-only" aria-live="polite">
        {timeText(joinTime(t.pm, t.h, t.min))}
      </p>
    </PickSheet>
  )
}

/* ---------- 목록에서 하나 ---------- */

export interface Option {
  value: string
  label: string
  /** 이름 아래 작은 글 */
  sub?: string
}

/** 목록 칸. cols: 이름이 짧으면(도시) 여러 칸으로 놓아 한눈에 보이게 */
export function SelectField({ value, onChange, options, label, cols = 1, className }: { value: string; onChange: (v: string) => void; options: Option[]; label: string; cols?: 1 | 3; className?: string }) {
  const [open, setOpen] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open) list.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [open])
  return (
    <>
      <PickButton label={label} text={options.find((o) => o.value === value)?.label ?? value} icon={ChevronDown} className={className} onClick={() => setOpen(true)} />
      {open && (
        <PickSheet title={label} onClose={() => setOpen(false)}>
          <div ref={list} role="radiogroup" aria-label={label} className={cn('grid gap-2', cols === 3 && 'grid-cols-3')}>
            {options.map((o) => {
              const on = o.value === value
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    onChange(o.value)
                    setOpen(false)
                  }}
                  className={cn(
                    'flex min-h-12 min-w-0 items-center gap-2 rounded-md border px-4 py-2 text-md active:bg-muted',
                    cols === 3 ? 'justify-center px-2 font-semibold' : 'text-left',
                    on ? 'border-primary bg-secondary text-secondary-foreground' : 'text-foreground',
                  )}
                >
                  <span className={cn('flex min-w-0 flex-col', cols === 1 && 'flex-1')}>
                    <span className={cn('break-words', on && 'font-semibold')}>{o.label}</span>
                    {o.sub && <span className="text-cap text-muted-foreground">{o.sub}</span>}
                  </span>
                  {on && cols === 1 && <Check className="size-5 shrink-0 text-primary" aria-hidden />}
                </button>
              )
            })}
          </div>
        </PickSheet>
      )}
    </>
  )
}
