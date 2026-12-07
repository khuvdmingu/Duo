import { useEffect, useRef, useState } from 'react'
import { Lightbulb, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { TopBar } from '@/components/TopBar'
import { Emoji } from '@/components/Emoji'
import { lines } from '@/components/Lines'
import { KiwiStage } from '@/components/KiwiStage'
import { db } from '@/db/db'
import type { Word } from '@/data/types'
import { cn } from '@/lib/utils'
import { speaker } from '@/speech/tts'
import { PosTag, exampleAt } from '@/features/study/WordDetail'
import { targetOf } from '@/data/load'
import { fitWord } from '@/lib/fitWord'

/*
 * 듣기 모드 (손 안 쓰는 출퇴근길용): 단어 → 한국어 뜻 → 예문을 차례로 읽어 준다.
 * 채점은 하지 않는다 (복습 주기를 건드리지 않음). 귀로 한 번 더 보는 용도.
 * 화면이 꺼지면 앱이 멈출 수 있어 재생 중엔 화면 켜짐을 요청한다 (Wake Lock, 지원하는 곳만).
 * 「빈칸 퀴즈」: 예문을 읽되 단어 자리는 조용히 비우고, 3초 동안 속으로 답한 뒤 정답 → 뜻 (말해보카 핸즈프리)
 */
type Source = 'recent' | 'due' | 'hard'

const SOURCES: { key: Source; label: string; empty: string }[] = [
  { key: 'recent', label: '최근 배운 단어', empty: '아직 배운 단어가 없어요. 오늘 학습을 먼저 한 판 해 볼까요?' },
  { key: 'due', label: '오늘 복습', empty: '오늘 복습할 단어가 없어요. 깔끔해요!' },
  { key: 'hard', label: '자꾸 잊는 단어', empty: '한 번이라도 잊은 단어가 아직 없어요.' },
]

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const plain = (s: string) => s.replace(/[[\]]/g, '')

async function loadWords(src: Source): Promise<Word[]> {
  if (src === 'recent') {
    const ws = await db.words.where('status').equals('learning').toArray()
    return ws.filter((w) => w.introducedAt).sort((a, b) => (b.introducedAt ?? 0) - (a.introducedAt ?? 0)).slice(0, 40)
  }
  const cards = await db.cards.where('skill').equals('meaning').toArray()
  const pick =
    src === 'due'
      ? cards.filter((c) => c.unlocked === 1 && c.due <= Date.now()).sort((a, b) => a.due - b.due)
      : cards.filter((c) => c.fsrs.lapses >= 1).sort((a, b) => b.fsrs.lapses - a.fsrs.lapses)
  const ids = pick.slice(0, 40).map((c) => c.wordId)
  const ws = await db.words.bulkGet(ids)
  return ws.filter((w): w is Word => !!w)
}

export function ListenScreen({ onExit, autoStart = false }: { onExit: () => void; autoStart?: boolean }) {
  const [src, setSrc] = useState<Source>('recent')
  const [words, setWords] = useState<Word[] | null>(null)
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [step, setStep] = useState<'word' | 'ko' | 'ex' | null>(null)
  const [readKo, setReadKo] = useState(true)
  const [readEx, setReadEx] = useState(true)
  const [slow, setSlow] = useState(false)
  const [quiz, setQuiz] = useState(false)
  const [revealed, setRevealed] = useState(true)
  const [hintOn, setHintOn] = useState(false)
  const [ended, setEnded] = useState(false)
  // 재생을 멈추거나 넘길 때마다 올려서, 진행 중인 읽기 고리를 끊는다
  const run = useRef(0)
  const lock = useRef<{ release: () => Promise<void> } | null>(null)

  useEffect(() => {
    stop()
    setWords(null)
    setI(0)
    setEnded(false)
    void loadWords(src).then(setWords)
  }, [src]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => stop(), []) // eslint-disable-line react-hooks/exhaustive-deps

  // 듣기 위젯으로 열었으면 단어를 불러오자마자 바로 읽기 시작 (한 번만)
  const autoDone = useRef(false)
  useEffect(() => {
    if (autoStart && !autoDone.current && words?.length) {
      autoDone.current = true
      void play(0)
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

  function stop() {
    run.current++
    speaker.stop()
    setPlaying(false)
    setStep(null)
    void keepAwake(false)
  }

  async function play(from: number) {
    if (!words?.length) return
    const me = ++run.current
    setPlaying(true)
    setEnded(false)
    void keepAwake(true)
    const rate = slow ? 0.7 : 0.9
    for (let k = from; k < words.length; k++) {
      if (run.current !== me) return
      const w = words[k]
      setI(k)
      const qex = exampleAt(w, 0)
      const t = qex ? targetOf(qex.en, w.lemma) : null
      if (quiz && t && (t.before || t.after)) {
        // 빈칸 퀴즈: 앞부분 → (빈칸, 조용히) → 뒷부분 → 3초 생각 → 정답 → 뜻
        setRevealed(false)
        setHintOn(false)
        setStep('ex')
        if (t.before.trim()) await speaker.speak(t.before, rate)
        await wait(900)
        if (run.current !== me) return
        if (t.after.trim()) await speaker.speak(t.after, rate)
        await wait(3000)
        if (run.current !== me) return
        setRevealed(true)
        setStep('word')
        await speaker.speak(w.lemma, rate)
        await wait(400)
        if (run.current !== me) return
        if (readKo && w.ko) {
          setStep('ko')
          await speaker.speakKo(w.ko.split(/[;,]/)[0], 1)
        }
        await wait(900)
        continue
      }
      setRevealed(true)
      setStep('word')
      await speaker.speak(w.lemma, rate)
      await wait(500)
      if (run.current !== me) return
      await speaker.speak(w.lemma, rate * 0.85)
      await wait(400)
      if (run.current !== me) return
      if (readKo && w.ko) {
        setStep('ko')
        await speaker.speakKo(w.ko.split(/[;,]/)[0], 1)
        await wait(500)
      }
      if (run.current !== me) return
      const ex = exampleAt(w, 0)
      if (readEx && ex) {
        setStep('ex')
        await speaker.speak(plain(ex.en), rate)
        await wait(900)
      }
    }
    if (run.current !== me) return
    setPlaying(false)
    setStep(null)
    setEnded(true)
    void keepAwake(false)
  }

  function jump(to: number) {
    if (!words?.length) return
    const k = Math.max(0, Math.min(words.length - 1, to))
    const wasPlaying = playing
    stop()
    setI(k)
    if (wasPlaying) void play(k)
  }

  const w = words?.[i]
  const ex = w ? exampleAt(w, 0) : undefined
  const meta = SOURCES.find((s) => s.key === src)!

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="듣기 모드" onBack={onExit} right={words?.length ? <span className="pr-3 text-sm text-muted-foreground tabular-nums">{i + 1} / {words.length}</span> : null} />
      <div className="flex flex-col gap-3 px-4">
        <div className="flex gap-2 overflow-x-auto" role="tablist" aria-label="들을 단어">
          {SOURCES.map((s) => (
            <button
              key={s.key}
              role="tab"
              aria-selected={src === s.key}
              onClick={() => setSrc(s.key)}
              className={cn('shrink-0 rounded-full border px-4 py-2 text-[13px] font-semibold', src === s.key ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground')}
            >
              {s.label}
            </button>
          ))}
        </div>
        {words && words.length > 0 && <Progress value={(i + (ended ? 1 : 0)) / words.length} />}
        <KiwiStage count={1} mood={playing ? 'listen' : 'breath'} pool="listen" height={64} className="w-full" />
      </div>

      {/* 문장은 왼쪽 정렬 (가운데 정렬 쓰지 않음) */}
      <div className="flex flex-1 flex-col items-start justify-center gap-4 px-4 py-6 break-keep">
        {!words ? (
          <p className="text-muted-foreground">불러오는 중…</p>
        ) : !w ? (
          <>
            <Emoji name="headphone" className="size-20" />
            <p className="text-[15px] text-muted-foreground">{lines(meta.empty)}</p>
          </>
        ) : ended ? (
          <>
            <Emoji name="party-popper" className="size-20" />
            <p className="text-xl font-bold">{words.length}단어 다 들었어요</p>
            <p className="text-[15px] text-muted-foreground">귀로 한 번 더 들은 단어는 다음 복습 때 더 빨리 떠올라요.</p>
          </>
        ) : (
          <>
            {!revealed ? (
              <>
                <p className="font-word text-5xl font-bold text-muted-foreground">?</p>
                <p className="text-[13px] text-muted-foreground">빈칸에 들어갈 단어를 속으로 말해 보세요</p>
                {hintOn ? (
                  <p className="font-word text-2xl font-bold tracking-[0.2em]">
                    {targetOf(ex?.en, w.lemma).target[0]}
                    <span className="text-muted-foreground">{'_'.repeat(Math.max(0, targetOf(ex?.en, w.lemma).target.length - 1))}</span>
                    <span className="ml-2 text-sm font-normal tracking-normal text-warning">{targetOf(ex?.en, w.lemma).target.length}글자</span>
                  </p>
                ) : (
                  <button className="flex items-center gap-1 rounded-full border px-3 py-1.5 text-[13px] font-semibold text-muted-foreground active:bg-muted" onClick={() => setHintOn(true)}>
                    <Lightbulb className="size-4" /> 힌트
                  </button>
                )}
                {ex && (
                  <p className="font-word text-lg leading-7">
                    {targetOf(ex.en, w.lemma).before}
                    <span className="mx-1 inline-block w-20 border-b-2 border-primary align-baseline" />
                    {targetOf(ex.en, w.lemma).after}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className={cn('font-word text-5xl font-bold break-words transition-colors', step === 'word' && 'text-primary')} style={fitWord(w.lemma, 48, 96)}>{w.lemma}</p>
                <PosTag pos={w.pos} />
                <p className={cn('text-xl font-semibold transition-colors', step === 'ko' ? 'text-primary' : 'text-foreground/85')}>{w.ko}</p>
                {ex && <p className={cn('font-word text-[15px] leading-6 transition-colors', step === 'ex' ? 'text-foreground' : 'text-muted-foreground')}>{plain(ex.en)}</p>}
                {/* 예문 해석 */}
                {ex?.ko && <p className="text-[14px] leading-6 text-muted-foreground">{ex.ko}</p>}
              </>
            )}
          </>
        )}
      </div>

      <div className="action-bar flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Toggle on={quiz} onClick={() => setQuiz((v) => !v)}>
            빈칸 퀴즈
          </Toggle>
          <Toggle on={readKo} onClick={() => setReadKo((v) => !v)}>
            뜻 읽기
          </Toggle>
          <Toggle on={readEx && !quiz} onClick={() => setReadEx((v) => !v)}>
            예문 읽기
          </Toggle>
          <Toggle on={slow} onClick={() => setSlow((v) => !v)}>
            천천히
          </Toggle>
        </div>
        <div className="flex items-center gap-3">
          <Button size="lg" variant="outline" className="shrink-0 px-4" aria-label="이전 단어" disabled={!words?.length} onClick={() => jump(i - 1)}>
            <SkipBack />
          </Button>
          <Button size="lg" variant="outline" className="shrink-0 px-4" aria-label="다음 단어" disabled={!words?.length} onClick={() => jump(i + 1)}>
            <SkipForward />
          </Button>
          <Button size="lg" className="flex-1" disabled={!words?.length} onClick={() => (playing ? stop() : void play(ended ? 0 : i))}>
            {playing ? <Pause /> : <Play />} {playing ? '멈춤' : ended ? '처음부터 다시' : '듣기 시작'}
          </Button>
        </div>
        <p className="text-[12px] text-muted-foreground">채점 없이 듣기만 해요 · 화면을 켜 둔 채로 들어 주세요</p>
      </div>
    </div>
  )
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      aria-pressed={on}
      onClick={onClick}
      className={cn('rounded-full border px-3 py-1.5 text-[13px] font-semibold', on ? 'border-primary/60 bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
    >
      {on ? '✓ ' : ''}
      {children}
    </button>
  )
}
