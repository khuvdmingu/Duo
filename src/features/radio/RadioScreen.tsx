import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check, Download, Ear, Gauge, Image as ImageIcon, LoaderCircle, Pause, Play, RotateCcw, RotateCw, ScrollText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TopBar } from '@/components/TopBar'
import { useBackGuard } from '@/components/LeaveSheet'
import { db } from '@/db/db'
import { cn } from '@/lib/utils'
import { categoryOf, fmtClock, fmtMB, fmtMin, loadCatalog, loadScript, segmentAt, shownWords, sortEpisodes, wordPattern, type Episode, type RadioCatalog, type Segment } from './episodes'
import { RADIO_SPEEDS, nativeRadio, openEpisode, radioPause, radioPlay, radioSeek, radioSkip, radioSpeed, radioStop, radioToggle, speedText, syncRadioFromNative, tellWidget, type RadioState } from './radioPlayer'
import { getRadioPrefs, heardRatio, onRadioPositions, radioPositions, resetPos, resumeOf, savePos, setRadioPrefs, takeRadioStart, type RadioPosMap, type RadioPrefs } from './radioStore'
import { canDownload, downloadEpisode, downloadedMap, onRadioFiles, removeEpisodeFile, type RadioFile } from './radioFiles'
import { LangTag, ProgressLine, ResumeCard, Thumb, useRadio } from './RadioParts'
import { radioTarget, type SoundStart } from '@/features/sound/data'
import './radio.css'

/*
 * 라디오 (12/13): AI 팟캐스트 회차를 고르고 듣는다. 출퇴근길 오른손 한 손 — 고르기·재생 단추는 모두 아래쪽.
 * 목록: 맨 위 「이어서 듣기」, 회차 카드(썸네일·제목·한 줄 요약·길이·진행 언어·들은 정도), 아래에서 카테고리·진행 언어 고르기.
 * 플레이어: 표지(목표 단어와 뜻) ↔ 스크립트(지금 줄 강조·따라 굴림·줄 누르면 그 자리로), 15초 뒤로·30초 앞으로, 빠르기 여섯 단계.
 * 나갈 때: 「여기까지 듣고 나중에 이어 들을까요?」 — 이어 듣기로 저장 / 처음부터 다시 / 계속 듣기.
 * 들은 자리는 radioStore.ts (KV), 재생은 radioPlayer.ts (안드로이드는 재생 서비스).
 */
