import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BGM_TRACKS } from '@/lib/bgm'
import { myMusicGroups, removeMyMusic, setMyMusicMood, type MyMusic } from '@/lib/myMusic'

/*
 * 내 음악 목록 (12/8): 자른 모음(scripts/music-split.mjs)은 묶음 한 줄로 접어 보여 준다
 * - 묶음 줄: 켬/끔(전체), 낮·밤(전체), 지우기(전체), 눌러서 펼치면 곡마다 ▶ 미리 듣기·낮밤·켬/끔
 * - music-cluster.mjs 로 묶은 곡은 「모음 · 빠른·장조」처럼 소리 특징 묶음마다 한 줄
 * - music-place.mjs 로 장소(맵)를 적은 곡이 있으면 [분위기별][맵별] 보기 단추가 생긴다. 맵별은 📍 장소마다 한 줄 (고른 보기는 이 기기에 기억)
 * - 묶음 없는 곡은 예전처럼 한 줄씩 (낮·밤, 지우기)
 * 줄 모양(row)은 곡 고르기(SettingsScreen BgmPicker)의 것을 그대로 받아 쓴다
 */
type Row = (id: string, title: string, sub: string, extra?: ReactNode) => ReactNode

const MOOD_NEXT = { both: 'day', day: 'night', night: 'both' } as const
const MOOD_LABEL = { both: '낮·밤', day: '낮', night: '밤' } as const
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)}MB`
const pill = 'h-8 shrink-0 rounded-full border px-2 text-[12px] active:bg-muted'
const VIEW_KEY = 'duo.myMusicView'

export function MyMusicList({ mine, skip, onChange, row, anyMood = false }: { mine: MyMusic[]; skip: string[]; onChange: (skip: string[]) => void; row: Row; anyMood?: boolean }) {
  const hasPlace = mine.some((m) => m.place)
  const [view, setView] = useState<'album' | 'place'>(() => {
    try {
      return localStorage.getItem(VIEW_KEY) === 'place' ? 'place' : 'album'
    } catch {
      return 'album'
    }
  })
  const pickView = (v: 'album' | 'place') => {
    setView(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {
      // 저장 못 해도 이번엔 바뀜
    }
  }
  const { albums, singles } = myMusicGroups(mine, hasPlace ? view : 'album')
  const [open, setOpen] = useState<string | null>(null)

  // 이 곡들을 다 끄면 낮이나 밤에 틀 곡이 하나도 안 남나 (직접 고르기 anyMood 면 낮밤 상관없이 하나라도)
  const wouldEmpty = (ids: string[]) =>
    anyMood
      ? BGM_TRACKS.filter((t) => !skip.includes(t.id)).length + mine.filter((m) => !ids.includes(m.id) && !skip.includes(m.id)).length === 0
      : (['day', 'night'] as const).some(
      (md) =>
        BGM_TRACKS.filter((t) => t.mood === md && !skip.includes(t.id)).length +
          mine.filter((m) => (m.mood === md || m.mood === 'both') && !ids.includes(m.id) && !skip.includes(m.id)).length ===
        0,
    )

  const remove = (ms: MyMusic[], label: string) => {
    if (!window.confirm(`${label}을 지울까요? 이 폰에서 지워져요.`)) return
    const ids = ms.map((m) => m.id)
    onChange(skip.filter((x) => !ids.includes(x)))
    void removeMyMusic(ids)
  }

  return (
    <>
      {hasPlace && (
        <div className="flex gap-1.5" role="group" aria-label="내 음악 보기">
          {(
            [
              ['album', '분위기별'],
              ['place', '맵별'],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              aria-pressed={view === v}
              onClick={() => pickView(v)}
              className={`h-8 rounded-full border px-3 text-[12px] font-semibold ${view === v ? 'border-primary/60 bg-secondary text-secondary-foreground' : 'text-muted-foreground'}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {albums.map((a) => {
        const ids = a.tracks.map((m) => m.id)
        const onN = ids.filter((id) => !skip.includes(id)).length
        const size = a.tracks.reduce((s, m) => s + m.size, 0)
        const mood = a.tracks.every((m) => m.mood === a.tracks[0].mood) ? a.tracks[0].mood : null
        const key = `${a.kind}:${a.name}`
        const isOpen = open === key
        return (
          <div key={key} className="flex flex-col gap-1">
            <div className={`flex items-center gap-2 rounded-md border px-2 py-1.5 ${onN ? '' : 'opacity-50'}`}>
              <button className="flex min-w-0 flex-1 flex-col text-left leading-tight" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : key)}>
                <span className="truncate text-[13px] font-semibold">
                  {a.kind === 'place' ? '📍' : '💿'} {a.name}
                </span>
                <span className="truncate text-[12px] text-muted-foreground">
                  {onN === ids.length ? `${ids.length}곡` : `${onN} / ${ids.length}곡 켬`} · {mb(size)} {isOpen ? '▴' : '▾'}
                </span>
              </button>
              <button className={`${pill} font-semibold`} aria-label={`${a.name} 낮밤 바꾸기`} onClick={() => void setMyMusicMood(ids, MOOD_NEXT[mood ?? 'night'])}>
                {mood ? MOOD_LABEL[mood] : '섞임'}
              </button>
              <button className={`${pill} text-muted-foreground`} aria-label={`${a.name} 지우기`} onClick={() => remove(a.tracks, `「${a.name}」 ${ids.length}곡`)}>
                지우기
              </button>
              <AllBox
                label={`${a.name} 전체 틀기`}
                all={onN === ids.length}
                some={onN > 0}
                disabled={onN > 0 && wouldEmpty(ids)}
                onChange={(on) => onChange(on ? skip.filter((x) => !ids.includes(x)) : [...new Set([...skip, ...ids])])}
              />
            </div>
            {isOpen && (
              <div className="flex flex-col gap-1 pl-3">
                {a.tracks.map((m) =>
                  row(
                    m.id,
                    m.name,
                    `${m.track ? `${m.track}번 · ` : ''}${mb(m.size)}`,
                    // 묶음이 정한 낮밤이 안 맞는 곡은 한 곡씩 바꾼다
                    <button className={`${pill} font-semibold`} aria-label={`${m.name} 낮밤 바꾸기`} onClick={() => void setMyMusicMood(m.id, MOOD_NEXT[m.mood])}>
                      {MOOD_LABEL[m.mood]}
                    </button>,
                  ),
                )}
              </div>
            )}
          </div>
        )
      })}
      {singles.map((m) =>
        row(
          m.id,
          m.name,
          `${mb(m.size)}${m.gain < 0.98 ? ` · 소리 ${Math.round(m.gain * 100)}%로 맞춤` : ''}`,
          <>
            <button className={`${pill} font-semibold`} aria-label={`${m.name} 낮밤 바꾸기`} onClick={() => void setMyMusicMood(m.id, MOOD_NEXT[m.mood])}>
              {MOOD_LABEL[m.mood]}
            </button>
            <button className={`${pill} text-muted-foreground`} aria-label={`${m.name} 지우기`} onClick={() => remove([m], `「${m.name}」`)}>
              지우기
            </button>
          </>,
        ),
      )}
    </>
  )
}

/** 묶음 전체 켬/끔 (일부만 켜져 있으면 가운데 줄) */
function AllBox({ label, all, some, disabled, onChange }: { label: string; all: boolean; some: boolean; disabled: boolean; onChange: (on: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = some && !all
  }, [some, all])
  return (
    <input
      ref={ref}
      type="checkbox"
      className="size-5 shrink-0 accent-[var(--primary)]"
      checked={all}
      disabled={disabled}
      aria-label={label}
      // 일부만 켜졌으면 누를 때 전부 켠다
      onChange={() => onChange(!all)}
    />
  )
}
