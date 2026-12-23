import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, ChevronRight, Languages, Mic, Snail, Square, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SwitchMark } from '@/components/ui/switch'
import { TopBar } from '@/components/TopBar'
import { announce } from '@/lib/announce'
import { applyAudioSettings } from '@/lib/audioSettings'
import { bgmConfigure } from '@/lib/bgm'
import { cn } from '@/lib/utils'
import { wordDiff, type WordDiff } from '@/lib/wordDiff'
import { playNatural, stopNatural } from '@/speech/natural'
import { speaker, speechVolume } from '@/speech/tts'
import { getSettings } from '@/srs/session'
import { FRAMES, ITEMS, VOICES, plain, speakUrl, split, type SpeakItem } from './data'
import { recognizeSupported, startRecording, type MicError, type Recording, type Take } from './recorder'
import { emptySpeak, loadSpeak, saveSpeak, type SpeakState } from './store'

/*
 * 사진 보고 말하기 (12/24, 실험): 답 틀 네 문장을 한 문장씩 보고, 듣고, 말한다. 마지막엔 틀만 보고 이어서 말한다.
 * 내 녹음과 원래 소리를 번갈아 듣고, 받아쓰기를 켰으면 빠뜨린 낱말을 색으로 짚는다. 설계: docs/handoff/speak-template.md
 */
const MIC_MSG: Record<MicError, string> = {
  denied: '마이크를 쓸 수 없어요. 폰 설정에서 이 앱의 마이크 권한을 켜 주세요.',
  none: '마이크를 찾지 못했어요.',
  unsupported: '여기서는 녹음할 수 없어요. 듣고 따라 말해 봐요.',
  busy: '다른 앱이 마이크를 쓰고 있는 것 같아요. 잠시 뒤 다시 눌러 주세요.',
}
/** 이어서 말하기는 DET 답 시간에 맞춰 90초까지 */
const MAX_SEC = { line: 20, all: 90 }

export function SpeakScreen({ onExit }: { onExit: () => void }) {
  const [s, setS] = useState<SpeakState>(emptySpeak)
  const [item, setItem] = useState<SpeakItem | null>(null)

  useEffect(() => {
    void loadSpeak().then(setS)
    // 배경음악이 녹음에 섞이지 않게 이 화면에서는 끈다
    bgmConfigure({ muted: true })
    return () => void getSettings().then(applyAudioSettings)
  }, [])
  const update = useCallback((f: (s: SpeakState) => SpeakState) => {
    setS((old) => {
      const n = f(old)
      void saveSpeak(n)
      return n
    })
  }, [])

  if (item)
    return (
      <Drill
        key={item.id}
        item={item}
        dictate={s.dictate && recognizeSupported()}
        onArticles={(a) => update((x) => ({ ...x, articles: { ok: x.articles.ok + a.ok, n: x.articles.n + a.n } }))}
        onExit={() => setItem(null)}
        onDone={() => {
          update((x) => ({ ...x, done: { ...x.done, [item.id]: { n: (x.done[item.id]?.n ?? 0) + 1, last: Date.now() } } }))
          setItem(null)
        }}
      />
    )

  const next = ITEMS.find((x) => !s.done[x.id]) ?? [...ITEMS].sort((a, b) => s.done[a.id].last - s.done[b.id].last)[0]
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="사진 보고 말하기" onBack={onExit} />
      <div className="flex flex-1 flex-col gap-6 px-4 pt-2 pb-4 break-keep">
        <p className="text-body leading-6 text-muted-foreground">답 틀 네 문장을 한 문장씩 듣고 따라 말해요. 마지막에는 틀만 보고 이어서 말해 봐요.</p>
        <ul className="flex flex-col gap-2">
          {ITEMS.map((x) => {
            const d = s.done[x.id]
            return (
              <li key={x.id}>
                <button onClick={() => setItem(x)} className="flex w-full items-center gap-3 rounded-lg border bg-card p-3 text-left active:scale-[0.99]">
                  <img src={import.meta.env.BASE_URL + x.img} alt="" className="h-[60px] w-[80px] shrink-0 rounded-md object-cover" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-body font-semibold">{x.title}</span>
                    <span className="text-meta text-muted-foreground">{d ? `${d.n}번 말했어요` : '아직 안 해 봤어요'}</span>
                  </span>
                  {d && <Check className="size-4 shrink-0 text-success" aria-hidden />}
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </li>
            )
          })}
        </ul>
        {recognizeSupported() ? (
          <button role="switch" aria-checked={s.dictate} onClick={() => update((x) => ({ ...x, dictate: !x.dictate }))} className="flex items-start justify-between gap-4 text-left">
            <span className="flex flex-col gap-1">
              <span className="text-body font-semibold">내 말 받아쓰기</span>
              <span className="text-meta leading-5 text-muted-foreground">말한 문장에서 빠뜨린 낱말을 색으로 보여 줘요. 켜면 목소리가 브라우저 회사(크롬은 구글) 서버로 가요.</span>
            </span>
            <SwitchMark on={s.dictate} />
          </button>
        ) : (
          <p className="text-meta leading-5 text-muted-foreground">이 기기에서는 받아쓰기가 안 돼요. 내 녹음과 원래 소리를 번갈아 듣고 견줘 봐요.</p>
        )}
        {s.articles.n > 0 && (
          <p className="text-meta leading-5 text-muted-foreground">
            지금까지 a, an, the {s.articles.n}개 중 {s.articles.ok}개를 말했어요. 받아쓰기가 알아서 고쳐 적기도 해서 어림한 수예요.
          </p>
        )}
        <p className="text-meta leading-5 text-muted-foreground">녹음은 저장하지 않아요. 다음 문장으로 넘어가면 지워져요.</p>
      </div>
      <div className="action-bar flex flex-col">
        <Button size="lg" onClick={() => setItem(next)}>
          {next.title} 시작
        </Button>
      </div>
    </div>
  )
}

