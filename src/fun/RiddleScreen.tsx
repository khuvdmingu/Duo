import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Lightbulb } from 'lucide-react'
import './fun.css'
import { Picking } from '@/components/Picking'
import { TopBar } from '@/components/TopBar'
import { Confetti } from '@/components/Confetti'
import { SceneArt } from '@/components/SceneArt'
import { lines } from '@/components/Lines'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Word } from '@/data/types'
import { POS_KO, SpeakButton, WordDetail } from '@/features/study/WordDetail'
import { getKV } from '@/db/db'
import { scrollTop } from '@/lib/scrollMemory'
import { sfx } from '@/lib/sfx'
import { cn } from '@/lib/utils'
import { Coach, useCoach } from './Coach'
import { COACH } from './coachScripts'
import { NEXT_TOPICS } from './nextRound'
import { fineMotion } from './lab'
import { Fireworks } from './fine/Fireworks'
import { SlamText, useSlide } from './fine/parts'
import { BLANK, TRIES, cluesOf, cluesOpen, judge, knownLetters, loadRiddle, marks, saveRiddle, step, type Clue, type RiddlePast, type RiddleState } from './riddle'
import { voiceText } from '@/speech/voiceFix'

/* 「하루 한 단어」 화면 (12/24). 규칙은 riddle.ts. 맨 위에 글자 칸과 쓰는 칸을 두어 자판이 올라와도 새 단서가 보이게 */

/** 빈칸을 밑줄로. 화면 읽기에는 「빈칸」으로 */
function Blanks({ text }: { text: string }): ReactNode {
  return text.split(BLANK).map((t, i) => (
    <span key={i}>
      {i > 0 && <span role="img" aria-label="빈칸" className="mx-0.5 inline-block w-14 border-b-2 border-primary align-baseline" />}
      {t}
    </span>
  ))
}