export function RadioScreen({ onExit, onSoundTrain }: { onExit: () => void; onSoundTrain?: (st: SoundStart) => void }) {
  const [c, setC] = useState<RadioCatalog | null>(null)
  const [pos, setPos] = useState<RadioPosMap>({})
  const [prefs, setPrefs] = useState<RadioPrefs | null>(null)
  const [files, setFiles] = useState<Record<string, RadioFile>>({})
  const [dl, setDl] = useState<Record<string, number | 'err'>>({})
  const [playerId, setPlayerId] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const rs = useRadio()

  useEffect(() => {
    let alive = true
    void (async () => {
      await syncRadioFromNative()
      const [cat, m, p, f] = await Promise.all([loadCatalog(), radioPositions(), getRadioPrefs(), downloadedMap()])
      if (!alive) return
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

  // 목록 ↔ 플레이어를 오갈 때 맨 위부터 (레이아웃 효과: 스크립트가 지금 줄로 굴리는 것보다 먼저)
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [playerId])

  function leavePlayer() {
    setAsking(false)
    setPlayerId(null)
  }

  function back() {
    if (!ep) return onExit()
    const here = rs.id === ep.id
    const dur = rs.dur || ep.durationSec
    if (here && !rs.ended && (rs.playing || (rs.pos >= 15 && rs.pos < dur - 15))) setAsking(true)
    else {
      if (here && rs.playing) radioPause()
      leavePlayer()
    }
  }
  useBackGuard(back)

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
    } catch {
      setDl((d) => ({ ...d, [e.id]: 'err' }))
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
      <>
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
        {asking && (
          <LeaveRadioSheet
            pos={rs.pos}
            dur={rs.dur || ep.durationSec}
            onSave={() => {
              radioPause()
              void savePos(ep.id, rs.pos, rs.dur || ep.durationSec, true).then(tellWidget)
              leavePlayer()
            }}
            onRestart={() => {
              radioStop()
              void resetPos(ep.id).then(tellWidget)
              leavePlayer()
            }}
            onStay={() => setAsking(false)}
          />
        )}
      </>
    )

  return (
    <ListView
      c={c}
      pos={pos}
      prefs={prefs}
      files={files}
      rs={rs}
      onExit={onExit}
      onPrefs={(p) => void changePrefs(p)}
      onOpen={(e) => {
        setPlayerId(e.id)
        void openEpisode(e, { autoplay: true })
      }}
    />
  )
}

/* ---------------- 목록 ---------------- */

function ListView({
  c,
  pos,
  prefs,
  files,
  rs,
  onExit,
  onPrefs,
  onOpen,
}: {
  c: RadioCatalog
  pos: RadioPosMap
  prefs: RadioPrefs
  files: Record<string, RadioFile>
  rs: RadioState
  onExit: () => void
  onPrefs: (p: Partial<RadioPrefs>) => void
  onOpen: (e: Episode) => void
}) {
  const resume = resumeOf(pos, c.episodes)
  const used = new Set(c.episodes.map((e) => e.category))
  const cats = c.categories.filter((x) => used.has(x.key))
  const list = useMemo(
    () => sortEpisodes(c.episodes.filter((e) => (prefs.cat === 'all' || e.category === prefs.cat) && (prefs.lang === 'all' || e.lang === prefs.lang))),
    [c, prefs.cat, prefs.lang],
  )
  // 아래 큰 단추: 이어 듣기, 없으면 이 목록에서 아직 다 안 들은 첫 회차
  const next = resume?.ep ?? list.find((e) => heardRatio(pos[e.id], e.durationSec) < 1) ?? null

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title="라디오" onBack={onExit} />
      <div className="flex flex-1 flex-col gap-4 px-4 pb-4">
        <p className="text-[13px] leading-5 text-muted-foreground">
          이동하면서 듣는 AI 팟캐스트 · {c.episodes.length}편
          <br />
          카드를 누르면 바로 틀어요.{nativeRadio() ? ' 화면을 꺼도 계속 들려요.' : ''}
        </p>
        {resume && <ResumeCard ep={resume.ep} cat={categoryOf(c, resume.ep.category)} p={resume.p} playing={rs.id === resume.ep.id && rs.playing} onPlay={() => onOpen(resume.ep)} />}

        {list.length === 0 ? (
          <p className="py-8 text-[15px] text-muted-foreground">{c.episodes.length ? '고른 조건에 맞는 회차가 아직 없어요.' : '아직 회차가 없어요. 다음 업데이트를 기다려 주세요.'}</p>
        ) : (
          <ul className="flex flex-col">
            {list.map((e) => {
              const cat = categoryOf(c, e.category)
              const r = heardRatio(pos[e.id], e.durationSec)
              const now = rs.id === e.id
              return (
                <li key={e.id}>
                  <button onClick={() => onOpen(e)} className="flex w-full gap-3 py-3 text-left active:opacity-70" aria-label={`${e.title} 듣기`}>
                    <span className="relative shrink-0">
                      <Thumb ep={e} cat={cat} className="size-[88px]" />
                      {files[e.id] && (
                        <span className="absolute right-1 bottom-1 grid size-6 place-items-center rounded-full bg-background/85 text-success" aria-label="받아 둠">
                          <Check className="size-4" />
                        </span>
                      )}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="text-[12px] leading-4 text-muted-foreground">
                        {now && rs.playing ? <b className="text-primary">▶ 지금 듣는 중 · </b> : null}
                        {cat.icon} {cat.label}
                      </span>
                      <span className="line-clamp-2 text-[16px] leading-6 font-semibold break-keep">{e.title}</span>
                      {e.summary && <span className="line-clamp-2 text-[13px] leading-5 text-muted-foreground break-keep">{e.summary}</span>}
                      <span className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
                        <span className="tabular-nums">{fmtMin(e.durationSec)}</span>
                        <LangTag lang={e.lang} />
                        <HeardTag r={r} />
                      </span>
                      {r > 0 && r < 1 && <ProgressLine value={r} className="mt-1" />}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="action-bar flex flex-col gap-3">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]" role="group" aria-label="카테고리">
          <Chip on={prefs.cat === 'all'} onClick={() => onPrefs({ cat: 'all' })}>
            전체
          </Chip>
          {cats.map((x) => (
            <Chip key={x.key} on={prefs.cat === x.key} onClick={() => onPrefs({ cat: x.key })}>
              {x.icon} {x.label}
            </Chip>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 gap-1" role="group" aria-label="진행 언어">
            <Chip small on={prefs.lang === 'all'} onClick={() => onPrefs({ lang: 'all' })}>
              모두
            </Chip>
            <Chip small on={prefs.lang === 'ko'} onClick={() => onPrefs({ lang: 'ko' })}>
              한국어 진행
            </Chip>
            <Chip small on={prefs.lang === 'en'} warn onClick={() => onPrefs({ lang: 'en' })}>
              영어 진행
            </Chip>
          </div>
          <div className="flex-1" />
          {next && (
            <Button className="shrink-0 px-4" onClick={() => onOpen(next)} aria-label={`${resume ? '이어 듣기' : '듣기'}: ${next.title}`}>
              <Play className="fill-current" /> {resume ? '이어 듣기' : '듣기'}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

function HeardTag({ r }: { r: number }) {
  if (r >= 1) return <span className="font-semibold text-success">✓ 다 들음</span>
  if (r <= 0) return <span className="font-semibold text-primary">새 회차</span>
  return <span className="tabular-nums">{Math.max(1, Math.round(r * 100))}% 들음</span>
}

function Chip({ on, onClick, children, small = false, warn = false }: { on: boolean; onClick: () => void; children: React.ReactNode; small?: boolean; warn?: boolean }) {
  return (
    <button
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border font-semibold whitespace-nowrap',
        small ? 'h-9 px-2.5 text-[13px]' : 'h-10 px-3.5 text-[14px]',
        on ? (warn ? 'border-warning/70 bg-warning/15 text-warning' : 'border-primary/60 bg-secondary text-secondary-foreground') : warn ? 'border-border bg-background/60 text-warning/80' : 'border-border bg-background/60 text-muted-foreground',
      )}
    >
      {children}
    </button>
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
  onBack,
  onView,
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
  dl?: number | 'err'
  onBack: () => void
  onView: (v: RadioPrefs['view']) => void
  onDownload: () => void
  onRemove: () => void
  onSoundTrain?: () => void
}) {
  const cat = categoryOf(c, ep.category)
  const here = rs.id === ep.id
  const dur = (here && rs.dur) || saved?.dur || ep.durationSec
  const at = here ? rs.pos : (saved?.pos ?? 0)
  const [segs, setSegs] = useState<Segment[] | null | undefined>(undefined)
  const [speedOpen, setSpeedOpen] = useState(false)
  const [drag, setDrag] = useState<number | null>(null)
  const [follow, setFollow] = useState(true)
  const view = prefs.view

  useEffect(() => {
    void loadScript(ep).then(setSegs)
  }, [ep])

  const shown = drag ?? at

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title={`${cat.icon} ${cat.label}`} onBack={onBack} />
      <div className="flex flex-1 flex-col gap-4 px-4 pb-4">
        {view === 'script' ? (
          <ScriptView ep={ep} cat={cat} segs={segs} t={at} follow={follow} onFollow={setFollow} />
        ) : (
          <Cover ep={ep} cat={cat} file={file} dl={dl} onDownload={onDownload} onRemove={onRemove} hasScript={!!segs} onScript={() => onView('script')} />
        )}
      </div>

      <div className="action-bar flex flex-col gap-3">
        {here && rs.error && <p className="text-[14px] leading-5 text-danger">{rs.error}</p>}
        {/* 발음 회차: 들은 소리를 귀 훈련으로 바로 연습 (오른쪽 엄지 자리) */}
        {ep.category === 'pron' && onSoundTrain && (
          <button onClick={onSoundTrain} className="flex items-center gap-1.5 self-end rounded-full bg-primary/10 py-2 pr-4 pl-3 text-[14px] font-semibold text-primary active:bg-primary/20">
            <Ear className="size-4" /> 이 소리 연습하기
          </button>
        )}
        {view === 'script' && !follow && segs && (
          <button className="self-start rounded-full border bg-background/80 px-3 py-1.5 text-[13px] font-semibold text-primary" onClick={() => setFollow(true)}>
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
                className={cn('h-10 min-w-0 flex-1 rounded-full border px-0 text-[13px] font-semibold whitespace-nowrap tabular-nums', rs.speed === s ? 'border-primary bg-secondary text-secondary-foreground' : 'bg-background text-muted-foreground')}
              >
                {speedText(s)}
              </button>
            ))}
          </div>
        )}
        {/* 시크바 */}
        <div className="flex flex-col gap-1">
          <input
            type="range"
            min={0}
            max={Math.max(1, Math.round(dur))}
            step={1}
            value={Math.round(shown)}
            onChange={(e) => setDrag(Number(e.target.value))}
            onPointerUp={() => {
              if (drag != null) radioSeek(drag)
              setDrag(null)
            }}
            onKeyUp={() => {
              if (drag != null) radioSeek(drag)
              setDrag(null)
            }}
            className="radio-seek w-full"
            style={{ '--p': `${dur ? (shown / dur) * 100 : 0}%` } as React.CSSProperties}
            aria-label="재생 위치"
            aria-valuetext={`${fmtClock(shown)} / ${fmtClock(dur)}`}
          />
          <div className="flex justify-between text-[12px] text-muted-foreground tabular-nums">
            <span>{fmtClock(shown)}</span>
            <span>-{fmtClock(Math.max(0, dur - shown))}</span>
          </div>
        </div>
        {/* 오른손: 큰 재생 단추가 오른쪽 끝 */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => onView(view === 'script' ? 'cover' : 'script')}
            className="flex h-12 shrink-0 flex-col items-center justify-center rounded-full px-2 text-[11px] leading-4 font-semibold text-muted-foreground active:bg-muted"
            aria-label={view === 'script' ? '표지 보기' : '스크립트 보기'}
          >
            {view === 'script' ? <ImageIcon className="size-5" /> : <ScrollText className="size-5" />}
            {view === 'script' ? '표지' : '스크립트'}
          </button>
          <button
            onClick={() => setSpeedOpen((v) => !v)}
            aria-expanded={speedOpen}
            className={cn('flex h-12 shrink-0 flex-col items-center justify-center rounded-full px-2 text-[11px] leading-4 font-semibold active:bg-muted', rs.speed !== 1 ? 'text-primary' : 'text-muted-foreground')}
            aria-label={`빠르기 ${speedText(rs.speed)}`}
          >
            <Gauge className="size-5" />
            <span className="tabular-nums">{speedText(rs.speed)}</span>
          </button>
          <div className="flex-1" />
          <button className="relative grid size-14 place-items-center rounded-full active:bg-muted" aria-label="15초 뒤로" onClick={() => radioSkip(-15)} disabled={!here}>
            <RotateCcw className="size-8" strokeWidth={1.6} />
            <span className="absolute text-[10px] font-bold tabular-nums">15</span>
          </button>
          <button className="relative grid size-14 place-items-center rounded-full active:bg-muted" aria-label="30초 앞으로" onClick={() => radioSkip(30)} disabled={!here}>
            <RotateCw className="size-8" strokeWidth={1.6} />
            <span className="absolute text-[10px] font-bold tabular-nums">30</span>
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
  hasScript,
  onDownload,
  onRemove,
  onScript,
}: {
  ep: Episode
  cat: { key: string; label: string; icon: string }
  file?: RadioFile
  dl?: number | 'err'
  hasScript: boolean
  onDownload: () => void
  onRemove: () => void
  onScript: () => void
}) {
  const [meanings, setMeanings] = useState<Record<string, string>>({})
  const words = shownWords(ep)
  useEffect(() => {
    const lemmas = shownWords(ep).map((w) => w.toLowerCase())
    if (!lemmas.length) return
    void db.words
      .where('lemma')
      .anyOf(lemmas)
      .toArray()
      .then((ws) => {
        const m: Record<string, string> = {}
        for (const w of ws) if (w.ko && !m[w.lemma]) m[w.lemma] = w.ko
        setMeanings(m)
      })
  }, [ep])

  return (
    <>
      <Thumb ep={ep} cat={cat} className="size-[min(72vw,280px)] rounded-[32px] text-7xl" />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
          <LangTag lang={ep.lang} />
          <span className="tabular-nums">{fmtMin(ep.durationSec)}</span>
        </div>
        <h2 className="text-[22px] leading-8 font-bold break-keep">{ep.title}</h2>
        {ep.summary && <p className="text-[15px] leading-6 text-foreground/80 break-keep">{ep.summary}</p>}
      </div>

      {/* 받아 두기 (안드로이드 앱) */}
      {canDownload() ? (
        <div className="flex items-center gap-3 text-[14px]">
          {file ? (
            <>
              <span className="flex flex-1 items-center gap-1.5 text-success">
                <Check className="size-4" /> 받아 뒀어요 · 인터넷 없이 들어요 ({fmtMB(file.bytes)})
              </span>
              <button className="h-9 rounded-full px-3 text-[13px] font-semibold text-muted-foreground active:bg-muted" onClick={onRemove}>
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
              <span className="flex-1 text-[13px] leading-5 text-muted-foreground">{dl === 'err' ? '받지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.' : '지금은 인터넷으로 들어요. 받아 두면 지하철에서도 끊기지 않아요.'}</span>
              <button className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold active:bg-muted" onClick={onDownload}>
                <Download className="size-4" /> 받기{ep.bytes ? ` ${fmtMB(ep.bytes)}` : ''}
              </button>
            </>
          )}
        </div>
      ) : null}

      {words.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-[13px] font-semibold text-muted-foreground">이번 회차 단어 {words.length}개</h3>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2">
            {words.map((w) => (
              <li key={w} className="flex min-w-0 flex-col">
                <span className="font-word truncate text-[16px] font-semibold">{w}</span>
                <span className="truncate text-[12px] leading-4 text-muted-foreground">{meanings[w.toLowerCase()] ?? ''}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {hasScript ? (
        <button className="self-start text-[14px] font-semibold text-primary" onClick={onScript}>
          스크립트로 따라 읽기 ›
        </button>
      ) : (
        <p className="text-[13px] text-muted-foreground">스크립트는 아직 준비 중이에요.</p>
      )}
    </>
  )
}

/* ---------------- 스크립트 ---------------- */

function ScriptView({
  ep,
  cat,
  segs,
  t,
  follow,
  onFollow,
}: {
  ep: Episode
  cat: { key: string; label: string; icon: string }
  segs: Segment[] | null | undefined
  t: number
  follow: boolean
  onFollow: (on: boolean) => void
}) {
  const idx = segs ? segmentAt(segs, t) : -1
  const refs = useRef<(HTMLLIElement | null)[]>([])
  const pat = useMemo(() => wordPattern([...new Set([...ep.words, ...(ep.plannedWords ?? [])])]), [ep])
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
      <div className="flex items-center gap-3">
        <Thumb ep={ep} cat={cat} className="size-12 rounded-[14px] text-xl" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="truncate text-[15px] leading-6 font-semibold">{ep.title}</p>
          <p className="text-[12px] leading-4 text-muted-foreground">줄을 누르면 그 시각부터 들어요 · 단어는 색으로</p>
        </div>
      </div>
      {/* 이 회차 단어: 발음 회차는 스크립트에 짝 단어가 한글 표기(라이트·로드)로 남기도 해서 따로 보여 준다 */}
      {words.length > 0 && (
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]" role="list" aria-label="이 회차 단어">
          <span className="shrink-0 self-center pr-1 text-[12px] font-semibold text-muted-foreground">이 회차 단어</span>
          {words.map((w) => (
            <span key={w} role="listitem" className="font-word inline-flex h-7 shrink-0 items-center rounded-full bg-primary/10 px-2.5 text-[13px] font-semibold text-primary">
              {w}
            </span>
          ))}
        </div>
      )}
      {segs === undefined ? (
        <p className="text-muted-foreground">불러오는 중…</p>
      ) : segs === null ? (
        <p className="text-[15px] text-muted-foreground">이 회차는 스크립트가 아직 없어요.</p>
      ) : (
        <ol className="flex flex-col gap-1 pb-8">
          {segs.map((s, i) => (
            <li key={i} ref={(el) => void (refs.current[i] = el)}>
              {/* 누를 수 있다는 표시 (12/13 사용자): 줄마다 왼쪽에 시작 시각, 누르는 동안 주색 바탕 */}
              <button
                onClick={() => {
                  radioSeek(s.start)
                  radioPlay()
                  onFollow(true)
                }}
                aria-label={`${fmtClock(s.start)}부터 듣기: ${s.text}`}
                className={cn(
                  'flex w-full gap-2 rounded-[16px] py-2 pr-3 pl-2 text-left break-keep transition-colors duration-300 active:bg-primary/20',
                  i === idx ? 'bg-primary/10 text-[17px] leading-7 font-semibold text-foreground' : 'text-[15px] leading-6 text-muted-foreground',
                )}
              >
                <span aria-hidden className={cn('w-9 shrink-0 pt-px text-right font-sans text-[11px] font-semibold tabular-nums', i === idx ? 'leading-7 text-primary' : 'leading-6 text-muted-foreground/60')}>
                  {fmtClock(s.start)}
                </span>
                <span className={cn('min-w-0 flex-1', s.lang === 'en' && 'font-word')}>
                  <Highlight text={s.text} pat={pat} />
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

function Highlight({ text, pat }: { text: string; pat: RegExp | null }) {
  if (!pat) return <>{text}</>
  const parts: React.ReactNode[] = []
  let last = 0
  pat.lastIndex = 0
  for (let m = pat.exec(text); m; m = pat.exec(text)) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    parts.push(
      <span key={m.index} className="font-word font-semibold text-primary">
        {m[0]}
      </span>,
    )
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <>{parts}</>
}

/* ---------------- 나갈 때 묻기 ---------------- */

function LeaveRadioSheet({ pos, dur, onSave, onRestart, onStay }: { pos: number; dur: number; onSave: () => void; onRestart: () => void; onStay: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px]" onClick={onStay}>
      <div role="dialog" aria-label="나중에 이어 들을까요?" className="sheet-in flex w-full max-w-[440px] flex-col gap-2 rounded-t-[38px] border-t bg-card px-4 pt-5 pb-sheet" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold">여기까지 듣고 나중에 이어 들을까요?</h2>
        <p className="mb-2 text-sm leading-5 text-muted-foreground">
          {fmtClock(pos)}까지 들었어요 · {Math.max(1, Math.round((dur - pos) / 60))}분 남았어요.
          <br />
          「처음부터 다시」는 들은 자리를 지우고 다음에 처음부터 틀어요.
        </p>
        <Button size="lg" onClick={onSave}>
          이어 듣기로 저장
        </Button>
        <Button size="lg" variant="outline" onClick={onRestart}>
          처음부터 다시
        </Button>
        <Button size="lg" variant="ghost" onClick={onStay}>
          계속 듣기
        </Button>
      </div>
    </div>
  )
}
