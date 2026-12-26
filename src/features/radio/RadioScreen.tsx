import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check, Download, Ear, Gauge, LoaderCircle, Pause, Play, RotateCcw, RotateCw } from 'lucide-react'
import { TopBar } from '@/components/TopBar'
import { SwitchMark } from '@/components/ui/switch'
import { useBackGuard } from '@/components/LeaveSheet'
import { cn } from '@/lib/utils'
import { categoryOf, chapterAt, fmtClock, fmtMB, fmtMin, loadCatalog, loadScript, segmentAt, shownWords, wordPattern, type Category, type Chapter, type Episode, type IndexEntry, type RadioCatalog, type ScriptDoc, type Segment } from './episodes'
import { RADIO_SPEEDS, openEpisode, radioPause, radioPlay, radioSeek, radioSkip, radioSpeed, radioToggle, speedText, syncRadioFromNative, tellQueue, tellWidget, type RadioState } from './radioPlayer'
import { getRadioPrefs, noteEpisodes, onRadioPositions, radioPositions, setRadioPrefs, takeRadioStart, type RadioPosMap, type RadioPrefs } from './radioStore'
import { canDownload, downloadEpisode, downloadedMap, onRadioFiles, removeEpisodeFile, type RadioFile } from './radioFiles'
import { LangTag, ProgressLine, Thumb, useMeanings, useRadio } from './RadioParts'
import { RadioShelf, ShortTitle } from './RadioShelf'
import { RadioSearch } from './RadioSearch'
import { lookOf, queueAfter } from './shelf'
import { radioTarget, type SoundStart } from '@/features/sound/data'
import { tokenRefused } from '@/native/privateAccess'
import './radio.css'

/*
 * 라디오 (12/13): AI 팟캐스트 회차를 고르고 듣는다. 출퇴근길 오른손 한 손 — 고르기·재생 단추는 모두 아래쪽.
 * 목록: RadioShelf.tsx (12/25 서가) — 카테고리 칸, 다음 차례, 새로 들어온 회차, 카테고리 안 묶음. 나누는 규칙은 shelf.ts.
 * 플레이어: 표지(목표 단어와 뜻) ↔ 스크립트(지금 줄 강조·따라 굴림·줄 누르면 그 자리로), 15초 뒤로·30초 앞으로, 빠르기 여섯 단계.
 * 나갈 때 (12/25 사용자): 묻지 않는다. 회차 화면을 나가면 서가 아래 작은 막대(MiniBar)로 계속 나오고, 라디오를 아예 나가면
 *   막대가 없으니 멈추고 자리를 적는다 (단어를 읽어 주는 화면과 소리가 겹치지 않게도). 처음부터 듣기는 목차의 첫 장이나 시크바로.
 * 들은 자리는 radioStore.ts (KV), 재생은 radioPlayer.ts (안드로이드는 재생 서비스).
 */
/** 회차 받기의 지금 모습: 0~1 = 받는 중, 나머지는 못 받은 까닭 */
type DlState = number | 'err' | 'token' | 'missing'