function Sentence({ en, diff }: { en: string; diff: WordDiff | null }) {
  if (diff)
    return (
      <p lang="en" className="font-word text-title2 leading-relaxed">
        {diff.words.map((w, i) => (
          <span key={i}>
            <span className={cn(!w.ok && 'rounded-md bg-danger/15 px-1 font-semibold text-danger')}>{w.text}</span>{' '}
          </span>
        ))}
      </p>
    )
  const { frame, rest } = split(en)
  return (
    <p lang="en" className="font-word text-title2 leading-relaxed">
      <span className="font-semibold text-primary">{frame}</span> {rest}
    </p>
  )
}

function Drill({ item, dictate, onArticles, onExit, onDone }: { item: SpeakItem; dictate: boolean; onArticles: (a: { ok: number; n: number }) => void; onExit: () => void; onDone: () => void }) {
  const [i, setI] = useState(0)
  const [ko, setKo] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'starting' | 'rec' | 'wait'>('idle')
  const [sec, setSec] = useState(0)
  const [take, setTake] = useState<Take | null>(null)
  const [diff, setDiff] = useState<WordDiff | null>(null)
  const [err, setErr] = useState<MicError | null>(null)
  const rec = useRef<Recording | null>(null)
  const url = useRef<string | null>(null)
  // 이어 틀기와 마이크 켜기가 늦게 끝나도, 그사이 넘어갔으면 버린다
  const seq = useRef(0)
  const all = i >= item.lines.length
  const line = item.lines[i]
  const voice = VOICES[i % VOICES.length]
  const max = all ? MAX_SEC.all : MAX_SEC.line

  const quiet = () => {
    seq.current++
    stopNatural()
    speaker.stop()
  }
  const dropTake = () => {
    if (url.current) URL.revokeObjectURL(url.current)
    url.current = null
    setTake(null)
    setDiff(null)
  }
  const model = async (rate = 1) => {
    if (await playNatural(speakUrl(voice, line.en), 0.9 * rate, speechVolume())) return
    await speaker.speak(plain(line.en), 0.9 * rate)
  }

  // 새 문장이 나오면 한 번 들려준다
  useEffect(() => {
    if (all) return
    const t = setTimeout(() => void model(), 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])
  useEffect(
    () => () => {
      quiet()
      rec.current?.cancel()
      if (url.current) URL.revokeObjectURL(url.current)
    },
    [],
  )

  const start = async () => {
    if (phase !== 'idle') return
    quiet()
    dropTake()
    setErr(null)
    setPhase('starting')
    const my = seq.current
    try {
      const r = await startRecording({ recognize: dictate && !all })
      if (seq.current !== my) return r.cancel()
      rec.current = r
      setSec(0)
      setPhase('rec')
    } catch (e) {
      if (seq.current !== my) return
      setErr(typeof e === 'string' ? (e as MicError) : 'busy')
      setPhase('idle')
    }
  }
  const stop = async () => {
    const r = rec.current
    if (!r) return
    rec.current = null
    setPhase('wait')
    const my = seq.current
    const t = await r.stop()
    if (seq.current !== my) return URL.revokeObjectURL(t.url)
    url.current = t.url
    setTake(t)
    setPhase('idle')
    if (t.heard && !all) {
      const d = wordDiff(plain(line.en), t.heard)
      setDiff(d)
      onArticles(d.articles)
      const n = d.words.filter((w) => !w.ok).length
      announce(n ? `${n}개 낱말이 다르게 들렸어요` : '문장 그대로 들렸어요')
    }
    // 원래 소리 → 내 녹음 순서로 견주어 듣기
    if (!all) {
      await model()
      if (seq.current !== my) return
    }
    await playNatural(t.url, 0.9, 1)
  }

  const stopRef = useRef(stop)
  stopRef.current = stop
  useEffect(() => {
    if (phase !== 'rec') return
    const t0 = Date.now()
    const id = setInterval(() => {
      const n = Math.floor((Date.now() - t0) / 1000)
      setSec(n)
      if (n >= max) void stopRef.current()
    }, 250)
    return () => clearInterval(id)
  }, [phase, max])

  const go = () => {
    quiet()
    dropTake()
    setErr(null)
    setKo(false)
    if (all) onDone()
    else setI(i + 1)
  }
  const missed = diff?.words.filter((w) => !w.ok) ?? []
  const artMiss = diff ? diff.articles.n - diff.articles.ok : 0
  const listenBtn = 'flex min-h-11 items-center gap-1.5 rounded-full bg-muted/60 py-2 pr-4 pl-3 text-body font-semibold active:bg-muted disabled:opacity-40'
  const busy = phase !== 'idle'

  return (
    <div className="flex min-h-full flex-col">
      <TopBar
        title={item.title}
        onBack={onExit}
        right={
          <span className="pr-3 text-meta text-muted-foreground tabular-nums">
            {i + 1} / {item.lines.length + 1}
          </span>
        }
      />
      <div className="flex flex-1 flex-col gap-4 px-4 pt-2 pb-4 break-keep">
        <img src={import.meta.env.BASE_URL + item.img} alt={item.lines[0].ko} className={cn('mx-auto rounded-lg object-contain', take || all ? 'max-h-[20dvh]' : 'max-h-[32dvh]')} />
        {all ? (
          <>
            <div className="flex flex-col gap-1">
              <p className="text-lead font-semibold">이번에는 이어서 말해요</p>
              <p className="text-meta leading-5 text-muted-foreground">틀만 보고 네 문장을 이어 말해요. 똑같이 안 해도 되고, 90초까지 말할 수 있어요.</p>
            </div>
            <ol className="flex flex-col gap-2">
              {item.lines.map((l, k) => (
                <li key={l.en} className="flex flex-col">
                  <span className="text-cap text-muted-foreground">{FRAMES[k].label}</span>
                  <span lang="en" className="font-word text-lead font-semibold text-primary">
                    {split(l.en).frame} …
                  </span>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <p className="text-meta font-semibold text-muted-foreground">{FRAMES[i].label}</p>
              <p className="text-meta leading-5 text-muted-foreground">{FRAMES[i].tip}</p>
            </div>
            <Sentence en={line.en} diff={diff} />
            {ko && <p className="text-body leading-6 text-muted-foreground">{line.ko}</p>}
            <div className="flex flex-wrap gap-2">
              <button disabled={busy} onClick={() => (quiet(), void model())} className={listenBtn}>
                <Volume2 className="size-5 text-primary" aria-hidden /> 듣기
              </button>
              <button disabled={busy} onClick={() => (quiet(), void model(0.75))} className={listenBtn}>
                <Snail className="size-5 text-muted-foreground" aria-hidden /> 천천히
              </button>
              {!ko && (
                <button onClick={() => setKo(true)} className={listenBtn}>
                  <Languages className="size-5 text-muted-foreground" aria-hidden /> 뜻 보기
                </button>
              )}
            </div>
          </>
        )}
        {diff && (
          <div className="flex flex-col gap-1 text-body leading-6">
            <p className={missed.length ? '' : 'font-semibold text-success'}>{missed.length ? `색칠한 낱말 ${missed.length}개가 안 들렸거나 다르게 들렸어요.` : '문장 그대로 들렸어요!'}</p>
            {artMiss > 0 && <p>{artMiss === missed.length ? '모두' : `그중 ${artMiss}개는`} 관사(a, an, the)예요. 짧고 약하게라도 꼭 말해요.</p>}
            {missed.length > 0 && (
              <p className="text-meta text-muted-foreground">
                받아쓴 글: <span lang="en" className="font-word">{take?.heard}</span>
              </p>
            )}
          </div>
        )}
        {take && !take.heard && dictate && !all && <p className="text-meta text-muted-foreground">이번에는 받아쓰지 못했어요. 녹음을 듣고 견줘 봐요.</p>}
        {err && <p role="alert" className="text-body text-danger">{MIC_MSG[err]}</p>}
        {take && (
          <button onClick={() => (quiet(), void playNatural(take.url, 0.9, 1))} className={cn(listenBtn, 'self-start')}>
            <Mic className="size-5 text-warning" aria-hidden /> 내 녹음 듣기
          </button>
        )}
      </div>
      <div className="action-bar flex flex-col gap-2">
        {phase === 'rec' ? (
          <Button size="lg" onClick={() => void stop()}>
            <Square className="fill-current" /> 다 말했어요 <span className="tabular-nums">{sec}초</span>
          </Button>
        ) : (
          <div className={take ? 'flex gap-2' : 'flex flex-col gap-2'}>
            <Button size="lg" className={cn(take && 'min-w-0 flex-1 px-3')} variant={take ? 'outline' : 'default'} disabled={busy} onClick={() => void start()}>
              <Mic /> {phase === 'starting' ? '마이크 켜는 중' : phase === 'wait' ? '정리하는 중' : take ? '다시' : '말하기'}
            </Button>
            <Button size="lg" className={cn(take && 'min-w-0 flex-1 px-3')} variant={take ? 'default' : 'ghost'} disabled={busy} onClick={go}>
              {all ? '마치기' : take ? '다음' : '말하지 않고 넘어가기'}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
