import { useEffect, useMemo, useRef, useState } from 'react'
import { Sheet, SheetClose } from '@/components/ui/sheet'
import { SCENE_DONE, SCENE_PERFECT, SCENE_TIDY, SceneArt } from '@/components/SceneArt'
import { Lightbulb, Music, Pause, Play, Settings2, SkipBack, SkipForward } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Slider } from '@/components/ui/slider'
import { TopBar } from '@/components/TopBar'
import { lines } from '@/components/Lines'
import { KiwiStage } from '@/components/KiwiStage'
import { db } from '@/db/db'
import type { Word } from '@/data/types'
import { cn, plainDots } from '@/lib/utils'
import { speaker } from '@/speech/tts'
import { voiceText } from '@/speech/voiceFix'
import { PosTag, exampleAt } from '@/features/study/WordDetail'
import { targetOf } from '@/data/load'
import { fitWord } from '@/lib/fitWord'
import { dayKey } from '@/srs/streak'
import { patchWidget } from '@/native/widget'
import { bgmConfigure } from '@/lib/bgm'
import { radioPause } from '@/features/radio/radioPlayer'
import { applyAudioSettings } from '@/lib/audioSettings'
import { getSettings } from '@/srs/session'
import { nativeListen, onPlayerState, playerPause, playerSeek, playerStart, playerState, playerStop, type PlayerState } from '@/native/listenPlayer'
import {
  GAP_X,
  MINUTES,
  SOURCE_LABEL,
  SPEEDS,
  bgmForPlayer,
  bgmIsOn,
  buildItems,
  buildPhase,
  getListenPrefs,
  listenBgmVolume,
  getPhase,
  markHeard,
  paceFactor,
  phaseLeft,
  plannedCount,
  rateOf,
  recordPace,
  savePhase,
  secPerWord,
  sessionOf,
  setBgmOn,
  setListenPrefs,
  setSpeed,
  speedLabel,
  syncFromPlayer,
  syncFromWidget,
  type Gap,
  type ListenPhase,
  type ListenPrefs,
  type ListenSource,
} from './listenPlan'

/*
 * 듣기 모드 (손 안 쓰는 출퇴근길용): 단어 → 한국어 뜻 → 예문을 차례로 읽어 준다.
 * 채점은 하지 않는다 (복습 주기를 건드리지 않음). 귀로 한 번 더 보는 용도.
 * 화면이 꺼지면 앱이 멈출 수 있어 재생 중엔 화면 켜짐을 요청한다 (Wake Lock, 지원하는 곳만).
 * 「빈칸 퀴즈」: 예문을 읽되 단어 자리는 조용히 비우고, 몇 초 동안 속으로 답한 뒤 정답 → 뜻 (말해보카 핸즈프리)
 * 12/7: 한 판은 시간으로 (10~30분, listenPlan.ts). 들은 자리를 저장해 이어 듣고, 위젯에 남은 단어를 보여 준다.
 *       빠르기·읽는 횟수·쉬는 틈·예문 해석·생각 시간·섞기·배경음악을 「세부 설정」에서. 빠르기·배경음악은 위젯에서도.
 * 안드로이드 앱은 재생 서비스(native/listenPlayer.ts)가 읽는다: 화면을 꺼도·앱을 나가도 계속, 잠금 화면·이어폰 단추로 멈춤·넘기기.
 *   이 화면은 서비스가 보내는 자리·멈춤·끝을 받아 보여 준다. 웹(PWA)은 예전처럼 화면 안에서 읽는다.
 */
const SOURCES: { key: ListenSource; empty: string }[] = [
  { key: 'recent', empty: '아직 배운 단어가 없어요. 오늘 학습을 먼저 한 판 해 볼까요?' },
  { key: 'due', empty: '오늘 복습할 단어가 없어요. 깔끔해요!' },
  { key: 'hard', empty: '한 번이라도 잊은 단어가 아직 없어요.' },
]

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const plain = (s: string) => s.replace(/[[\]]/g, '')