export function RadioScreen({ onExit, onSoundTrain }: { onExit: () => void; onSoundTrain?: (st: SoundStart) => void }) {
  const [c, setC] = useState<RadioCatalog | null>(null)
  const [pos, setPos] = useState<RadioPosMap>({})
  const [prefs, setPrefs] = useState<RadioPrefs | null>(null)
  const [files, setFiles] = useState<Record<string, RadioFile>>({})
  const [seen, setSeen] = useState<Record<string, number>>({})
  // 'token' = 넣어 둔 토큰이 안 돼서 못 받았다 (12/24 QA: 전에는 이때도 인터넷을 확인하라고 했다)
  // 'missing' = 404: 토큰이 저장소를 못 볼 때도, 그 회차 파일이 없을 때도 나온다. 토큰 탓으로만 말하지 않는다 (12/25 검토)
  const [dl, setDl] = useState<Record<string, DlState>>({})
  const [playerId, setPlayerId] = useState<string | null>(null)
  // 서가에서 보던 카테고리('all' = 첫 화면), 찾기 화면과 찾던 말 (12/25)
  const [tab, setTab] = useState('all')
  const [finding, setFinding] = useState(false)
  const [q, setQ] = useState('')
  // 화면마다 보던 스크롤 자리. 회차를 듣거나 찾고 돌아오면 보던 자리로
  const view = playerId ? '' : finding ? 'find' : tab
  const kept = useRef<Record<string, number>>({})
  const rs = useRadio()

  useEffect(() => {
    let alive = true
    void (async () => {
      await syncRadioFromNative()
      const [cat, m, p, f] = await Promise.all([loadCatalog(), radioPositions(), getRadioPrefs(), downloadedMap()])
      const s = await noteEpisodes(cat.episodes)
      if (!alive) return
      setSeen(s)
      setC(cat)
      setPos({ ...m })
      setPrefs(p)
      setFiles(f)
      void tellWidget()
      const start = takeRadioStart()
      const ep = start && cat.episodes.find((e) => e.id === start.id)
      if (ep) {
        // 홈·위젯에서 바로 플레이어로 와도 뒤로 가면 라디오 목록 (다른 회차를 고를 수 있게)
        setPlayerId(ep.id)
        void openEpisode(ep, { autoplay: start.auto })
      }
    })()
    const offP = onRadioPositions((m) => setPos({ ...m }))
    const offF = onRadioFiles(() => void downloadedMap().then(setFiles))
    return () => {
      alive = false
      offP()
      offF()
    }
  }, [])

  const ep = (playerId && c?.episodes.find((e) => e.id === playerId)) || null

  // 위젯 ⏭ 로 재생 서비스가 다른 회차를 틀기 시작하면 플레이어도 그 회차로
  useEffect(() => {
    if (rs.id && rs.playing) setPlayerId((id) => (id && id !== rs.id ? rs.id : id))
  }, [rs.id, rs.playing])

  // 목록 ↔ 플레이어를 오갈 때 맨 위부터 (레이아웃 효과: 스크립트가 지금 줄로 굴리는 것보다 먼저)
  useLayoutEffect(() => {
    window.scrollTo(0, kept.current[view] ?? 0)
    delete kept.current[view]
  }, [playerId, view])

  function back() {
    // 회차 화면 → 보던 서가나 찾기 (소리는 막대로 계속), 카테고리 → 서가 첫 화면, 첫 화면 → 라디오 밖
    if (ep) return setPlayerId(null)
    if (finding) {
      setQ('')
      return setFinding(false)
    }
    if (tab !== 'all') return setTab('all')
    // 음성을 받는 중에 나가면, 다 받아도 저절로 틀지 않게
    if (rs.playing || rs.fetch != null) radioPause()
    onExit()
  }
  useBackGuard(back)

  function show(e: Episode) {
    kept.current[view] = window.scrollY
    setPlayerId(e.id)
  }

  /** 회차를 열고 튼다. at: 찾은 단어가 나오는 시각부터 */
  function play(e: Episode, at?: number) {
    show(e)
    void openEpisode(e, { at, autoplay: true })
  }

  async function changePrefs(p: Partial<RadioPrefs>) {
    setPrefs(await setRadioPrefs(p))
  }

  async function download(e: Episode) {
    if (!c) return
    setDl((d) => ({ ...d, [e.id]: 0 }))
    try {
      await downloadEpisode(e, c.audioBase, (r) => setDl((d) => ({ ...d, [e.id]: r })))
      setDl((d) => {
        const { [e.id]: _, ...rest } = d
        void _
        return rest
      })
    } catch (err) {
      const code = String((err as { code?: string } | null)?.code)
      setDl((d) => ({ ...d, [e.id]: code === '404' ? 'missing' : tokenRefused(err) ? 'token' : 'err' }))
    }
  }

  if (!c || !prefs)
    return (
      <div className="flex min-h-dvh flex-col">
        <TopBar title="라디오" onBack={onExit} />
        <p className="px-4 py-8 text-muted-foreground">불러오는 중…</p>
      </div>
    )

  if (ep)
    return (
      <PlayerView
        key={ep.id}
        c={c}
        ep={ep}
        rs={rs}
        prefs={prefs}
        saved={pos[ep.id]}
        file={files[ep.id]}
        dl={dl[ep.id]}
        onBack={back}
        onView={(v) => void changePrefs({ view: v })}
        next={queueAfter(c.episodes, pos, ep.id)[0]}
        onAutoNext={(on) => void changePrefs({ autoNext: on }).then(() => tellQueue())}
        onNext={(e) => {
          setPlayerId(e.id)
          void openEpisode(e, { autoplay: true })
        }}
        onDownload={() => void download(ep)}
        onRemove={() => void removeEpisodeFile(ep)}
        onSoundTrain={
          // 발음 회차 → 귀 훈련 (12/13): 라디오는 멈추고 그 회차 짝·연음으로
          onSoundTrain &&
          (() => {
            radioPause()
            onSoundTrain(radioTarget(ep))
          })
        }
      />
    )

  if (finding) return <RadioSearch c={c} pos={pos} files={files} seen={seen} rs={rs} q={q} onQ={setQ} onBack={back} onOpen={play} onShow={show} />

  return (
    <RadioShelf
      c={c}
      pos={pos}
      prefs={prefs}
      files={files}
      seen={seen}
      rs={rs}
      tab={tab}
      onTab={setTab}
      onPrefs={(p) => void changePrefs(p)}
      onBack={back}
      onFind={() => {
        kept.current[view] = window.scrollY
        setFinding(true)
      }}
      onOpen={play}
      onShow={show}
    />
  )
}