function Letters({ known, fine }: { known: (string | null)[]; fine: boolean }) {
  const n = known.filter(Boolean).length
  // 이번에 새로 알아낸 칸만 뒤집는다 (여럿이면 차례로)
  const was = useRef(known)
  useLayoutEffect(() => {
    was.current = known
  }, [known.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  const [fresh, setFresh] = useState<readonly number[]>([])
  const key = known.map((c) => c ?? '_').join('')
  const [seen, setSeen] = useState(key)
  if (seen !== key) {
    setSeen(key)
    setFresh(known.flatMap((c, i) => (c && !was.current[i] ? [i] : [])))
  }
  return (
    <div role="img" aria-label={`${known.length}글자 단어${n ? `, 알아낸 글자 ${known.flatMap((c, i) => (c ? [`${i + 1}번째 ${c}`] : [])).join(', ')}` : ''}`} className="flex w-full justify-center gap-1">
      {known.map((c, i) =>
        fine && fresh.includes(i) ? (
          // 차례를 기다리는 동안에도 빈칸은 보이게, 그 위에서 뒤집힌다
          <span key={`${i}new`} className="relative h-11 max-w-9 min-w-0 flex-1 rounded-lg bg-muted">
            <span style={{ ['--k' as string]: fresh.indexOf(i) }} className="fx-box-found font-word absolute inset-0 flex items-center justify-center rounded-lg border-2 border-success bg-success-soft text-lead font-bold text-success">
              {c}
            </span>
          </span>
        ) : (
          <span key={i} style={fine ? { ['--i' as string]: i } : undefined} className={cn(fine && 'fx-box', 'font-word flex h-11 max-w-9 min-w-0 flex-1 items-center justify-center rounded-lg border-2 text-lead font-bold', c ? 'border-success bg-success-soft text-success' : 'border-border bg-muted')}>
            {c}
          </span>
        ),
      )}
    </div>
  )
}

const MARK = {
  hit: { cls: 'border-success bg-success-soft text-success', say: '자리까지 맞음' },
  near: { cls: 'border-dashed border-warning text-warning', say: '다른 자리에 있음' },
  none: { cls: 'border-transparent bg-muted text-muted-foreground', say: '없음' },
} as const

function GuessRow({ guess, answer, flip }: { guess: string; answer: string; /** 방금 쓴 말이면 한 글자씩 뒤집힌다 */ flip?: boolean }) {
  const ms = marks(guess, answer)
  return (
    <li data-k={guess} role="img" aria-label={`${guess}: ${[...guess].map((c, i) => `${c} ${MARK[ms[i]].say}`).join(', ')}`} className="flex gap-1">
      {[...guess].slice(0, 14).map((c, i) => (
        <span key={i} style={{ ['--i' as string]: i }} className={cn(flip && 'fx-tile', 'font-word flex h-8 max-w-7 min-w-0 flex-1 items-center justify-center rounded-md border-2 text-note font-bold', MARK[ms[i]].cls)}>
          {c}
        </span>
      ))}
    </li>
  )
}

function ClueCard({ c, no, fresh, fine }: { c: Clue; no: number; fresh: boolean; fine: boolean }) {
  return (
    <li data-k={c.label} className={cn('flex flex-col gap-1 rounded-2xl border bg-card px-4 py-3', fresh && (fine ? 'fx-clue border-primary/60' : 'riddle-new border-primary/60'))}>
      <span className="text-meta font-semibold text-muted-foreground">
        단서 {no}, {c.label}
      </span>
      {c.en ? (
        <span lang="en" className="font-word text-md leading-relaxed">
          <Blanks text={c.en} />
        </span>
      ) : (
        <span className="text-md font-semibold break-keep">{c.ko}</span>
      )}
    </li>
  )
}

const SAY: Record<'form' | 'again' | 'short', string> = {
  form: '거의 맞았어요! 같은 단어의 다른 모양이에요. 글자 수에 맞춰 봐요.',
  again: '이미 써 본 말이에요. 다른 말을 떠올려 봐요.',
  short: '떠오르는 영어 단어를 써 봐요.',
}

export function RiddleScreen({ onExit }: { onExit: () => void }) {
  const [r, setR] = useState<{ state: RiddleState; word: Word } | null | undefined>(undefined)
  const [typed, setTyped] = useState('')
  const [msg, setMsg] = useState('')
  const [won, setWon] = useState(0)
  /** 방금 이 화면에서 맞혔나 (다시 열면 색종이를 또 뿌리지 않는다) */
  const [cheer, setCheer] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const wentAt = useRef(-1000)
  const [fine] = useState(fineMotion)
  /** 틀릴 때마다 하나씩: 쓰는 칸이 고개를 젓는다 */
  const [no, setNo] = useState(0)
  const field = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (fine && no) field.current?.animate?.(NO_NO, { duration: 520 })
  }, [fine, no])
  const clueList = useRef<HTMLUListElement>(null)
  useSlide(clueList, r?.state, fine)
  const [failed, setFailed] = useState(false)
  const load = () => {
    setFailed(false)
    loadRiddle().then(setR, () => setFailed(true))
  }
  useEffect(load, [])
  const end = r?.state.end
  const countWon = () => getKV<RiddlePast[]>('riddlePast', []).then((p) => setWon(p.filter((x) => x.solved).length))
  useEffect(() => void countWon(), [])
  // 끝나면 답이 보이게 맨 위로
  useEffect(() => {
    if (end) scrollTop()
  }, [end])
  const [coach, closeCoach] = useCoach('riddle', !!r)

  if (r === undefined) return <Picking title="하루 한 단어" failed={failed} onRetry={load} onBack={onExit} />
  if (!r)
    return (
      <div className="flex min-h-full flex-col">
        <TopBar title="하루 한 단어" onBack={onExit} />
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
          <SceneArt name="nolog" />
          <h2 className="text-lead font-bold">아직 낼 단어가 없어요</h2>
          <p className="text-note leading-6 text-muted-foreground">{lines('배우고 있는 단어 중에서 골라요. 오늘 학습을 하고 하루 이틀 뒤에 다시 와 봐요.')}</p>
        </div>
        <div className="action-bar">
          <Button size="lg" className="w-full" onClick={onExit}>
            돌아가기
          </Button>
        </div>
      </div>
    )

  const { state, word } = r
  const topic = (word.tags ?? []).map((t) => NEXT_TOPICS[t]?.name).find(Boolean)
  const clues = cluesOf(word, [POS_KO[word.pos], word.level && `${word.level} 수준`, topic && `${topic}에 관한 말`].filter(Boolean).join(', '))
  const open = cluesOpen(state)
  const wrote = state.guesses.filter(Boolean)
  const solvedSay = open === 1 ? '첫 단서에 바로 맞혔어요!' : `단서 ${open}개로 맞혔어요!`

  const go = async (text: string, right: boolean) => {
    // 두 번 누르면 단서가 둘 열리거나, 같은 자리에 뜬 「정답 보기」까지 눌려 그날 문제가 끝났다 (12/28)
    if (performance.now() - wentAt.current < 300) return
    wentAt.current = performance.now()
    const next = step(state, text, right)
    setR({ word, state: next })
    setTyped('')
    if (right) {
      setCheer(true)
      sfx.meme('fanfare')
    } else {
      if (text) {
        sfx.wrong()
        setNo((x) => x + 1)
      }
      else sfx.flip()
      const m = marks(text, word.lemma)
      const hit = m.filter((x) => x === 'hit').length
      const near = m.filter((x) => x === 'near').length
      const about = !text ? '' : hit || near ? `${hit ? `자리까지 맞은 글자 ${hit}개` : ''}${hit && near ? ', ' : ''}${near ? `다른 자리에 있는 글자 ${near}개` : ''}. ` : '겹치는 글자가 없어요. '
      setMsg(next.end ? '' : `${about}단서를 하나 더 열었어요.`)
    }
    await saveRiddle(next)
    if (next.end) void countWon()
  }
  const submit = () => {
    // 「확인」을 두 번 누르면 둘째 누름이 「자리까지 맞은 글자」 안내를 지웠다 (12/28)
    if (performance.now() - wentAt.current < 300) return
    const v = judge(typed, word, state.guesses)
    if (v === 'right') return void go(typed, true)
    if (v === 'wrong') return void go(typed, false)
    setMsg(SAY[v])
    input.current?.focus()
  }

  if (end)
    return (
      <div className="flex min-h-full flex-col">
        <TopBar title="하루 한 단어" onBack={onExit} />
        {cheer && (fine ? <Fireworks /> : <Confetti burst={110} />)}
        <div className="flex flex-1 flex-col gap-5 px-4 pt-2 pb-6">
          <div role="status" className="flex flex-col gap-1">
            <p className="text-title2 font-bold break-keep">{cheer && fine ? <SlamText text={solvedSay} stay /> : end === 'solved' ? solvedSay : '아깝다! 이 단어였어요'}</p>
            <p className="text-note text-muted-foreground">{lines(end === 'solved' ? `${won > 1 ? `지금까지 ${won}개 맞혔어요. ` : ''}내일 새 단어가 나와요.` : '복습 날짜는 그대로예요. 내일 새 단어가 나와요.')}</p>
          </div>
          <div className="flex items-center gap-2">
            <h2 lang="en" className="font-word text-4xl font-bold">
              {cheer && fine ? <Hop text={word.lemma} /> : word.lemma}
            </h2>
            <SpeakButton text={voiceText(word)} />
          </div>
          <WordDetail word={word} allExamples answerFirst />
          {wrote.length > 0 && <Guesses wrote={wrote} answer={word.lemma} />}
        </div>
        <div className="action-bar">
          <Button size="lg" className="w-full" onClick={() => performance.now() - wentAt.current >= 300 && onExit()}>
            돌아가기
          </Button>
        </div>
        {coach && <Coach steps={COACH.riddle} onDone={closeCoach} />}
      </div>
    )

  return (
    <form
      className="flex min-h-full flex-col"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <TopBar title="하루 한 단어" onBack={onExit} />
      {/* 제목 줄의 흐림 띠가 12px 내려와서, 그보다 넓게 띄운다 */}
      <div className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-6">
        <Letters known={knownLetters(word, state)} fine={fine} />
        <div ref={field}>
          <Input ref={input} lang="en" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" aria-label={`${word.lemma.length}글자 영어 단어`} value={typed} onChange={(e) => setTyped(e.target.value)} className="font-word text-xl" placeholder={`${word.lemma.length}글자 단어`} />
        </div>
        <p role="status" className="min-h-5 text-note leading-5 break-keep text-muted-foreground">
          {lines(msg || `단서를 보고 떠오르는 단어를 써요. 기회는 ${TRIES}번이에요.`)}
        </p>
        <section className="flex flex-col gap-2">
          <h2 className="text-note font-semibold text-muted-foreground">
            단서 {open}/{TRIES}
          </h2>
          {/* 새로 열린 단서가 맨 위 */}
          <ul ref={clueList} className="relative flex flex-col gap-2">
            {clues
              .slice(0, open)
              .map((c, i) => <ClueCard key={c.label} c={c} no={i + 1} fresh={i === open - 1 && open > 1} fine={fine} />)
              .reverse()}
          </ul>
        </section>
        {wrote.length > 0 && <Guesses wrote={wrote} answer={word.lemma} flip={fine && no > 0} />}
      </div>
      <div className="action-bar flex gap-2">
        <Button size="lg" variant="outline" type="button" className="shrink-0" onPointerDown={(e) => e.preventDefault()} onClick={() => void go('', false)}>
          <Lightbulb /> {open < TRIES ? '단서 더' : '정답 보기'}
        </Button>
        <Button size="lg" type="submit" className="flex-1" onPointerDown={(e) => e.preventDefault()}>
          확인
        </Button>
      </div>
      {coach && <Coach steps={COACH.riddle} onDone={closeCoach} />}
    </form>
  )
}

