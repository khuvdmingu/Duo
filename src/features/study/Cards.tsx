import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { spellLimit } from '@/srs/spellTime'
import { Eye, HelpCircle, Lightbulb, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TimerBar } from '@/components/TopBar'
import { SwipeCard, type InputStyle } from '@/components/SwipeCard'
import { targetOf } from '@/data/load'
import type { LogFormat, Word } from '@/data/types'
import { SLIDER_ZONES, acceptTyped, gradeSelf, gradeSlider, gradeTyped, normalize, sliderZone, type SelfAnswer } from '@/srs/grading'
import { Rating } from 'ts-fsrs'
import type { Grade } from '@/srs/scheduler'
import { speaker } from '@/speech/tts'
import { autoSpeakOn, buzz, isMuted } from '@/lib/sfx'
import { samePosGlosses } from './senseCue'
import { Meaning, PosTag, Sentence, SpeakButton, WordDetail, exampleAt, quizExampleAt } from './WordDetail'
import { MotionImage } from './MotionImage'
import { fitWord } from '@/lib/fitWord'
import { acceptAlts } from '@/lib/wordForms'
import { db } from '@/db/db'
import { shuffle, plainDots } from '@/lib/utils'
import { misspellings, pickMisspellings } from '@/srs/misspell'
import { cn } from '@/lib/utils'
import { hype } from '@/fun/hype'

export interface CardResult {
  grade: Grade
  correct: boolean
  ms: number
  answer?: string
  confidence?: number
  /** 힌트를 보고 답했나 */
  hinted?: boolean
  /** 내가 쓴 답 (입력형 카드, 틀린 철자 보기에 씀) */
  typed?: string
  /** 뜻 카드를 단어 채우기로 냈나 (결과 화면을 보여 준다) */
  asFill?: boolean
  /** 단어 채우기에서 틀렸을 때 고른 것: meaning = 뜻은 알았고 철자만 틀림, none = 뜻도 몰랐음 */
  split?: 'meaning' | 'none'
  /** 답 기록용 (12/9 D6): 낸 꼴 · 보여 준 예문 (Study 의 ReviewCard 가 채운다) */
  fmt?: LogFormat
  ex?: string
  /** 그림으로 묻기 (12/11): 1 = 그림만 보고 답 · 2 = 한글 뜻을 열어 보고 답 */
  pic?: 1 | 2
}

/* ---------- 새 단어 소개 ---------- */