/* ---------------- 플레이어 ---------------- */

function PlayerView({
  c,
  ep,
  rs,
  prefs,
  saved,
  file,
  dl,
  next,
  onBack,
  onView,
  onAutoNext,
  onNext,
  onDownload,
  onRemove,
  onSoundTrain,
}: {
  c: RadioCatalog
  ep: Episode
  rs: RadioState
  prefs: RadioPrefs
  saved?: { pos: number; dur: number }
  file?: RadioFile
  dl?: DlState
  /** 이어 틀 차례의 첫 회차 */
  next?: Episode
  onBack: () => void
  onView: (v: RadioPrefs['view']) => void
  onAutoNext: (on: boolean) => void
  onNext: (e: Episode) => void
  onDownload: () => void
  onRemove: () => void
  onSoundTrain?: () => void
}) {
  const cat = categoryOf(c, ep.category)
  const here = rs.id === ep.id
  const dur = (here && rs.dur) || saved?.dur || ep.durationSec
  const at = here ? rs.pos : (saved?.pos ?? 0)
  const [doc, setDoc] = useState<ScriptDoc | null | undefined>(undefined)
  const [speedOpen, setSpeedOpen] = useState(false)
  const [drag, setDrag] = useState<number | null>(null)
  const [follow, setFollow] = useState(true)

  useEffect(() => {
    void loadScript(ep).then(setDoc)
  }, [ep])

  const segs = doc === undefined ? undefined : doc && doc.segments.length ? doc.segments : null
  const chapters = doc?.chapters ?? []
  // 자료에 단어가 없을 때도 같은 빈 배열 (12/20 D5: 매번 새 [] 라 아래 pat 이 렌더마다 정규식을 새로 만들던 것)
  const index = doc?.index ?? EMPTY_INDEX
  const keyPoints = doc?.keyPoints ?? []
  const pat = useMemo(() => wordPattern([...new Set([...ep.words, ...(ep.plannedWords ?? []), ...index.map((x) => x.term)])]), [ep, index])
  // 탭은 자료가 있는 것만 (회차 노트가 아직 없으면 표지만)
  const tabs: { v: RadioPrefs['view']; label: string }[] = [
    { v: 'cover', label: '표지' },
    ...(chapters.length ? [{ v: 'chapters' as const, label: '목차' }] : []),
    ...(segs ? [{ v: 'script' as const, label: '스크립트' }] : []),
    ...(index.length ? [{ v: 'index' as const, label: '단어' }] : []),
  ]
  const view: RadioPrefs['view'] = doc === undefined || tabs.some((t) => t.v === prefs.view) ? prefs.view : 'cover'
  const shown = drag ?? at
  const chIdx = chapterAt(chapters, shown)

  // 보기를 바꾸면 맨 위부터 (스크립트는 그다음 지금 줄로 굴린다)
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [view])

  /** 그 시각으로 옮기고 튼다 (트는 중이어도 바로 — 스크립트 줄 · 목차 · 단어 시각) */
  // 재생 중 pos 가 바뀌어도 같은 함수 (12/20 D5: 줄마다 onJump 가 바뀌어 스크립트 줄을 모두 다시 그리던 것)
  const jump = useCallback(
    (t: number) => {
      setFollow(true)
      if (here && !rs.error) {
        radioSeek(t)
        radioPlay()
      } else void openEpisode(ep, { at: t, autoplay: true })
    },
    [here, rs.error, ep],
  )

  // 시크바에 장 구분 금 (트랙 배경 위에 배경색 틈)
  const ticks = dur
    ? chapters
        .filter((ch) => ch.start > 1)
        .map((ch) => {
          const p = (ch.start / dur) * 100
          return `linear-gradient(to right, transparent calc(${p}% - 1px), var(--background) calc(${p}% - 1px), var(--background) calc(${p}% + 1px), transparent calc(${p}% + 1px))`
        })
        .join(', ')
    : ''

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title={`${cat.icon} ${cat.label}`} onBack={onBack} />
      <div className="flex flex-1 flex-col gap-4 px-4 pb-4">
        {view === 'script' ? (
          <ScriptView ep={ep} cat={cat} segs={segs} t={at} pat={pat} follow={follow} onFollow={setFollow} onJump={jump} />
        ) : view === 'chapters' ? (
          <ChaptersView ep={ep} cat={cat} chapters={chapters} t={at} dur={dur} onJump={jump} />
        ) : view === 'index' ? (
          <IndexView ep={ep} cat={cat} index={index} t={at} onJump={jump} />
        ) : (
          <Cover
            ep={ep}
            cat={cat}
            file={file}
            dl={dl}
            keyPoints={keyPoints}
            pat={pat}
            indexCount={index.length}
            noScript={doc !== undefined && !segs}
            onDownload={onDownload}
            onRemove={onRemove}
            onIndex={() => onView('index')}
          />
        )}
        {view === 'cover' && <NextUp next={next} cat={next && categoryOf(c, next.category)} on={prefs.autoNext} onToggle={onAutoNext} onOpen={onNext} />}
      </div>

      <div className="action-bar flex flex-col gap-3">
        {/* 스크립트 위에 뜨니 바탕을 준다 (글끼리 겹쳐 안 읽혔다, 12/22) */}
        {here && rs.error && (
          <p role="alert" className="rounded-lg border border-danger/40 bg-card px-4 py-3 text-note leading-5 text-danger">
            {rs.error}
          </p>
        )}
        {/* 발음 회차: 들은 소리를 귀 훈련으로 바로 연습 (오른쪽 엄지 자리) */}
        {ep.category === 'pron' && onSoundTrain && (
          <button onClick={onSoundTrain} className="flex items-center gap-1.5 self-end rounded-full bg-card py-2 pr-4 pl-3 text-note font-semibold text-primary shadow-lg ring-1 ring-primary/40 active:bg-muted">
            <Ear className="size-4" /> 이 소리 연습하기
          </button>
        )}
        {/* 폰은 음성을 먼저 받아서 튼다 (받은 파일이어야 자리 이동 · 이어 듣기가 된다, radioPlayer.ts nativeLoad) */}
        {here && rs.fetch != null && !rs.error && <p className="self-start rounded-full border bg-card px-4 py-2 text-note leading-5 text-muted-foreground">음성을 받는 중이에요 {Math.round(rs.fetch * 100)}%</p>}
        {view === 'script' && !follow && segs && (
          <button className="self-start rounded-full border bg-background/80 px-3 py-1.5 text-meta font-semibold text-primary" onClick={() => setFollow(true)}>
            ↓ 지금 읽는 줄로
          </button>
        )}
        {speedOpen && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="빠르기">
            {RADIO_SPEEDS.map((s) => (
              <button
                key={s}
                aria-pressed={rs.speed === s}
                onClick={() => {
                  void radioSpeed(s)
                  setSpeedOpen(false)
                }}
                className={cn('min-h-11 min-w-0 flex-1 rounded-full border px-0 text-meta font-semibold whitespace-nowrap tabular-nums', rs.speed === s ? 'border-primary bg-secondary text-secondary-foreground' : 'bg-background text-muted-foreground')}
              >
                {speedText(s)}
              </button>
            ))}
          </div>
        )}
        {/* 보기 탭: 표지 · 목차 · 스크립트 · 단어 (엄지 자리) */}
        {tabs.length > 1 && (
          <div className="flex rounded-full bg-muted p-1 shadow-[0_8px_24px_-8px_rgb(0_0_0/0.7)]" role="tablist" aria-label="보기">
            {tabs.map((t) => (
              <button
                key={t.v}
                role="tab"
                aria-selected={view === t.v}
                onClick={() => onView(t.v)}
                className={cn('tap-44 h-8 min-w-0 flex-1 rounded-full text-meta font-semibold whitespace-nowrap transition-colors', view === t.v ? 'bg-secondary text-secondary-foreground ring-1 ring-primary/50' : 'text-muted-foreground')}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
        {/* 시크바 (장 구분 금) + 시각 줄 가운데 지금 듣는 장 */}
        <div className="flex flex-col gap-1">
          <input
            type="range"
            min={0}
            max={Math.max(1, Math.round(dur))}
            step={1}
            value={Math.round(shown)}
            onChange={(e) => setDrag(Number(e.target.value))}
            // 끌다가 화면이 굴러가면 pointerup 이 안 온다 → 끌던 값을 버린다 (12/14 R8: 시각 · 막대가 그 값에 멈췄다)
            onPointerCancel={() => setDrag(null)}
            onPointerUp={() => {
              if (drag != null) {
                radioSeek(drag)
                setFollow(true) // 막대를 끈 손짓도 스크립트 따라가기를 멈춰서, 놓으면 옮긴 줄로 다시 따라간다 (12/25)
              }
              setDrag(null)
            }}
            onKeyUp={() => {
              if (drag != null) radioSeek(drag)
              setDrag(null)
            }}
            className="radio-seek w-full"
            style={{ '--p': `${dur ? (shown / dur) * 100 : 0}%`, ...(ticks ? { '--ticks': ticks } : {}) } as React.CSSProperties}
            aria-label="재생 위치"
            aria-valuetext={`${fmtClock(shown)} / ${fmtClock(dur)}`}
          />
          <div className="flex items-center gap-2 text-cap leading-5 text-muted-foreground tabular-nums">
            <span className="shrink-0">{fmtClock(shown)}</span>
            {chIdx >= 0 ? (
              // 누르는 높이 44px (12/26): 위 4px, 아래 12px 빈 틈까지만 넓혀서 재생 막대와 단추 줄에는 안 겹친다
              <button className="-mt-1 -mb-3 flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 pt-1 pb-3" onClick={() => onView('chapters')} aria-label={`지금 듣는 장: ${chapters[chIdx].title}, 목차 보기`}>
                <span className="shrink-0 font-semibold text-primary">
                  {chIdx + 1}/{chapters.length}
                </span>
                <span className="truncate">{chapters[chIdx].title}</span>
              </button>
            ) : (
              <span className="flex-1" />
            )}
            <span className="shrink-0">-{fmtClock(Math.max(0, dur - shown))}</span>
          </div>
        </div>
        {/* 오른손: 큰 재생 단추가 오른쪽 끝 */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSpeedOpen((v) => !v)}
            aria-expanded={speedOpen}
            className={cn('flex h-12 min-w-11 shrink-0 flex-col items-center justify-center rounded-full px-2 text-cap leading-4 font-semibold active:bg-muted', rs.speed !== 1 ? 'text-primary' : 'text-muted-foreground')}
            aria-label={`빠르기 ${speedText(rs.speed)}`}
          >
            <Gauge className="size-5" />
            <span className="tabular-nums">{speedText(rs.speed)}</span>
          </button>
          <div className="flex-1" />
          <button className="relative grid size-14 place-items-center rounded-full active:bg-muted disabled:opacity-40" aria-label="15초 뒤로" onClick={() => radioSkip(-15)} disabled={!here}>
            <RotateCcw className="size-8" strokeWidth={1.6} />
            <span className="absolute text-cap font-bold tabular-nums">15</span>
          </button>
          <button className="relative grid size-14 place-items-center rounded-full active:bg-muted disabled:opacity-40" aria-label="30초 앞으로" onClick={() => radioSkip(30)} disabled={!here}>
            <RotateCw className="size-8" strokeWidth={1.6} />
            <span className="absolute text-cap font-bold tabular-nums">30</span>
          </button>
          <button
            className="grid size-16 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_24px_-8px_rgb(0_0_0/0.7)] active:scale-95"
            aria-label={here && rs.playing ? '멈춤' : '재생'}
            onClick={() => (here ? radioToggle() : void openEpisode(ep, { autoplay: true }))}
          >
            {here && rs.loading && rs.playing ? <LoaderCircle className="size-7 animate-spin" /> : here && rs.playing ? <Pause className="size-7 fill-current" /> : <Play className="size-7 translate-x-0.5 fill-current" />}
          </button>
        </div>
      </div>
    </div>
  )
}

function Cover({
  ep,
  cat,
  file,
  dl,
  keyPoints,
  pat,
  indexCount,
  noScript,
  onDownload,
  onRemove,
  onIndex,
}: {
  ep: Episode
  cat: Category
  file?: RadioFile
  dl?: DlState
  keyPoints: string[]
  pat: RegExp | null
  indexCount: number
  noScript: boolean
  onDownload: () => void
  onRemove: () => void
  onIndex: () => void
}) {
  const words = shownWords(ep)
  const hasIndex = indexCount > 0
  const meanings = useMeanings(hasIndex ? [] : words)

  return (
    <>
      {/* 글자를 키우거나 화면이 낮으면 표지가 자리를 내준다: 제목이 아래 재생 줄 뒤로 숨었다 (12/27) */}
      <Thumb ep={ep} cat={cat} className="size-[max(112px,min(72vw,280px,100dvh_-_30rem))] rounded-[32px] text-7xl" />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2 text-meta text-muted-foreground">
          <LangTag lang={ep.lang} />
          <span className="tabular-nums">{fmtMin(ep.durationSec)}</span>
        </div>
        <h2 className="text-title2 leading-8 font-bold break-keep">{ep.title}</h2>
        {ep.summary && <p className="text-body leading-6 text-foreground/80 break-keep">{ep.summary}</p>}
      </div>

      {/* 핵심 요약 (회차 노트) */}
      {keyPoints.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-meta font-semibold text-muted-foreground">핵심 요약</h3>
          <ol className="flex flex-col gap-2.5">
            {keyPoints.map((p, i) => (
              <li key={i} className="flex gap-2.5 text-body leading-6 break-keep">
                <span aria-hidden className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary/15 text-cap font-bold text-primary tabular-nums">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <Highlight text={p} pat={pat} />
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* 받아 두기 (안드로이드 앱) */}
      {canDownload() ? (
        <div className="flex items-center gap-3 text-note">
          {file ? (
            <>
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 text-success">
                <Check className="size-4 shrink-0" />
                <span className="whitespace-nowrap">받아 뒀어요,</span>
                <span className="whitespace-nowrap">인터넷 없이 들어요 ({fmtMB(file.bytes)})</span>
              </span>
              <button className="tap-44 h-9 rounded-full px-3 text-meta font-semibold text-muted-foreground active:bg-muted" onClick={onRemove}>
                지우기
              </button>
            </>
          ) : typeof dl === 'number' ? (
            <span className="flex flex-1 flex-col gap-1.5">
              <span className="text-muted-foreground tabular-nums">받는 중 {Math.round(dl * 100)}%</span>
              <ProgressLine value={dl} />
            </span>
          ) : (
            <>
              <span className="flex-1 text-meta leading-5 text-muted-foreground">{dl === 'token' ? '받지 못했어요. 넣어 둔 토큰이 안 돼요. 설정의 「도움말, 버전」에서 토큰을 확인해 주세요.' : dl === 'missing' ? '받지 못했어요. 이 회차의 음성을 찾지 못했어요. 다른 회차도 안 되면 설정의 「도움말, 버전」에서 토큰을 확인해 주세요.' : dl === 'err' ? '받지 못했어요. 인터넷을 확인하고 「받기」를 다시 눌러 주세요.' : '지금은 인터넷으로 들어요. 받아 두면 지하철에서도 끊기지 않아요.'}</span>
              <button className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-meta font-semibold active:bg-muted" onClick={onDownload}>
                <Download className="size-4" /> 받기{ep.bytes ? ` ${fmtMB(ep.bytes)}` : ''}
              </button>
            </>
          )}
        </div>
      ) : null}

      {/* 단어: 인덱스가 있으면 「단어」 탭으로(뜻 + 나오는 시각), 없으면 여기서 뜻만 */}
      {hasIndex ? (
        <button className="-my-3 flex min-h-11 items-center self-start text-left text-note font-semibold text-primary" onClick={onIndex}>
          이 회차 {ep.category === 'pron' && !words.length ? '구절' : '단어'} {indexCount}개, 나오는 자리로 가기 ›
        </button>
      ) : (
        words.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="text-meta font-semibold text-muted-foreground">이번 회차 단어 {words.length}개</h3>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2">
              {words.map((w) => (
                <li key={w} className="flex min-w-0 flex-col">
                  <span lang="en" className="font-word truncate text-md font-semibold">{w}</span>
                  <span className="truncate text-cap leading-4 text-muted-foreground">{meanings[w.toLowerCase()] ?? ''}</span>
                </li>
              ))}
            </ul>
          </section>
        )
      )}

      {noScript && <p className="text-meta text-muted-foreground">스크립트는 아직 준비 중이에요.</p>}
    </>
  )
}

/** 이어 틀기 스위치와 다음 회차 (12/25). 누르면 지금 바로 다음 회차로 */
function NextUp({ next, cat, on, onToggle, onOpen }: { next?: Episode; cat?: Category; on: boolean; onToggle: (on: boolean) => void; onOpen: (e: Episode) => void }) {
  if (!next || !cat) return null
  return (
    <section className={cn('mt-2 flex flex-col gap-1 border-t pt-3', lookOf(next.category).tone)}>
      <button role="switch" aria-checked={on} onClick={() => onToggle(!on)} className="flex min-h-12 items-center gap-3 text-left">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-body leading-6 font-semibold">이어 틀기</span>
          <span className="text-meta leading-5 text-muted-foreground break-keep">{on ? '이 회차가 끝나면 다음 회차를 틀어요.' : '이 회차가 끝나면 멈춰요.'}</span>
        </span>
        <SwitchMark on={on} />
      </button>
      <button onClick={() => onOpen(next)} aria-label={`다음 회차 지금 듣기: ${cat.label}, ${next.title}, ${fmtMin(next.durationSec)}`} className="flex items-center gap-3 py-2 text-left active:opacity-70">
        <Thumb ep={next} cat={cat} className="size-[60px] rounded-[18px]" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-cap leading-4 text-[var(--rc)]">다음 회차, {cat.label}</span>
          <span className="line-clamp-2 text-body leading-5 font-semibold break-keep">
            <ShortTitle ep={next} />
          </span>
          <span className="text-cap leading-4 text-muted-foreground tabular-nums">{fmtMin(next.durationSec)}</span>
        </span>
      </button>
    </section>
  )
}

/** 목차 · 스크립트 · 단어 보기 위쪽 작은 머리 */
function EpHeader({ ep, cat, sub }: { ep: Episode; cat: Category; sub: string }) {
  return (
    <div className="flex items-center gap-3">
      <Thumb ep={ep} cat={cat} className="size-12 rounded-[14px] text-xl" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="truncate text-body leading-6 font-semibold">{ep.title}</p>
        <p className="text-cap leading-4 text-muted-foreground">{sub}</p>
      </div>
    </div>
  )
}

/* ---------------- 목차 ---------------- */

function ChaptersView({ ep, cat, chapters, t, dur, onJump }: { ep: Episode; cat: Category; chapters: Chapter[]; t: number; dur: number; onJump: (t: number) => void }) {
  const cur = chapterAt(chapters, t)
  return (
    <>
      <EpHeader ep={ep} cat={cat} sub="장을 누르면 그 시각부터 들어요. 듣는 중에도 바로 옮겨 가요." />
      <ol className="flex flex-col gap-1 pb-8">
        {chapters.map((ch, i) => {
          const end = chapters[i + 1]?.start ?? dur
          const now = i === cur
          return (
            <li key={i}>
              <button
                onClick={() => onJump(ch.start)}
                aria-current={now ? 'step' : undefined}
                aria-label={`${i + 1}장 ${ch.title}, ${fmtClock(ch.start)}부터 듣기`}
                className={cn('flex w-full items-start gap-3 rounded-[16px] px-3 py-3 text-left transition-colors active:bg-primary/20', now && 'bg-primary/10')}
              >
                <span aria-hidden className={cn('grid size-7 shrink-0 place-items-center rounded-full text-meta font-bold tabular-nums', now ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
                  {i + 1}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className={cn('text-md leading-6 break-keep', now ? 'font-bold text-foreground' : 'font-semibold text-foreground/85')}>{ch.title}</span>
                  <span className="flex items-center gap-2 text-cap leading-4 text-muted-foreground tabular-nums">
                    <span className={now ? 'font-semibold text-primary' : ''}>▶ {fmtClock(ch.start)},</span>
                    <span>{fmtMin(Math.max(0, end - ch.start))}{now ? ',' : ''}</span>
                    {now && <span className="font-semibold text-primary">지금 듣는 장</span>}
                  </span>
                  {now && <ProgressLine value={(t - ch.start) / Math.max(1, end - ch.start)} className="mt-1" />}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </>
  )
}

/* ---------------- 단어 (인덱스) ---------------- */

function IndexView({ ep, cat, index, t, onJump }: { ep: Episode; cat: Category; index: IndexEntry[]; t: number; onJump: (t: number) => void }) {
  const meanings = useMeanings(index.filter((x) => !x.ko).map((x) => x.term))
  return (
    <>
      <EpHeader ep={ep} cat={cat} sub="시각을 누르면 그 단어가 나오는 자리부터 들어요" />
      <ul className="flex flex-col gap-4 pb-8">
        {index.map((x) => (
          <li key={x.term} className="flex flex-col gap-2">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              <span lang="en" className="font-word min-w-0 break-words text-lead leading-6 font-semibold">{x.term}</span>
              <span className="truncate text-meta text-muted-foreground">{x.ko ?? meanings[x.term.toLowerCase()] ?? ''}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {x.times.map((tt) => {
                // 지금 이 대목을 듣는 중이면 칠한다
                const now = t >= tt - 0.5 && t < tt + 8
                return (
                  <button
                    key={tt}
                    onClick={() => onJump(tt)}
                    aria-label={`${x.term}, ${fmtClock(tt)}부터 듣기`}
                    className={cn('tap-44 inline-flex h-9 items-center gap-1 rounded-full px-3 text-meta font-semibold tabular-nums transition-colors active:bg-primary/30', now ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary')}
                  >
                    <Play className="size-3 fill-current" /> {fmtClock(tt)}
                  </button>
                )
              })}
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

/* ---------------- 스크립트 ---------------- */

const EMPTY_INDEX: IndexEntry[] = []

function ScriptView({
  ep,
  cat,
  segs,
  t,
  pat,
  follow,
  onFollow,
  onJump,
}: {
  ep: Episode
  cat: Category
  segs: Segment[] | null | undefined
  t: number
  pat: RegExp | null
  follow: boolean
  onFollow: (on: boolean) => void
  onJump: (t: number) => void
}) {
  const idx = segs ? segmentAt(segs, t) : -1
  const refs = useRef<(HTMLLIElement | null)[]>([])
  const setRef = useCallback((i: number, el: HTMLLIElement | null) => {
    refs.current[i] = el
  }, [])
  const words = shownWords(ep)

  // 손가락으로 굴리면 따라가기를 멈춘다 (「지금 읽는 줄로」로 다시)
  useEffect(() => {
    const stop = () => onFollow(false)
    window.addEventListener('touchmove', stop, { passive: true })
    window.addEventListener('wheel', stop, { passive: true })
    return () => {
      window.removeEventListener('touchmove', stop)
      window.removeEventListener('wheel', stop)
    }
  }, [onFollow])

  // 처음 열 때는 바로, 그다음부터는 부드럽게 지금 줄로
  const first = useRef(true)
  useEffect(() => {
    const el = follow && idx >= 0 ? refs.current[idx] : null
    if (!el) return
    el.scrollIntoView({ block: 'center', behavior: first.current ? 'auto' : 'smooth' })
    first.current = false
  }, [idx, follow])

  return (
    <>
      <EpHeader ep={ep} cat={cat} sub="줄을 누르면 그 시각부터 들어요. 이 회차 단어는 색으로 표시해요." />
      {/* 이 회차 단어: 발음 회차는 스크립트에 짝 단어가 한글 표기(라이트·로드)로 남기도 해서 따로 보여 준다 */}
      {words.length > 0 && (
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]" role="list" aria-label="이 회차 단어">
          <span className="shrink-0 self-center pr-1 text-cap font-semibold text-muted-foreground">이 회차 단어</span>
          {words.map((w) => (
            <span lang="en" key={w} role="listitem" className="font-word inline-flex h-7 shrink-0 items-center rounded-full bg-primary/10 px-2.5 text-meta font-semibold text-primary">
              {w}
            </span>
          ))}
        </div>
      )}
      {segs === undefined ? (
        <p className="text-muted-foreground">불러오는 중…</p>
      ) : segs === null ? (
        <p className="text-body text-muted-foreground">이 회차는 스크립트가 아직 없어요.</p>
      ) : (
        <ol className="flex flex-col gap-1 pb-8">
          {segs.map((s, i) => (
            <ScriptLine key={i} s={s} i={i} active={i === idx} pat={pat} onJump={onJump} setRef={setRef} />
          ))}
        </ol>
      )}
    </>
  )
}

/**
 * 스크립트 한 줄 (12/20 D5): 재생 중 1초에 몇 번씩 ScriptView 가 다시 그려져도, 지금 줄이 바뀐 두 줄만 다시 그린다
 * (예전엔 200~460줄이 모두, 줄마다 Highlight 정규식까지 다시 돌았다). props 는 모두 값이거나 고정 함수여야 memo 가 듣는다
 */
const ScriptLine = memo(function ScriptLine({
  s,
  i,
  active,
  pat,
  onJump,
  setRef,
}: {
  s: Segment
  i: number
  active: boolean
  pat: RegExp | null
  onJump: (t: number) => void
  setRef: (i: number, el: HTMLLIElement | null) => void
}) {
  return (
    <li ref={(el) => setRef(i, el)}>
      {/* 누를 수 있다는 표시 (12/13 사용자): 줄마다 왼쪽에 시작 시각, 누르는 동안 주색 바탕 */}
      <button
        onClick={() => onJump(s.start)}
        aria-label={`${fmtClock(s.start)}부터 듣기: ${s.text}`}
        className={cn(
          'flex w-full gap-2 rounded-[16px] py-2 pr-3 pl-2 text-left break-keep transition-colors duration-300 active:bg-primary/20',
          active ? 'bg-primary/10 text-lead leading-7 font-semibold text-foreground' : 'text-body leading-6 text-muted-foreground',
        )}
      >
        <span aria-hidden className={cn('w-9 shrink-0 pt-px text-right font-sans text-cap font-semibold tabular-nums', active ? 'leading-7 text-primary' : 'leading-6 text-muted-foreground')}>
          {fmtClock(s.start)}
        </span>
        <span lang="en" className={cn('min-w-0 flex-1', s.lang === 'en' && 'font-word')}>
          <Highlight text={s.text} pat={pat} />
        </span>
      </button>
    </li>
  )
})

function Highlight({ text, pat }: { text: string; pat: RegExp | null }) {
  if (!pat) return <>{text}</>
  const parts: React.ReactNode[] = []
  let last = 0
  pat.lastIndex = 0
  for (let m = pat.exec(text); m; m = pat.exec(text)) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    parts.push(
      <span lang="en" key={m.index} className="font-word font-semibold text-primary">
        {m[0]}
      </span>,
    )
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <>{parts}</>
}