/** 고개 젓기: 폭이 줄며 멈춘다. 글자를 쓰던 칸이라 새로 그리지 않고 움직임만 건다 (포커스와 자판이 안 빠지게) */
const NO_NO: Keyframe[] = [0, -9, 8, -6, 4, -2.4, 1, 0].map((x) => ({ transform: `translateX(${x}px)` }))

/** 맞힌 단어의 글자가 차례로 뛴다. 화면 읽기에는 한 단어로 */
function Hop({ text }: { text: string }) {
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {[...text].map((c, i) => (
          <span key={i} className="fx-hopper" style={{ ['--i' as string]: i }}>
            {c}
          </span>
        ))}
      </span>
    </>
  )
}

function Guesses({ wrote, answer, flip }: { wrote: string[]; answer: string; flip?: boolean }) {
  const list = useRef<HTMLUListElement>(null)
  useSlide(list, wrote.length, !!flip)
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-note font-semibold text-muted-foreground">써 본 말</h2>
      <ul ref={list} className="relative flex flex-col gap-1.5">
        {[...wrote].reverse().map((g, i) => (
          <GuessRow key={g} guess={g} answer={answer} flip={flip && i === 0} />
        ))}
      </ul>
      <p className="text-meta leading-5 text-muted-foreground">{lines('초록 칸은 자리까지 맞은 글자, 점선 칸은 다른 자리에 있는 글자예요.')}</p>
    </section>
  )
}