export function ListenScreen({ onExit, onStudy, autoStart = false }: { onExit: () => void; /** 배운 단어가 없을 때 학습 시작으로 */ onStudy: () => void; autoStart?: boolean }) {
  const [src, setSrc] = useState<ListenSource | null>(null)
  const [prefs, setPrefs] = useState<ListenPrefs | null>(null)
  const [words, setWords] = useState<Word[] | null>(null)
  const [phase, setPhase] = useState<ListenPhase | null>(null)
  const [pace, setPace] = useState(1)
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [step, setStep] = useState<'word' | 'ko' | 'ex' | null>(null)
  const [revealed, setRevealed] = useState(true)
  const [hintOn, setHintOn] = useState(false)
  const [ended, setEnded] = useState(false)
  const [bgm, setBgm] = useState(true)
  /** 설정의 배경음악 크기 (듣기 모드 크기를 따로 안 정했을 때 쓰는 값) */
  const [baseVol, setBaseVol] = useState(0.3)
  const [sheet, setSheet] = useState(false)
  // 재생을 멈추거나 넘길 때마다 올려서, 진행 중인 읽기 고리를 끊는다
  const run = useRef(0)
  const lock = useRef<{ release: () => Promise<void> } | null>(null)
  // 읽는 도중에 바뀐 설정(위젯 빠르기 포함)을 다음 단어부터 쓰도록
  const prefsRef = useRef<ListenPrefs | null>(null)
  const phaseRef = useRef<ListenPhase | null>(null)
  const native = nativeListen()
  const playingRef = useRef(false)
  const endedOnce = useRef('')
  useEffect(() => {
    playingRef.current = playing
  }, [playing])

  const applyPrefs = (p: ListenPrefs) => {
    prefsRef.current = p
    setPrefs(p)
  }

  // 처음 열 때: 오늘 듣던 판이 있으면 그 묶음으로 이어서
  useEffect(() => {
    void (async () => {
      // 읽는 중인 판이면 자정을 넘겼어도 그 묶음 그대로 (12/28: 듣다가 화면을 다시 열면 소리가 끊기고 새 판이 됐다)
      const st = native ? await syncFromPlayer() : null
      const ph = await getPhase()
      setSrc(ph && (ph.day === dayKey() || (st?.playing && st.session === sessionOf(ph))) && ph.idx < ph.ids.length ? ph.src : 'recent')
    })()
    // 안드로이드는 화면을 나가도 서비스가 계속 읽는다 (멈춤은 알림·잠금 화면에서)
    return () => {
      if (!native) return stop()
      run.current++
      if (!playingRef.current) void restoreBgm()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // 재생 서비스가 알려 주는 자리·멈춤·끝 (안드로이드)
  useEffect(() => {
    if (!native) return
    let h: { remove: () => Promise<void> } | null = null
    let gone = false
    void onPlayerState((st) => void applyPlayer(st)).then((x) => {
      if (gone) void x.remove()
      else h = x
    })
    return () => {
      gone = true
      void h?.remove()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function applyPlayer(st: PlayerState) {
    const ph = phaseRef.current
    if (!ph || st.session !== sessionOf(ph)) return
    setPlaying(st.playing)
    if (st.ended) {
      if (endedOnce.current === st.session) return
      endedOnce.current = st.session
      setStep(null)
      setEnded(true)
      await finishPhase()
      void restoreBgm()
      return
    }
    // 힌트는 그 단어에서만 (12/25: 한 번 누르면 뒤 단어까지 모두 보였다)
    if (st.index !== ph.idx || st.mark !== 'blank') setHintOn(false)
    setI(st.index)
    setRevealed(st.mark !== 'blank')
    setStep(st.mark === 'blank' ? 'ex' : st.mark === 'word' || st.mark === 'ko' || st.mark === 'ex' ? st.mark : null)
    if (st.index !== ph.idx) void saveAt(st.index)
  }

  /** 서비스가 읽는 동안 꺼 둔 앱 배경음악을 설정대로 되돌린다 */
  async function restoreBgm() {
    // 서비스가 아직 읽는 중이면 그대로 둔다 (12/28: 듣는 중에 이 화면을 열자마자 나가면 배경음악이 켜져 겹쳤다)
    if (native && (await playerState())?.playing) return
    applyAudioSettings(await getSettings())
  }

  useEffect(() => {
    if (src) void load(src, false)
  }, [src]) // eslint-disable-line react-hooks/exhaustive-deps

  async function load(s: ListenSource, fresh: boolean) {
    halt()
    setWords(null)
    setEnded(false)
    await syncFromWidget()
    // 화면을 끈 채 들은 자리를 먼저 반영 (안드로이드 서비스)
    const st = native ? await syncFromPlayer() : null
    const p = await getListenPrefs()
    applyPrefs(p)
    setBgm(await bgmIsOn())
    setBaseVol((await getSettings()).bgmVolume ?? 0.3)
    setPace(await paceFactor())
    const ph = await getPhase()
    if (!fresh && ph && (ph.day === dayKey() || (st?.playing && st.session === sessionOf(ph))) && ph.src === s && ph.idx < ph.ids.length) {
      const ws = (await db.words.bulkGet(ph.ids)).filter((w): w is Word => !!w)
      phaseRef.current = ph
      setPhase(ph)
      setWords(ws)
      setI(Math.min(ph.idx, Math.max(0, ws.length - 1)))
      // 서비스가 이 판을 읽는 중이면 화면도 재생 중으로
      if (st?.alive && st.session === sessionOf(ph)) {
        setPlaying(st.playing)
        setI(Math.min(st.index, Math.max(0, ws.length - 1)))
      }
    } else {
      // 다른 판을 읽던 서비스는 멈춘다
      if (native && st?.alive) void playerStop()
      const b = await buildPhase(s, p)
      phaseRef.current = b.phase
      setPhase(b.phase)
      setWords(b.words)
      setI(0)
      void tellWidget(b.phase, p)
    }
  }

  // 듣기 위젯으로 열었으면 단어를 불러오자마자 듣던 자리부터 바로 읽기 (한 번만)
  const autoDone = useRef(false)
  useEffect(() => {
    if (autoStart && !autoDone.current && words?.length) {
      autoDone.current = true
      void play(i)
    }
  }, [autoStart, words]) // eslint-disable-line react-hooks/exhaustive-deps

  async function keepAwake(on: boolean) {
    try {
      if (on && !lock.current && 'wakeLock' in navigator) lock.current = await (navigator as Navigator & { wakeLock: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock.request('screen')
      if (!on && lock.current) {
        await lock.current.release()
        lock.current = null
      }
    } catch {
      // 지원하지 않으면 그냥 둔다
    }
  }

  /** 화면 안 읽기(웹) 멈추기 */
  function halt() {
    run.current++
    speaker.stop()
    setPlaying(false)
    setStep(null)
    void keepAwake(false)
  }

  function stop() {
    if (native) {
      void playerPause()
      setPlaying(false)
      return
    }
    halt()
    void restoreBgm()
  }

  async function finishPhase() {
    const ph = phaseRef.current
    if (!ph) return
    const done = { ...ph, idx: ph.ids.length }
    phaseRef.current = done
    setPhase(done)
    await savePhase(done)
    await markHeard(ph.ids)
    if (prefsRef.current) void tellWidget(done, prefsRef.current)
  }

  async function tellWidget(ph: ListenPhase, p: ListenPrefs) {
    const left = await phaseLeft(ph, p)
    void patchWidget({
      listenLeft: left?.left ?? 0,
      listenMin: left?.min ?? 0,
      listenMinutes: p.minutes,
      listenSrc: SOURCE_LABEL[ph.src],
      ...(left ? {} : { listenPlanned: await plannedCount(ph.src, p) }),
    })
  }

  async function saveAt(k: number) {
    const ph = phaseRef.current
    if (!ph) return
    const next = { ...ph, idx: k }
    phaseRef.current = next
    setPhase(next)
    await savePhase(next)
    if (prefsRef.current) void tellWidget(next, prefsRef.current)
  }

  async function play(from: number) {
    // 라디오가 트는 중이면 멈춘다 (12/14 R4: 라디오는 듣기 모드를 멈추는데 반대쪽 약속이 없었다)
    // 안드로이드는 배경음악을 서비스가 트니 앱 배경음악은 되돌리지 않는다 (12/25: 되돌리는 쪽이 늦게 끝나 둘이 겹쳤다)
    // 읽을 판이 없어 바로 돌아갈 때는 예전처럼 되돌린다 (꺼진 채로 남지 않게)
    radioPause(native && !!words?.length && !!phaseRef.current)
    if (!words?.length) return
    if (native) {
      // 안드로이드: 한 판을 통째로 재생 서비스에 넘긴다 (화면을 꺼도 계속)
      const ph = phaseRef.current
      if (!ph) return
      const p = prefsRef.current ?? (await getListenPrefs())
      halt()
      endedOnce.current = ''
      setEnded(false)
      setPlaying(true)
      bgmConfigure({ muted: true }) // 배경음악은 서비스가 튼다 (겹치지 않게)
      try {
        await playerStart({ session: sessionOf(ph), items: await buildItems(words, p), index: from, bgm: await bgmForPlayer() })
        bgmConfigure({ muted: true }) // 라디오가 멈추며 뒤늦게 되돌렸을 수 있어 한 번 더
      } catch {
        setPlaying(false)
        void restoreBgm()
      }
      return
    }
    const me = ++run.current
    setPlaying(true)
    setEnded(false)
    void keepAwake(true)
    // 웹: 앱 배경음악을 듣기 모드 크기로 (멈추거나 나가면 설정대로 되돌림)
    bgmConfigure({ volume: await listenBgmVolume() })
    for (let k = from; k < words.length; k++) {
      if (run.current !== me) return
      // 위젯에서 바꾼 빠르기·배경음악은 단어마다 확인
      if (await syncFromWidget()) {
        applyPrefs(await getListenPrefs())
        setBgm(await bgmIsOn())
      }
      const p = prefsRef.current ?? (await getListenPrefs())
      // 기다리는 사이 다음이나 이전으로 넘겼으면 옛 차례는 그만 (12/28 Duet D32: 두 단어를 겹쳐 읽었다)
      if (run.current !== me) return
      const rate = rateOf(p.speed)
      const koRate = Math.max(0.6, Math.min(1.6, p.speed))
      const g = GAP_X[p.gap]
      const w = words[k]
      setI(k)
      void saveAt(k)
      const t0 = performance.now()
      const qex = exampleAt(w, 0)
      const t = qex ? targetOf(qex.en, w.lemma) : null
      if (p.quiz && t && (t.before || t.after)) {
        // 빈칸 퀴즈: 앞부분 → (빈칸, 조용히) → 뒷부분 → 생각 시간 → 정답 → 뜻
        setRevealed(false)
        setHintOn(false)
        setStep('ex')
        if (t.before.trim()) await speaker.speak(t.before, rate)
        await wait(900 * g)
        if (run.current !== me) return
        if (t.after.trim()) await speaker.speak(t.after, rate)
        await wait(p.think * 1000)
        if (run.current !== me) return
        setRevealed(true)
        setStep('word')
        await speaker.speak(voiceText(w), rate)
        await wait(400 * g)
        if (run.current !== me) return
        if (p.readKo && w.ko) {
          setStep('ko')
          await speaker.speakKo(w.ko.split(/[;,]/)[0], koRate)
        }
        await wait(900 * g)
      } else {
        setRevealed(true)
        setStep('word')
        for (let r = 0; r < p.repeat; r++) {
          // 두 번째부터는 조금 천천히
          await speaker.speak(voiceText(w), r === 0 ? rate : rate * 0.85)
          await wait((r < p.repeat - 1 ? 500 : 400) * g)
          if (run.current !== me) return
        }
        if (p.readKo && w.ko) {
          setStep('ko')
          await speaker.speakKo(w.ko.split(/[;,]/)[0], koRate)
          await wait(500 * g)
        }
        if (run.current !== me) return
        const ex = exampleAt(w, 0)
        if (p.readEx && ex) {
          setStep('ex')
          await speaker.speak(plain(ex.en), rate)
          await wait(900 * g)
          if (run.current !== me) return
          if (p.readExKo && ex.ko) {
            await speaker.speakKo(ex.ko, koRate)
            await wait(600 * g)
          }
        }
      }
      if (run.current !== me) return
      // 실제 걸린 시간으로 다음 판 길이 어림을 맞춘다
      void recordPace((performance.now() - t0) / 1000, secPerWord(w, p))
    }
    if (run.current !== me) return
    setPlaying(false)
    setStep(null)
    setEnded(true)
    void keepAwake(false)
    await finishPhase()
  }

  function jump(to: number) {
    if (!words?.length) return
    const k = Math.max(0, Math.min(words.length - 1, to))
    setHintOn(false)
    if (native) {
      setI(k)
      void saveAt(k)
      // 멈춰 있어도 서비스 자리를 같이 옮긴다 (12/25: 다시 열거나 잠금 화면 ▶ 를 누르면 넘기기 전 단어로 돌아갔다)
      if (phaseRef.current) void playerSeek(k, sessionOf(phaseRef.current))
      return
    }
    const wasPlaying = playing
    stop()
    setI(k)
    void saveAt(k)
    if (wasPlaying) void play(k)
  }

  async function change(patch: Partial<ListenPrefs>) {
    applyPrefs(await setListenPrefs(patch))
    if ('bgmVolume' in patch && !native && playingRef.current) bgmConfigure({ volume: patch.bgmVolume ?? baseVol })
    // 서비스가 읽는 중이면 지금 단어부터 새 설정으로 다시 (빠르기는 서비스가 단어마다 읽어서 그대로)
    if (native && playingRef.current) void play(i)
  }

  async function changeSpeed(dir: -1 | 1) {
    const cur = prefsRef.current?.speed ?? 1
    let idx = SPEEDS.findIndex((s) => Math.abs(s - cur) < 0.001)
    if (idx < 0) idx = SPEEDS.indexOf(1)
    const next = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, idx + dir))]
    applyPrefs(await setSpeed(next))
  }

  async function toggleBgm() {
    const on = !bgm
    setBgm(on)
    await setBgmOn(on)
  }

  const w = words?.[i]
  const ex = w ? exampleAt(w, 0) : undefined
  const meta = SOURCES.find((s) => s.key === src) ?? SOURCES[0]
  // 남은 시간 어림 (지금 단어부터)
  const leftMin = useMemo(() => {
    if (!words || !prefs) return 0
    const sec = words.slice(i).reduce((s, x) => s + secPerWord(x, prefs), 0) * pace
    return Math.max(1, Math.round(sec / 60))
  }, [words, prefs, i, pace])
  const filled = phase && words ? Math.max(0, words.length - phase.main) : 0

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="듣기 모드" onBack={onExit} right={words?.length ? <span className="pr-3 text-sm text-muted-foreground tabular-nums">{i + 1} / {words.length}</span> : null} />
      <div className="flex flex-col gap-3 px-4 pt-2">
        <div className="flex gap-2 overflow-x-auto" role="group" aria-label="들을 단어">
          {SOURCES.map((s) => (
            <button
              key={s.key}
              aria-pressed={src === s.key}
              onClick={() => setSrc(s.key)}
              className={cn('min-h-11 shrink-0 rounded-full border px-4 py-2 text-meta font-semibold', src === s.key ? 'border-primary bg-secondary text-secondary-foreground' : 'bg-card text-muted-foreground')}
            >
              {SOURCE_LABEL[s.key]}
            </button>
          ))}
        </div>
        {words && words.length > 0 && prefs && (
          <>
            <Progress label={null} value={(i + (ended ? 1 : 0)) / words.length} />
            <p className="text-meta text-muted-foreground">
              {prefs.minutes}분 한 판, {words.length}단어{!ended && <>, 남은 {words.length - i}단어, 약 {leftMin}분</>}
              {filled > 0 && <span className="block text-cap">고른 단어가 모자라 곧 복습할 단어 {filled}개를 더했어요</span>}
            </p>
          </>
        )}
        <KiwiStage count={1} mood={playing ? 'listen' : 'breath'} pool="listen" height={64} className="w-full" />
      </div>

      {/* 문장은 왼쪽 정렬 (가운데 정렬 쓰지 않음) */}
      <div className="flex flex-1 flex-col items-start justify-center gap-4 px-4 py-6 break-keep">
        {!words ? (
          <p className="text-muted-foreground">불러오는 중…</p>
        ) : !w ? (
          <>
            <SceneArt name={src === 'due' ? SCENE_TIDY : src === 'hard' ? SCENE_PERFECT : 'nolog'} className="self-center" />
            <p className="text-body text-muted-foreground">{lines(meta.empty)}</p>
            {src === 'recent' && (
              <Button className="self-center" onClick={onStudy}>
                새 단어 배우기
              </Button>
            )}
          </>
        ) : ended ? (
          <>
            <SceneArt name={SCENE_DONE} className="self-center" />
            <p className="text-xl font-bold">
              {prefs?.minutes}분 한 판 끝! {words.length}단어 들었어요
            </p>
            <p className="text-body text-muted-foreground">귀로 한 번 더 들은 단어는 다음 복습 때 더 빨리 떠올라요.</p>
            <div className="flex gap-2">
              <Button
                onClick={() =>
                  void (async () => {
                    if (src) await load(src, true)
                    autoDone.current = false
                  })()
                }
              >
                다음 판 만들기
              </Button>
              <Button variant="outline" onClick={() => void play(0)}>
                이 판 다시 듣기
              </Button>
            </div>
          </>
        ) : (
          <>
            {!revealed ? (
              <>
                <p lang="en" className="font-word text-5xl font-bold text-muted-foreground">?</p>
                <p className="text-meta text-muted-foreground">빈칸에 들어갈 단어를 속으로 말해 보세요</p>
                {hintOn ? (
                  <p lang="en" className="font-word text-2xl font-bold tracking-[0.2em]">
                    {targetOf(ex?.en, w.lemma).target[0]}
                    <span className="text-muted-foreground">{'_'.repeat(Math.max(0, targetOf(ex?.en, w.lemma).target.length - 1))}</span>
                    <span className="ml-2 text-sm font-normal tracking-normal text-warning">{targetOf(ex?.en, w.lemma).target.length}글자</span>
                  </p>
                ) : (
                  <button className="tap-44 flex items-center gap-1 rounded-full border px-3 py-1.5 text-meta font-semibold text-muted-foreground active:bg-muted" onClick={() => setHintOn(true)}>
                    <Lightbulb className="size-4" /> 힌트
                  </button>
                )}
                {ex && (
                  <p lang="en" className="font-word text-lg leading-7">
                    {targetOf(ex.en, w.lemma).before}
                    <span className="mx-1 inline-block w-20 border-b-2 border-primary align-baseline" />
                    {targetOf(ex.en, w.lemma).after}
                  </p>
                )}
              </>
            ) : (
              <>
                <p lang="en" className={cn('font-word text-5xl font-bold break-words transition-colors', step === 'word' && 'text-primary')} style={fitWord(w.lemma, 48, 96)}>{w.lemma}</p>
                <PosTag pos={w.pos} />
                <p className={cn('text-xl font-semibold transition-colors', step === 'ko' ? 'text-primary' : 'text-foreground/85')}>{plainDots(w.ko)}</p>
                {ex && <p lang="en" className={cn('font-word text-body leading-6 transition-colors', step === 'ex' ? 'text-foreground' : 'text-muted-foreground')}>{plain(ex.en)}</p>}
                {/* 예문 해석 */}
                {ex?.ko && <p className="text-note leading-6 text-muted-foreground">{ex.ko}</p>}
              </>
            )}
          </>
        )}
      </div>

      {/* 켜고 끄는 단추는 아래에 붙은 줄이 아니라 내용 끝에 둔다: 글자를 키우면 세 줄이 되어 화면의 70%를 덮고, 읽어 주는 단어가 그 뒤로 숨었다 (12/27) */}
      {prefs && (
        <div className="flex flex-wrap gap-2 px-4">
          <Toggle on={prefs.quiz} onClick={() => void change({ quiz: !prefs.quiz })}>
            빈칸 퀴즈
          </Toggle>
          <Toggle on={prefs.readKo} onClick={() => void change({ readKo: !prefs.readKo })}>
            뜻 읽기
          </Toggle>
          {/* 빈칸 퀴즈를 켜면 예문이 퀴즈에 들어가 이 단추는 눌러도 보이는 변화가 없었다 (Duet U5) → 그동안 잠금 */}
          <Toggle on={prefs.readEx && !prefs.quiz} disabled={prefs.quiz} onClick={() => void change({ readEx: !prefs.readEx })}>
            예문 읽기
          </Toggle>
          <button
            aria-pressed={bgm}
            aria-label="배경음악" // Duet U15: 이름이 상태로 바뀌고 aria-pressed 도 있어 두 번 읽혔다
            onClick={() => void toggleBgm()}
            className={cn('flex min-h-11 items-center gap-1 rounded-full border px-3 text-meta font-semibold', bgm ? 'border-primary/60 bg-secondary text-secondary-foreground' : 'text-muted-foreground line-through')}
          >
            <Music className="size-3.5" /> 배경음악
          </button>
          <button aria-label="듣기 세부 설정" onClick={() => setSheet(true)} className="flex min-h-11 items-center gap-1 rounded-full border px-3 text-meta font-semibold text-muted-foreground active:bg-muted">
            <Settings2 className="size-3.5" /> 세부 설정
          </button>
          {/* 잠긴 까닭 (12/28 Duet U5) */}
          {prefs.quiz && <p className="w-full text-cap text-muted-foreground">빈칸 퀴즈가 예문을 읽어 줘서 「예문 읽기」는 잠겨 있어요.</p>}
        </div>
      )}
      <div className="action-bar flex flex-col gap-3">
        {/* 단추 글은 두 글자로: 「듣기 시작」은 360 폭에서 두 줄로 갈라졌다 (12/27). 글자를 키우면 이 단추가 다음 줄로 내려간다 (360 폭 150% 에서 화면이 470 까지 넓어지던 것, 12/23) */}
        <div className="flex flex-wrap items-center gap-2">
          <Button size="lg" variant="outline" className="shrink-0 px-3" aria-label="이전 단어" disabled={!words?.length || ended} onClick={() => jump(i - 1)}>
            <SkipBack />
          </Button>
          <Button size="lg" variant="outline" className="shrink-0 px-3" aria-label="다음 단어" disabled={!words?.length || ended} onClick={() => jump(i + 1)}>
            <SkipForward />
          </Button>
          {/* 빠르기 − 1.0× + (위젯에서 바꿔도 여기 맞춰짐) */}
          <div className="flex h-12 shrink-0 items-center rounded-md border">
            <button className="tap-44 h-full px-2.5 text-lg font-bold active:bg-muted" aria-label="느리게" onClick={() => void changeSpeed(-1)}>
              −
            </button>
            <span className="min-w-10 text-center text-meta font-bold tabular-nums text-primary" aria-label="빠르기">
              {speedLabel(prefs?.speed ?? 1)}
            </span>
            <button className="tap-44 h-full px-2.5 text-lg font-bold active:bg-muted" aria-label="빠르게" onClick={() => void changeSpeed(1)}>
              +
            </button>
          </div>
          <Button size="lg" className="flex-1 px-3 whitespace-nowrap" aria-label={playing ? '멈춤' : ended ? '다시 듣기' : i > 0 ? '계속 듣기' : '듣기 시작'} disabled={!words?.length} onClick={() => (playing ? stop() : void play(ended ? 0 : i))}>
            {playing ? <Pause /> : <Play />} {playing ? '멈춤' : ended ? '다시' : i > 0 ? '계속' : '시작'}
          </Button>
        </div>
        <p className="text-cap text-muted-foreground">{native ? '채점 없이 듣기만 해요. 화면을 꺼도 계속 들려요.' : '채점 없이 듣기만 해요. 화면을 켜 둔 채로 들어 주세요.'}</p>
      </div>

      {sheet && prefs && (
        <SettingsSheet
          prefs={prefs}
          bgm={bgm}
          baseVol={baseVol}
          onChange={(p) => void change(p)}
          onSpeed={(s) => void setSpeed(s).then(applyPrefs)}
          onBgm={() => void toggleBgm()}
          onRebuild={() => {
            setSheet(false)
            if (src) void load(src, true)
          }}
          onClose={() => setSheet(false)}
        />
      )}
    </div>
  )
}

function SettingsSheet({
  prefs: p,
  bgm,
  baseVol,
  onChange,
  onSpeed,
  onBgm,
  onRebuild,
  onClose,
}: {
  prefs: ListenPrefs
  bgm: boolean
  baseVol: number
  onChange: (p: Partial<ListenPrefs>) => void
  onSpeed: (s: number) => void
  onBgm: () => void
  onRebuild: () => void
  onClose: () => void
}) {
  return (
<Sheet label="듣기 세부 설정" onClose={onClose} className="sheet-in flex max-h-[85dvh] w-full max-w-[440px] flex-col rounded-t-sheet border-t bg-background">
        <div className="flex items-center justify-between pt-4 pr-2 pb-1 pl-4">
          <p className="text-lg font-bold">듣기 세부 설정</p>
          <SheetClose onClose={onClose} />
        </div>
        <div className="flex flex-col gap-5 overflow-y-auto px-4 pb-4">
          <Row label="한 판 길이" help="정한 시간만큼 단어를 골라요. 다음 판부터 바뀌어요.">
            <Seg options={MINUTES.map((m) => ({ v: m, label: `${m}분` }))} value={p.minutes} onChange={(m) => onChange({ minutes: m })} />
          </Row>
          <Row label="빠르기" help="위젯의 − + 와 같은 값이에요.">
            <Seg options={SPEEDS.map((s) => ({ v: s, label: speedLabel(s) }))} value={p.speed} onChange={onSpeed} />
          </Row>
          <Row label="단어 읽는 횟수" help="두 번째부터는 조금 천천히 읽어요.">
            <Seg options={[1, 2, 3].map((n) => ({ v: n as 1 | 2 | 3, label: `${n}번` }))} value={p.repeat} onChange={(n) => onChange({ repeat: n })} />
          </Row>
          <Row label="읽기 사이 쉬는 틈">
            <Seg
              options={(['short', 'normal', 'long'] as Gap[]).map((g) => ({ v: g, label: g === 'short' ? '짧게' : g === 'normal' ? '보통' : '길게' }))}
              value={p.gap}
              onChange={(g) => onChange({ gap: g })}
            />
          </Row>
          <Row label="읽을 것">
            <div className="flex flex-wrap gap-2">
              <Toggle on={p.readKo} onClick={() => onChange({ readKo: !p.readKo })}>
                뜻
              </Toggle>
              <Toggle on={p.readEx} onClick={() => onChange({ readEx: !p.readEx })}>
                예문
              </Toggle>
              <Toggle on={p.readExKo && p.readEx} onClick={() => onChange({ readExKo: !p.readExKo, ...(p.readExKo ? {} : { readEx: true }) })}>
                예문 해석
              </Toggle>
            </div>
          </Row>
          <Row label="빈칸 퀴즈" help="예문에서 단어 자리를 비우고, 생각할 시간을 준 뒤 정답을 읽어요.">
            <div className="flex flex-wrap items-center gap-2">
              <Toggle on={p.quiz} onClick={() => onChange({ quiz: !p.quiz })}>
                켜기
              </Toggle>
              <span className="text-meta text-muted-foreground">생각 시간</span>
              <Seg options={[2, 3, 5].map((n) => ({ v: n, label: `${n}초` }))} value={p.think} onChange={(n) => onChange({ think: n })} />
            </div>
          </Row>
          <Row label="순서" help="다음 판부터 바뀌어요.">
            <Seg
              options={[
                { v: false, label: '차례대로' },
                { v: true, label: '섞기' },
              ]}
              value={p.shuffle}
              onChange={(v) => onChange({ shuffle: v })}
            />
          </Row>
          <Row label="배경음악" help="위젯의 음표 단추와 같아요.">
            <Seg
              options={[
                { v: true, label: '켜기' },
                { v: false, label: '끄기' },
              ]}
              value={bgm}
              onChange={(v) => v !== bgm && onBgm()}
            />
          </Row>
          {bgm && (
            <Row label="배경음악 크기" help="듣기 모드에서만 쓰는 크기예요. 단어를 읽는 동안엔 저절로 줄었다가 다시 커져요. 읽는 중에 바꾸면 지금 단어부터 다시 읽어요.">
              <BgmVolume value={p.bgmVolume} base={baseVol} onCommit={(v) => onChange({ bgmVolume: v })} />
            </Row>
          )}
        </div>
        {/* 아래 단추: 스크롤 밖에 고정, 다른 화면 아래 단추와 같은 높이(48), 제스처 막대만큼 아래 여백 (12/8) */}
        <div className="border-t px-4 pt-3 pb-[max(20px,calc(env(safe-area-inset-bottom)+12px))]">
          <Button size="lg" variant="outline" className="w-full" onClick={onRebuild}>
            이 설정으로 새 판 만들기
          </Button>
        </div>
    </Sheet>
  )
}

function Row({ label, help, children }: { label: string; help?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div>
        <p className="text-body font-semibold">{label}</p>
        {help && <p className="text-cap text-muted-foreground">{help}</p>}
      </div>
      {children}
    </div>
  )
}

function Seg<T extends string | number | boolean>({ options, value, onChange }: { options: { v: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={String(o.v)}
          aria-pressed={o.v === value}
          onClick={() => onChange(o.v)}
          className={cn('tap-44 h-9 min-w-12 rounded-md border px-2.5 text-meta font-semibold tabular-nums', o.v === value ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** 듣기 모드 배경음악 크기: 막대를 놓을 때 저장 (끄는 동안 서비스를 계속 다시 부르지 않게), 「설정과 같게」면 따로 안 정함 */
function BgmVolume({ value, base, onCommit }: { value?: number; base: number; onCommit: (v: number | undefined) => void }) {
  const [v, setV] = useState(value ?? base)
  const sent = useRef(value)
  useEffect(() => setV(value ?? base), [value, base])
  const commit = () => {
    if (sent.current === v) return
    sent.current = v
    onCommit(v)
  }
  const same = value === undefined
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <Slider
          min={5}
          max={80}
          step={5}
          value={Math.round(v * 100)}
          onChange={(e) => setV(Number(e.target.value) / 100)}
          onPointerUp={commit}
          onTouchEnd={commit}
          onKeyUp={commit}
          className="flex-1"
          aria-label="듣기 모드 배경음악 크기"
        />
        <span className="w-10 shrink-0 text-right text-meta font-semibold tabular-nums">{Math.round(v * 100)}%</span>
      </div>
      <div>
        <Toggle
          on={same}
          onClick={() => {
            if (same) return
            sent.current = undefined
            onCommit(undefined)
          }}
        >
          설정과 같게 ({Math.round(base * 100)}%)
        </Toggle>
      </div>
    </div>
  )
}

function Toggle({ on, onClick, children, disabled }: { on: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      aria-pressed={on}
      onClick={onClick}
      disabled={disabled}
      className={cn('inline-flex h-11 items-center rounded-full border px-3 text-meta font-semibold disabled:opacity-50', on ? 'border-primary/60 bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
    >
      {on ? '✓ ' : ''}
      {children}
    </button>
  )
}