export function IntroCard({
  word,
  rate,
  mode,
  onLearn,
  onKnown,
}: {
  word: Word
  rate: number
  mode: InputStyle
  onLearn: () => void
  onKnown: () => void
}) {
  // guess: 단어만 보고 아는지 짐작 → check: 뜻을 보고 맞았는지 확인 / study: 뜻을 보고 외울 준비
  const [step, setStep] = useState<'guess' | 'check' | 'study'>('guess')
  useEffect(() => {
    setStep('guess')
    if (autoSpeakOn()) void speaker.speak(word.lemma, rate)
  }, [word.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const tag = <span className="text-sm font-semibold text-primary">새 단어{word.level ? `, ${word.level}` : ''}</span>

  if (step === 'guess')
    return (
      <SwipeCard
        key="guess"
        mode={mode}
        labels={{ left: '모르겠어요', right: '알 것 같아요' }}
        tones={{ left: 'default', right: 'outline' }}
        icons={{ left: <HelpCircle />, right: <Lightbulb /> }}
        onSwipe={(dir) => setStep(dir === 'right' ? 'check' : 'study')}
      >
        <div className="flex flex-1 flex-col gap-5 p-5">
          {tag}
          <WordHead word={word} rate={rate} />
          <div className="flex flex-wrap gap-2">
            {(word.posList?.length ? word.posList : [word.pos]).map((p) => (
              <PosTag key={p} pos={p} />
            ))}
          </div>
          <p className="mt-auto pb-2 text-sm text-muted-foreground">뜻을 떠올려 보고 아는 단어인지 골라 주세요</p>
        </div>
      </SwipeCard>
    )

  if (step === 'check')
    return (
      <SwipeCard
        key="check"
        mode={mode}
        labels={{ left: '틀렸어요', right: '맞았어요' }}
        tones={{ left: 'default', right: 'outline' }}
        onSwipe={(dir) => (dir === 'right' ? onKnown() : onLearn())}
      >
        <div className="flex flex-col gap-5 p-5">
          <span className="text-sm font-semibold text-primary">떠올린 뜻이 맞았나요?</span>
          <WordHead word={word} rate={rate} />
          <WordDetail word={word} answerFirst />
        </div>
      </SwipeCard>
    )

  return (
    <SwipeCard key="study" mode={mode} enabled={false} pending={{ label: '외울게요, 다음', onClick: onLearn }} labels={{ left: '', right: '' }} onSwipe={() => {}}>
      <div className="flex flex-col gap-5 p-5">
        {tag}
        <WordHead word={word} rate={rate} />
        <WordDetail word={word} />
      </div>
    </SwipeCard>
  )
}

function WordHead({ word, rate }: { word: Word; rate: number }) {
  return (
    <div className="flex flex-wrap items-center gap-2" onPointerDown={(e) => e.stopPropagation()}>
      <h2 lang="en" className="font-word text-4xl font-bold" style={fitWord(word.lemma, 36, 88)}>{word.lemma}</h2>
      <SpeakButton text={word.lemma} rate={rate} />
    </div>
  )
}

/* ---------- 뜻 카드: 영어 → 뜻 떠올리기 (스스로 채점) ---------- */

/**
 * 뜻 카드 (sense 가 있으면 「다른 뜻」 카드: 대표 뜻이 아닌 그 뜻·품사만 묻는다)
 */
export function MeaningCard({ word, rate, mode, onDone, exampleIndex = 0, sense, strict }: { word: Word; rate: number; mode: InputStyle; onDone: (r: CardResult) => void; exampleIndex?: number; sense?: number; strict?: { reps: number } }) {
  const other = sense !== undefined ? word.moreSenses?.[sense] : undefined
  const senseEx = other && sense !== undefined ? exampleAt(word, exampleIndex, sense + 1) : undefined
  const notThese = other && sense !== undefined ? samePosGlosses(word, sense) : []
  const [revealedMs, setRevealedMs] = useState<number | null>(null)
  const start = useRef(performance.now())
  useEffect(() => {
    start.current = performance.now()
    setRevealedMs(null)
    // 카드 글자와 발음을 같이 (윗줄 「발음」, 12/11)
    if (autoSpeakOn()) void speaker.speak(word.lemma, rate)
  }, [word.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const reveal = () => {
    if (revealedMs !== null) return
    setRevealedMs(performance.now() - start.current)
    // 도파민 모드 「주접 채팅」: 뒤집을 때 가끔 「두근두근」 (꺼져 있으면 아무 일 없음)
    hype({ t: 'reveal', w: word.lemma })
  }
  const grade = (a: SelfAnswer) => {
    const ms = revealedMs ?? 0
    onDone({ grade: gradeSelf(a, ms, strict), correct: a !== 'again', ms })
  }

  const slider =
    mode === 'slider' && revealedMs !== null ? (
      <SliderGrade
        onSubmit={(v) => onDone({ grade: gradeSlider(v, revealedMs, strict), correct: sliderZone(v) > 0, ms: revealedMs, confidence: v })}
      />
    ) : undefined

  return (
    <SwipeCard
      mode={mode}
      enabled={revealedMs !== null}
      pending={{ label: <><Eye /> 뜻 보기</>, onClick: reveal }}
      onTap={reveal}
      footer={slider}
      labels={{ left: '몰랐음', up: '겨우 떠올림', right: '알았음' }}
      onSwipe={(dir) => grade(dir === 'left' ? 'again' : dir === 'up' ? 'hard' : 'good')}
    >
      <div className="flex flex-1 flex-col gap-5 p-5">
        <span className="text-sm text-muted-foreground">{!other ? '뜻을 떠올려 보세요' : notThese.length ? '다른 뜻을 떠올려 보세요' : '이 품사로 쓰일 때 뜻을 떠올려 보세요'}</span>
        <WordHead word={word} rate={rate} />
        {/* 뒤집으면 이 줄은 사라지고 답 줄에 품사가 나온다: 둘 다 두면 같은 표가 위아래로 두 번 보였다 (12/23) */}
        {other && revealedMs === null && (
          <p className="flex min-h-8 flex-wrap items-center gap-2 text-body text-foreground/90">
            <PosTag pos={other.pos ?? word.pos} />
            {notThese.length > 0 && <span className="break-keep">{notThese.map((g) => `「${g}」`).join(', ')} 말고 다른 뜻</span>}
          </p>
        )}
        {revealedMs !== null ? (
          other ? (
            <div className="flex flex-col gap-4">
              {/* 답이 먼저, 그림은 그 아래 (12/23): 그림이 위에 있으면 작은 화면이나 큰 글자에서 답이 아래 단추에 가렸다 */}
              <p className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
                <PosTag pos={other.pos ?? word.pos} />
                {plainDots(other.ko)}
              </p>
              {/* 그 뜻의 그림 (12/12 둘째 뜻 그림). 없으면 대표 뜻 그림은 헷갈리니 안 보여 준다 */}
              {sense !== undefined && word.senseImg?.[sense + 1] && <MotionImage key={`${word.id}-s${sense + 1}`} src={word.senseImg[sense + 1]} />}
              {/* 이 뜻으로 쓰인 예문 (12/9 D2: 예문마다 뜻 번호가 있다. moreSenses[i] = i+1 번째 뜻) */}
              {senseEx && <Sentence key={senseEx.en} example={senseEx} lemma={word.lemma} />}
              <div className="rounded-md border p-3">
                <span className="text-xs text-muted-foreground">전체 뜻</span>
                <Meaning word={word} className="text-lg" />
              </div>
            </div>
          ) : (
            <WordDetail word={word} exampleIndex={exampleIndex} answerFirst />
          )
        ) : (
          <p className="mt-auto pb-2 text-sm text-muted-foreground">카드를 누르면 뜻이 보여요</p>
        )}
      </div>
    </SwipeCard>
  )
}

/* ---------- 슬라이더 채점: 0~100, 네 구간 ---------- */

function SliderGrade({ onSubmit }: { onSubmit: (v: number) => void }) {
  const [v, setV] = useState(60)
  // 「뜻 보기」를 두 번 빠르게 누르면 둘째 누름이 같은 자리에 뜬 「확인」으로 들어갔다 (12/14 S1) → 뜬 직후 0.3초는 무시
  const shownAt = useRef(performance.now())
  const zone = SLIDER_ZONES[sliderZone(v)]
  const track = `linear-gradient(to right, ${SLIDER_ZONES.map((z, i) => {
    const end = SLIDER_ZONES[i + 1]?.min ?? 100
    return `color-mix(in oklab, ${z.tone} 55%, transparent) ${z.min}% ${end}%`
  }).join(', ')})`
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-muted-foreground">얼마나 잘 떠올렸나요?</span>
        <span className="text-lg font-bold" style={{ color: zone.tone }}>
          {zone.label} <span className="text-sm tabular-nums text-muted-foreground">{v}</span>
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={v}
        onChange={(e) => setV(Number(e.target.value))}
        aria-label="떠올린 정도"
        className="h-3 w-full cursor-pointer appearance-none rounded-full accent-[var(--foreground)]"
        style={{ background: track }}
      />
      <div className="relative h-4 text-cap text-muted-foreground">
        {SLIDER_ZONES.map((z, i) => {
          const end = SLIDER_ZONES[i + 1]?.min ?? 100
          return (
            <span key={z.label} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${(z.min + end) / 2}%` }}>
              {z.label}
            </span>
          )
        })}
      </div>
      <Button size="lg" className="w-full" onClick={() => performance.now() - shownAt.current >= 300 && onSubmit(v)}>
        확인
      </Button>
    </div>
  )
}

/* ---------- 입력형 공통: 정답 확인 + 피드백 ---------- */

/**
 * 카드 시계를 멈출 때 (12/10 Q1): 학습 화면이 「나갈까요?」·문제 모양 메뉴 같은 겹친 창을 띄우면 true 를 넘긴다.
 * 앱이 가려진 동안(document.hidden)도 멈춘다. 멈춘 시간은 응답 시간(ms)에서도 뺀다
 */
export const CardPause = createContext(false)

function useTyped(word: Word, answer: string, accept: (typed: string) => boolean, skill: 'spelling' | 'listening', limitMs?: number) {
  const [typed, setTyped] = useState('')
  const [left, setLeft] = useState(limitMs ?? 0)
  const start = useRef(performance.now())
  const done = useRef(false)
  // 멈춘 시간: 지금까지 멈춘 합 + 멈춘 시각(멈춰 있으면)
  const pausedMs = useRef(0)
  const pausedAt = useRef<number | null>(null)
  const overlay = useContext(CardPause)
  const [hidden, setHidden] = useState(typeof document !== 'undefined' && document.hidden)
  const paused = overlay || hidden
  const elapsed = () => performance.now() - start.current - pausedMs.current - (pausedAt.current !== null ? performance.now() - pausedAt.current : 0)

  useEffect(() => {
    start.current = performance.now()
    pausedMs.current = 0
    pausedAt.current = paused ? performance.now() : null
    done.current = false
    setTyped('')
  }, [word.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const on = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  useEffect(() => {
    if (paused && pausedAt.current === null) pausedAt.current = performance.now()
    if (!paused && pausedAt.current !== null) {
      pausedMs.current += performance.now() - pausedAt.current
      pausedAt.current = null
    }
  }, [paused])

  const submit = (onDone: (r: CardResult) => void, value = typed) => {
    if (done.current) return
    done.current = true
    const ms = elapsed()
    const ok = accept(value)
    onDone({ grade: gradeTyped(skill, ok, ms), correct: ok, ms, answer, typed: value.trim() })
  }

  useEffect(() => {
    if (!limitMs) return
    const t = setInterval(() => setLeft(limitMs - elapsed()), 100)
    return () => clearInterval(t)
  }, [word.id, limitMs]) // eslint-disable-line react-hooks/exhaustive-deps

  // 멈춘 동안엔 0 이 돼도 자동 제출하지 않는다 (부르는 쪽이 left <= 0 && !paused 로 본다)
  return { typed, setTyped, submit, left, paused }
}

/* ---------- 철자 카드: 문장 속 단어 뒷부분 채우기 (Fill in the Blanks 형식, 20초) ---------- */

// 시간은 설정 「빈칸 쓰기 시간」(srs/spellTime.ts, 기본 20초, 늘리거나 끌 수 있음)

/**
 * 빈칸 문장 카드 (말해보카의 빈칸 퀴즈 + DET 「Fill in the Blanks」)
 * - 복습할 때마다 다른 예문을 쓴다 (exampleIndex = 복습 횟수)
 * - 힌트: det = 앞 글자 절반을 보여 주고 나머지만 쓰기 · length = 글자 수만 · none = 길이도 숨김 (설정)
 * - 「힌트」 버튼: 누를 때마다 한 글자씩 더 보여 준다 (말해보카 문맥 힌트). 쓰면 맞혀도 「겨우」로 채점
 */
/*
 * 그림으로 묻기 (12/11, srs/picture.ts): 빈칸 문장 카드의 한글 뜻 자리에 그림을 먼저 보여 준다.
 * 「한글 뜻 보기」를 누르면 그림 아래에 뜻이 나온다 (그림이 모호할 때). 그림을 못 불러오면 바로 한글 뜻으로.
 * pic: 1 = 그림만 보고 답 · 2 = 뜻을 열어 봄 · 없음 = 그림 문제가 아님
 */
function usePictureCue(word: Word, picture: boolean) {
  const on = picture && !!word.image?.src
  const [peeked, setPeeked] = useState(false)
  const [broken, setBroken] = useState(false)
  useEffect(() => {
    setPeeked(false)
    setBroken(false)
  }, [word.id])
  const active = on && !broken
  return { active, peeked, peek: () => setPeeked(true), fail: () => setBroken(true), pic: active ? ((peeked ? 2 : 1) as 1 | 2) : undefined }
}

/** 자판이 올라와도 입력 칸이 아래 단추 줄(action-bar)에 가리지 않게: 자판이 다 올라온 뒤 칸을 단추 줄 위로 (scroll-mb-36, 12/11) */
function keepAboveBar(e: React.FocusEvent<HTMLInputElement>) {
  const el = e.currentTarget
  const go = () => el.scrollIntoView({ block: 'nearest' })
  setTimeout(go, 350)
  window.visualViewport?.addEventListener('resize', go, { once: true })
}

function PictureCue({ word, cue, children }: { word: Word; cue: ReturnType<typeof usePictureCue>; children: ReactNode }) {
  if (!cue.active) return <>{children}</>
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end gap-3">
        <img
          src={import.meta.env.BASE_URL + word.image!.src}
          alt=""
          onError={cue.fail}
          // 12/11 통합 확인: h-32 면 자판이 올라온 폰에서 입력 칸이 아래 단추 줄에 가려 h-24, 화면이 줄면 더 작게
          className="h-24 max-h-[16dvh] w-auto max-w-[62%] rounded-lg border object-cover"
          draggable={false}
        />
        {!cue.peeked && (
          <Button type="button" variant="outline" size="sm" onClick={cue.peek}>
            한글 뜻 보기
          </Button>
        )}
      </div>
      {cue.peeked && children}
    </div>
  )
}

export function SpellingCard({ word, onDone, exampleIndex = 0, hint = 'det', picture = false }: { word: Word; onDone: (r: CardResult) => void; exampleIndex?: number; hint?: 'det' | 'length' | 'none'; picture?: boolean }) {
  const cue = usePictureCue(word, picture)
  const t = targetOf(quizExampleAt(word, exampleIndex)?.en, word.lemma)
  const base = hint === 'det' ? Math.max(1, Math.min(t.target.length - 1, Math.floor(t.target.length / 2))) : 0
  const [extra, setExtra] = useState(0)
  useEffect(() => setExtra(0), [word.id])
  const shown = Math.min(t.target.length - 1, base + extra)
  const prefix = t.target.slice(0, shown)
  const rest = t.target.slice(shown)
  // 정답 판정은 grading.ts acceptTyped (12/10 Q3: 영·미 다른 철자·띄어쓰기·하이픈)
  // 받아 줄 다른 철자는 이 자리의 꼴만 (12/20 K2·K5: forms 를 통째로 넘겨 began 자리에 begun 을 받고, flavours 자리의 flavors 는 못 받았다)
  const accept = (v: string) => acceptTyped(v, t.target, acceptAlts(word, t.target), prefix)
  const [limit] = useState(spellLimit)
  const { typed, setTyped, submit, left, paused } = useTyped(word, t.target, accept, 'spelling', limit || undefined)
  // 힌트를 썼으면 맞혀도 「겨우」까지만
  const finish = (r: CardResult) => {
    const full = r.typed && !normalize(r.typed).startsWith(normalize(prefix)) ? prefix + r.typed : r.typed
    const withTyped = { ...r, typed: full, ...(cue.pic ? { pic: cue.pic } : {}) }
    onDone(extra ? { ...withTyped, hinted: true, grade: r.correct && r.grade > Rating.Hard ? Rating.Hard : r.grade } : withTyped)
  }
  const canHint = shown < t.target.length - 1

  useEffect(() => {
    if (limit && left <= 0 && !paused) submit(finish)
  }, [left, paused]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <form
      className="flex flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault()
        submit(finish)
      }}
    >
      <div className="flex flex-1 flex-col gap-5 px-4 pt-4">
        <span className="text-sm text-muted-foreground">
          {shown ? '빈칸의 나머지 글자를 채우세요' : '빈칸에 들어갈 단어를 쓰세요'}
          {extra > 0 && <b className="text-warning">, 힌트 {extra}글자</b>}
        </span>
        {limit > 0 && <TimerBar total={limit} left={left} />}
        <PictureCue word={word} cue={cue}>
          <Meaning word={word} className="text-lg" showMore={false} />
        </PictureCue>
        <p lang="en" className="font-word text-xl leading-loose">
          {t.before}
          <span className="font-bold">{prefix}</span>
          {hint === 'length' ? (
            // 글자 수만: 남은 칸을 밑줄로, 친 글자는 그 앞에
            <span className="inline-block font-bold tracking-[0.2em] text-primary">
              {typed}
              <span className="text-muted-foreground">{'_'.repeat(Math.max(0, rest.length - typed.length))}</span>
            </span>
          ) : (
            <span className="inline-block min-w-16 border-b-2 border-primary px-1 font-bold text-primary">{typed || ' '}</span>
          )}
          {t.after}
        </p>
        <Input lang="en"
          autoFocus
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onFocus={keepAboveBar}
          className="font-word scroll-mb-36 text-xl"
          placeholder={shown ? `${prefix}…` : '단어 전체'}
        />
      </div>
      <div className="action-bar flex gap-2">
        <Button
          size="lg"
          variant="outline"
          type="button"
          className="shrink-0"
          disabled={!canHint}
          onClick={() => {
            // 이미 친 글자가 새로 보일 글자로 시작하면 그 글자는 지운다
            const next = t.target[shown]
            setTyped((v) => (v[0]?.toLowerCase() === next?.toLowerCase() ? v.slice(1) : v))
            setExtra((x) => x + 1)
          }}
        >
          <Lightbulb /> 힌트
        </Button>
        <Button size="lg" className="flex-1" type="submit">
          확인
        </Button>
      </div>
    </form>
  )
}

/* ---------- 철자 고르기: 철자 카드 첫 단계 (12/7) ---------- */

/**
 * 뜻을 아는 것과 철자를 쓰는 것은 다르다. 철자 카드를 처음 볼 땐 바로 쓰게 하지 않고
 * 그럴듯한 틀린 철자 3개 사이에서 맞는 철자를 고르게 한다 (알아보기 → 쓰기 순서).
 * 맞혀도 「겨우」로 채점해 곧 쓰기 카드로 다시 나오게 한다. 틀린 보기가 모자라면 쓰기 카드로.
 */
export function SpellChoiceCard({ word, onDone, exampleIndex = 0, hint, picture = false }: { word: Word; onDone: (r: CardResult) => void; exampleIndex?: number; hint?: 'det' | 'length' | 'none'; picture?: boolean }) {
  const cue = usePictureCue(word, picture)
  const t = targetOf(quizExampleAt(word, exampleIndex)?.en, word.lemma)
  const [options, setOptions] = useState<string[] | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const start = useRef(performance.now())
  useEffect(() => {
    let stale = false
    setPicked(null)
    start.current = performance.now()
    // 틀린 보기가 진짜 단어면 안 된다 (adapt 의 adept 처럼): 단어장에 있는 말·이 단어의 변화형은 뺀다
    const cands = misspellings(t.target).flat()
    void db.words
      .where('lemma')
      .anyOf(cands)
      .toArray()
      .then((real) => {
        if (stale) return
        const no = new Set([...real.map((w) => w.lemma.toLowerCase()), ...(word.forms ?? []).map((f) => f.toLowerCase())])
        const wrong = pickMisspellings(t.target, 3, (x) => no.has(x))
        setOptions(shuffle([t.target, ...wrong]))
      })
    return () => {
      stale = true
    }
  }, [word.id, exampleIndex]) // eslint-disable-line react-hooks/exhaustive-deps

  if (options && options.length < 3) return <SpellingCard word={word} onDone={onDone} exampleIndex={exampleIndex} hint={hint} picture={picture} />

  const choose = (o: string) => {
    if (picked) return
    setPicked(o)
    const ok = o === t.target
    buzz(ok ? 12 : [20, 40, 20])
    const ms = performance.now() - start.current
    setTimeout(() => onDone({ grade: ok ? Rating.Hard : Rating.Again, correct: ok, ms, answer: t.target, typed: ok ? undefined : o, ...(cue.pic ? { pic: cue.pic } : {}) }), 350)
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-5 px-4 pt-4">
        <span className="text-sm text-muted-foreground">
          빈칸에 맞는 철자를 고르세요 <b className="text-primary">(철자 첫 연습)</b>
        </span>
        <PictureCue word={word} cue={cue}>
          <Meaning word={word} className="text-lg" showMore={false} senseEdit={false} />
        </PictureCue>
        <p lang="en" className="font-word text-xl leading-loose">
          {t.before}
          <span className={cn('inline-block min-w-16 border-b-2 border-primary px-1 font-bold', picked && (picked === t.target ? 'text-success' : 'text-danger'))}>{picked ?? '\u00a0'}</span>
          {t.after}
        </p>
      </div>
      {/* 오른손 엄지가 닿는 아래쪽에 보기 넷 */}
      <div className="action-bar flex flex-col gap-2">
        {(options ?? []).map((o) => (
          <Button lang="en"
            key={o}
            size="lg"
            variant="outline"
            className={cn(
              'h-12 justify-start font-word text-lg',
              picked && o === t.target && 'border-success bg-success-soft text-success',
              picked === o && o !== t.target && 'border-danger bg-danger-soft text-danger',
            )}
            onClick={() => choose(o)}
          >
            {o}
          </Button>
        ))}
      </div>
    </div>
  )
}

/* ---------- 듣기 카드: 듣고 철자 쓰기 (최대 3번 듣기, Listen and Type 규칙) ---------- */

export function ListeningCard({ word, rate, onDone }: { word: Word; rate: number; onDone: (r: CardResult) => void }) {
  const [plays, setPlays] = useState(0)
  // 들려주는 것은 표제어 소리 — 다른 꼴(begin 을 듣고 began)은 받지 않는다 (12/20 K2)
  const accept = (v: string) => acceptTyped(v, word.lemma, acceptAlts(word, word.lemma))
  const { typed, setTyped, submit } = useTyped(word, word.lemma, accept, 'listening')
  const [shown, setShown] = useState(0)
  useEffect(() => setShown(0), [word.id])
  const finish = (r: CardResult) => onDone(shown ? { ...r, hinted: true, grade: r.correct && r.grade > Rating.Hard ? Rating.Hard : r.grade } : r)
  const play = () => {
    if (plays >= 3) return
    setPlays((p) => p + 1)
    void speaker.speak(word.lemma, rate)
  }
  useEffect(() => {
    setPlays(0)
    if (isMuted()) return // 소리 끄기면 자동으로 틀지 않는다 (재생 단추는 된다)
    const id = setTimeout(play, 250)
    return () => clearTimeout(id)
  }, [word.id]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <form
      className="flex flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault()
        submit(finish)
      }}
    >
      {/* 퀴즈 글은 왼쪽 정렬 (가운데 정렬 쓰지 않음) */}
      <div className="flex flex-1 flex-col gap-5 px-4 pt-4">
        <span className="text-sm text-muted-foreground">들리는 단어를 쓰세요</span>
        <div className="flex items-center gap-4">
          <Button type="button" variant="secondary" aria-label="단어 듣기" className="size-20 rounded-full [&_svg]:size-9" onClick={play} disabled={plays >= 3}>
            <Volume2 />
          </Button>
          <span className="text-sm text-muted-foreground">{3 - plays}번 더 들을 수 있어요</span>
        </div>
        {shown > 0 && (
          <p lang="en" className="font-word text-2xl font-bold tracking-[0.2em]" aria-label={`힌트: 앞 글자 ${word.lemma.slice(0, shown)}, 모두 ${word.lemma.length}글자`}>
            {word.lemma.slice(0, shown)}
            <span className="text-muted-foreground">{'_'.repeat(word.lemma.length - shown)}</span>
            <span className="ml-2 text-sm font-normal tracking-normal text-warning">힌트, {word.lemma.length}글자</span>
          </p>
        )}
        <Input lang="en"
          autoFocus
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-label="들은 단어"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onFocus={keepAboveBar}
          className="font-word scroll-mb-36 text-xl"
        />
      </div>
      <div className="action-bar flex gap-2">
        <Button size="lg" variant="outline" type="button" className="shrink-0" disabled={shown >= word.lemma.length - 1} onPointerDown={(e) => e.preventDefault()} onClick={() => setShown((n) => n + 1)}>
          <Lightbulb /> 힌트
        </Button>
        <Button size="lg" className="flex-1" type="submit">
          확인
        </Button>
      </div>
    </form>
  )
}
