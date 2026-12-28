import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Emoji } from '@/components/Emoji'
import { SCENE_STAGEUP, SceneArt } from '@/components/SceneArt'
import { Lightbulb, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TopBar } from '@/components/TopBar'
import { LeaveSheet, useBackGuard } from '@/components/LeaveSheet'
import { lines } from '@/components/Lines'
import { db } from '@/db/db'
import type { Word } from '@/data/types'
import { EndBar } from '@/components/beat/EndBar'
import { RoundEnd } from '@/components/beat/RoundEnd'
import { cn } from '@/lib/utils'
import { SwitchMark } from '@/components/ui/switch'
import { buzz, isMuted } from '@/lib/sfx'
import { speaker } from '@/speech/tts'
import { dayKey } from '@/srs/streak'
import { endPunct, gapsOf, joinToks, type GP, type Lexicon } from './tokens'
import { shuffle, type Lv, type Mode } from './items'
import { gradeChips, type Diff, type Graded, type Res } from './grade'
import { GP_NAME, LV_HOW, LV_NAME, MODE_HOW, MODE_INTRO, MODE_NAME, subExplain, subName } from './labels'
import { buildComposeRound, buildPracticeRound, canWrite, composeMinutes, finishComposeRound, finishPracticeRound, lockedRun, patchComposeState, recordAnswer, type BuildResult, type RoundItem } from './round'
import { dictBand, fastBand, fixable, practiceMinutes } from './practice'
import { scoreOf, type ComposeState } from './skill'
import { SlotPlay } from './SlotPlay'
import { WritePlay } from './WritePlay'
import { DictPlay } from './DictPlay'
import { FixPlay } from './FixPlay'
import { PrepScene } from './PrepScene'
import * as T from './tuning'
import { resumed, stopResume, useDraft } from '@/lib/draft'
import { useCardClock } from '@/lib/fold'
import { PlayCtx, usePendingAnswer, usePlayCovered } from './playState'

/*
 * 문장 만들기 (12/11, 문서 10장): 시작 창 → 문항(조각 놓기 L0~L3 · 빈칸 여럿 L4) → 채점 → 끝 화면.
 * 답은 문항마다 KV(composeState · composeLog)에 바로 남는다. 카드·복습 일정은 건드리지 않는다.
 * 화면 글은 해요체, 문장은 왼쪽 정렬.
 * 12/12: 시작 창에서 연습 꼴을 고른다 — 만들기 · 듣고 쓰기 · 고치기 · 빠르게 (docs/handoff/sentence-plus.md).
 * 듣고 쓰기 · 고치기 · 빠르게 다시는 단(L0~L5) · 틀린 문장 상자 · 하루 판 수와 따로 돈다.
 */

/** 시작 창에서 고르는 연습: make = 보통 문장 만들기 */
type Pick3 = 'make' | Mode
const titleOf = (m: Mode | undefined) => (m ? MODE_NAME[m] : '문장 만들기')

export interface Answered {
  res: Res | 'self'
  diffs: Diff[]
  ms: number
  hint?: boolean
  typed?: string
  /** 듣고 쓰기: 들은 횟수 */
  plays?: number
  /** 빠르게 다시: 맞혔지만 시간 한도를 넘김 */
  over?: boolean
}

interface Done extends Answered {
  item: RoundItem
}

/** 이어 하기 (12/24): 풀던 판. text = 직접 쓰기와 듣고 쓰기에서 쓰던 문장 */
interface ComposeDraft {
  mode: Pick3
  shift: -1 | 0 | 1
  focus?: GP
  queue: RoundItem[]
  i: number
  done: Done[]
  text: string
}

export function ComposeScreen({ onExit, onStudy }: { onExit: () => void; /** 아직 열리지 않았을 때 학습 시작으로 */ onStudy: () => void }) {
  const [back] = useState(() => resumed<ComposeDraft>('compose'))
  const [mode, setMode] = useState<Pick3>(back?.mode ?? 'make')
  // 고치기를 한 지점에 모아 내기 (만들기 판 끝의 단추로만 켜지고, 연습을 바꾸면 꺼진다)
  const [focus, setFocus] = useState<GP | undefined>(back?.focus)
  const [shift, setShift] = useState<-1 | 0 | 1>(back?.shift ?? 0)
  const [built, setBuilt] = useState<BuildResult | null>(null)
  const [phase, setPhase] = useState<'start' | 'play' | 'end'>(back ? 'play' : 'start')
  const [queue, setQueue] = useState<RoundItem[]>(back?.queue ?? [])
  const [i, setI] = useState(back?.i ?? 0)
  const [done, setDone] = useState<Done[]>(back?.done ?? [])
  const [text, setText] = useState(back?.text ?? '')
  useEffect(stopResume, [])
  useDraft('compose', phase === 'play' && queue.length && (i > 0 || text.trim()) ? ({ mode, shift, focus, queue, i, done, text } satisfies ComposeDraft) : null)
  const [endState, setEndState] = useState<ComposeState | null>(null)
  const [ask, setAsk] = useState(false)
  // 「결과 보고 나가기」에서 판 끝 저장이 실패했다: 나가기 창을 다시 띄워 알린다
  const [saveFailed, setSaveFailed] = useState(false)
  // 문항 화면과 주고받는 것: 나가기 창이 덮었나, 채점까지 하고 아직 넘기지 않은 답 (playState.ts)
  const pending = useRef<(() => Answered) | null>(null)
  const playCtx = useMemo(() => ({ covered: ask, pending }), [ask])

  // 마지막으로 부른 판만 받는다 (Duet C4: 짧게 → 길게를 빨리 누르면 늦게 끝난 짧게 판이 길게 칸에 그려졌다).
  // 판 만들기가 실패하면 「고르는 중…」에 멈추지 않고 알린다
  const buildSeq = useRef(0)
  const [buildFailed, setBuildFailed] = useState(false)
  const build = (m: Pick3, s: -1 | 0 | 1, f?: GP) => {
    const me = ++buildSeq.current
    setBuilt(null)
    setBuildFailed(false)
    void (m === 'make' ? buildComposeRound(s) : buildPracticeRound(m, s, Date.now(), m === 'fix' ? f : undefined)).then(
      (b) => me === buildSeq.current && setBuilt(b),
      (e) => {
        console.warn('문장 판 만들기 실패', e)
        if (me === buildSeq.current) setBuildFailed(true)
      },
    )
  }
  useEffect(() => build(mode, shift, focus), [mode, shift, focus])
  useEffect(() => () => speaker.stop(), [])
  // 이어 하기로 열었는데 판을 다시 열 수 없으면(그사이 배운 단어가 모자라게 됨) 시작 창으로 돌아간다
  // (12/24 QA: 「하던 판을 여는 중…」에 머물렀고, 뒤로 가기는 보이지 않는 나가기 창만 열었다)
  useEffect(() => {
    if (phase === 'play' && built && !built.lex) reset()
  }, [built, phase]) // eslint-disable-line react-hooks/exhaustive-deps

  const startLv = built?.state.lv ?? 2
  // 첫 문항이어도 쓰던 문장이나 채점한 답이 있으면 묻는다 (12/24 QA: 묻지 않고 나갔다)
  const leave = () => (phase === 'play' && (i > 0 || !!text.trim() || !!pending.current) ? setAsk(true) : onExit())
  useBackGuard(leave)

  const finish = async (all: Done[]) => {
    const scores = all.filter((d) => d.item.kind !== 'again' && !d.hint && d.res !== 'self').map((d) => scoreOf(d.res))
    // 연습 꼴은 판 수만 올린다 (하루 판 수 · 단 오르내리기와 상관없다)
    setEndState(built?.mode ? await finishPracticeRound(built.mode) : await finishComposeRound(scores, !!built?.state.justUp))
    setPhase('end')
  }

  // 기록을 기다리는 사이 「다음」 · 「…도 맞아요」를 또 눌러도 같은 문항을 두 번 남기지 않는다 (12/12 QA N1).
  // 다음 문항(또는 끝 화면)이 그려진 뒤에 푼다 — 그 전에 풀면 옛 단추가 같은 문항으로 한 번 더 부를 틈이 남는다
  const busy = useRef(false)
  useEffect(() => {
    busy.current = false
    setSaveFailed(false)
  }, [i, phase])

  // 답을 이미 남긴 문항. 판 끝 저장만 실패하면 자물쇠가 풀려 「다음」이나 나가기를 다시 누를 수 있는데,
  // 그때 같은 답을 한 번 더 남기지 않는다 (12/25 검토). 판마다 문항이 새로 만들어지니 문항 자체로 견준다
  const kept = useRef<RoundItem | null>(null)
  const record = async (a: Answered) => {
    const item = queue[i]
    const again = kept.current === item
    if (!again) {
      await recordAnswer({ item, ...a })
      kept.current = item
    }
    // 다시 누른 것이면 done 에 이미 들어 있다
    const all = again ? done : [...done, { item, ...a }]
    if (!again) setDone(all)
    let q = queue
    // 틀린 새 문장은 그 판 끝에 한 번 더 (채점은 하되 약점 셈에는 안 넣음, 문서 7.4). 고치기 · 듣고 쓰기도 같다 — 빠르게 다시만 뺀다
    if (!again && (a.res === 'near' || a.res === 'miss') && item.kind !== 'again' && item.mode !== 'fast') {
      q = [...queue, { ...item, kind: 'again', chips: shuffle(item.chips) }]
      setQueue(q)
    }
    // 끝 문항은 판 끝 저장까지 기다린다 (저장이 실패하면 자물쇠가 풀려 다시 누를 수 있다)
    if (i + 1 >= q.length) await finish(all)
    else {
      setText('')
      setI(i + 1)
    }
  }
  const answer = (a: Answered) => lockedRun(busy, () => record(a))
  /** 채점까지 하고 「다음」을 누르기 전에 나갈 때: 그 답도 남기고, 남긴 것까지 넣은 목록을 돌려준다.
   *  늘 lockedRun(busy, …) 안에서 부른다: 「다음」을 눌러 지금 기록하는 중이면 그쪽이 남기고 여기는 돌지 않는다 */
  const keepPending = async (): Promise<Done[]> => {
    const get = pending.current
    const item = queue[i]
    // 이미 남긴 문항이면(앞서 판 끝 저장만 실패) 그대로 둔다: done 에 들어 있다
    if (!get || kept.current === item) return done
    pending.current = null
    const a = get()
    await recordAnswer({ item, ...a })
    kept.current = item
    const all = [...done, { item, ...a }]
    setDone(all)
    return all
  }

  // 끝 화면의 「띠 · 단이 바뀌었어요」는 판을 시작할 때의 기록과 견준다 (built.band 는 「짧게 · 길게」가 더해진 이번 판 값이라 쓰면 안 된다)
  const startBand = built?.mode === 'dict' ? dictBand(built.state) : built?.mode === 'fast' ? fastBand(built.state) : undefined
  if (phase === 'end' && endState)
    return (
      <EndView
        done={done}
        startLv={startLv}
        mode={built?.mode}
        startBand={startBand}
        end={endState}
        onAgain={() => restart()}
        onExit={onExit}
        onFocusFix={(gp) => {
          // 만들기에서 가장 많이 틀린 지점만 모아 고치기로 넘어간다 (연습이 바뀌어 판이 새로 만들어진다)
          reset()
          setShift(0)
          setFocus(gp)
          setMode('fix')
        }}
      />
    )

  function reset() {
    setPhase('start')
    setI(0)
    setDone([])
    setQueue([])
    setText('')
    setEndState(null)
  }
  function restart() {
    reset()
    build(mode, shift, focus)
  }

  // 이어 하기로 열면 판은 있는데 낱말 자료(lex)를 읽는 중이다: 시작 창을 잠깐 보이지 않는다
  if (phase === 'play' && !built && !buildFailed) return <p className="p-8 text-center text-muted-foreground">하던 판을 여는 중…</p>
  if (phase === 'start' || !built?.lex)
    return (
      <StartView
        onStudy={onStudy}
        built={built}
        failed={buildFailed}
        mode={mode}
        onMode={(m) => {
          setShift(0)
          setFocus(undefined)
          setMode(m)
        }}
        shift={shift}
        onShift={setShift}
        onWrite={(p) => void patchComposeState(p).then(() => build(mode, shift, focus))}
        onExit={onExit}
        onStart={() => {
          if (!built?.items.length) return
          setQueue(built.items)
          setPhase('play')
        }}
      />
    )

  const item = queue[i]
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title={titleOf(item.mode)} onBack={leave} right={<span className="pr-3 text-sm text-muted-foreground tabular-nums">{Math.min(i + 1, queue.length)} / {queue.length}</span>} />
      {ask && (
        <LeaveSheet
          practice
          // 첫 문항을 쓰던 중이면 남길 답이 없다: 「결과 보고 나가기」를 숨긴다 (답 없이 한 판으로 세지 않게)
          canSave={i > 0 || !!pending.current}
          summary={`${queue.length}문항 중 ${i + (pending.current ? 1 : 0)}문항을 풀었어요.`}
          note={saveFailed ? '결과를 저장하지 못했어요. 한 번 더 눌러 주세요.' : i > 0 || pending.current ? '푼 문항은 이미 남아 있어요.' : '쓰던 문장은 남지 않아요.'}
          onSave={() => {
            setAsk(false)
            setSaveFailed(false)
            // 저장이 실패하면 아무 일도 없던 것처럼 문항 화면만 남았다: 창을 다시 띄워 알린다 (12/25 검토)
            void lockedRun(busy, async () => finish(await keepPending())).catch((e) => {
              console.warn('문장 만들기 결과 저장 실패', e)
              setSaveFailed(true)
              setAsk(true)
            })
          }}
          onDiscard={() => void lockedRun(busy, async () => void (await keepPending())).then(onExit, onExit)}
          onStay={() => {
            setAsk(false)
            setSaveFailed(false)
          }}
        />
      )}
      <PlayCtx.Provider value={playCtx}>
      {item.mode === 'dict' ? (
        <DictPlay key={`${item.key}-${i}`} item={item} lex={built.lex} text={text} setText={setText} onDone={answer} />
      ) : item.mode === 'fix' ? (
        <FixPlay key={`${item.key}-${i}`} item={item} lex={built.lex} onDone={answer} />
      ) : item.lv <= 3 ? (
        <ChipPlay key={`${item.key}-${i}`} item={item} lex={built.lex} onDone={answer} />
      ) : item.lv === 4 ? (
        <SlotPlay key={`${item.key}-${i}`} item={item} lex={built.lex} onDone={answer} />
      ) : (
        <WritePlay key={`${item.key}-${i}`} item={item} lex={built.lex} text={text} setText={setText} onDone={answer} />
      )}
      </PlayCtx.Provider>
    </div>
  )
}

/* ---------------- 시작 창 ---------------- */

function StartView({
  onStudy,
  built,
  failed,
  mode,
  onMode,
  shift,
  onShift,
  onWrite,
  onStart,
  onExit,
}: {
  onStudy: () => void
  built: BuildResult | null
  failed?: boolean
  mode: Pick3
  onMode: (m: Pick3) => void
  shift: -1 | 0 | 1
  onShift: (s: -1 | 0 | 1) => void
  /** 직접 쓰기 켜고 끄기 · L5 물음 표시 (상태를 고친 뒤 판을 다시 만든다) */
  onWrite: (p: { l5?: boolean; askL5: 'asked' }) => void
  onStart: () => void
  onExit: () => void
}) {
  const st = built?.state
  const today = dayKey()
  const playedToday = st?.day?.d === today ? st.day.n : 0
  // 판을 다시 만드는 사이(built 가 아직 앞 판)에는 고른 연습과 판이 어긋날 수 있다 → 맞을 때만 그린다
  const ready = !!built && (built.mode ?? 'make') === mode
  const band = T.DICT_BANDS[built?.band ?? T.DICT_START_BAND]
  const baseBand = st?.px?.dict?.band ?? T.DICT_START_BAND
  // 고치기: 이번 판에 셋 넘게 든 지점
  const fixFocus = mode === 'fix' && built ? (Object.entries(built.items.reduce<Record<string, number>>((m, x) => ({ ...m, [x.fix?.gp ?? '']: (m[x.fix?.gp ?? ''] ?? 0) + 1 }), {})).find(([, n]) => n >= 3)?.[0] as GP | undefined) : undefined
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="문장 만들기" onBack={onExit} />
      <div className="flex flex-1 flex-col gap-5 px-4 pt-4 pb-4 break-keep">
        <div className="flex items-center gap-3">
          {mode === 'make'
            ? <SceneArt name="compose" className="h-12 w-16 max-w-none shrink-0 rounded-md" />
            : <Emoji name={mode === 'dict' ? 'headphone' : mode === 'fix' ? 'eyes' : 'high-voltage'} className="size-12" />}
          <p className="text-body leading-6 text-muted-foreground">{lines(mode === 'make' ? '한글 뜻을 보고 영어 문장을 만들어요. 배운 단어가 든 문장만 나와요.' : MODE_INTRO[mode])}</p>
        </div>
        <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="연습 고르기">
          {([['make', '만들기'], ['dict', '듣고 쓰기'], ['fix', '고치기'], ['fast', '빠르게']] as const).map(([m, label]) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => onMode(m)}
              className={cn('min-h-11 rounded-md border px-1 py-2.5 text-meta leading-tight break-keep', mode === m ? 'border-primary bg-secondary text-secondary-foreground font-semibold' : 'text-muted-foreground')}
            >
              {label}
            </button>
          ))}
        </div>
        {failed ? (
          <p className="text-danger">문장을 고르지 못했어요. 나갔다가 다시 들어와 주세요.</p>
        ) : !built || !ready ? (
          <p className="text-muted-foreground">문장을 고르는 중…</p>
        ) : built.blocked ? (
          <p className="rounded-lg bg-muted/60 px-4 py-3 text-body leading-6">
            {lines(`단어를 조금 더 익히면 열려요. 뜻을 나흘 넘게 기억하는 단어가 ${built.blocked.need}개는 있어야 문장을 낼 수 있어요. 지금은 ${built.blocked.learned}개예요.`)}
          </p>
        ) : mode !== 'make' ? (
          <>
            <div className="flex flex-col gap-1 rounded-lg border bg-card px-4 py-3">
              <span className="text-meta text-muted-foreground">이번 판</span>
              <span className="text-lead font-semibold">
                {MODE_NAME[mode]}
                {mode === 'dict' && `, ${band[0]}~${band[1]}낱말 문장`}
                {shift !== 0 && mode === 'dict' && <span className="text-meta font-normal text-muted-foreground"> (이번 판만)</span>}
              </span>
              <span className="text-note text-muted-foreground">{MODE_HOW[mode]}</span>
              {mode === 'fix' && built.focus ? (
                <span className="text-note">{GP_NAME[built.focus]} 문제만 모아서 낼게요.</span>
              ) : (
                fixFocus && <span className="text-note">이번 판은 {GP_NAME[fixFocus]} 문제가 많아요.</span>
              )}
              {!built.fastShort && (
                <span className="text-note text-muted-foreground">
                  {built.items.length}문항, 약 {practiceMinutes(st!, mode)}분
                </span>
              )}
            </div>
            {mode === 'dict' && (
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="이번 판 문장 길이">
                {([['자동', 0], ['짧게', -1], ['길게', 1]] as const).map(([label, v]) => (
                  <button
                    key={v}
                    role="radio"
                    aria-checked={shift === v}
                    disabled={(v === -1 && baseBand <= 0) || (v === 1 && baseBand >= T.DICT_BANDS.length - 1)}
                    onClick={() => onShift(v)}
                    className={cn('rounded-md border px-2 py-2.5 text-note disabled:opacity-40', shift === v ? 'border-primary bg-secondary text-secondary-foreground font-semibold' : 'text-muted-foreground')}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {st!.px?.[mode]?.d === today && <p className="text-note text-muted-foreground">오늘 했어요. 더 해도 괜찮아요.</p>}
            {built.fastShort ? (
              <p className="rounded-lg bg-muted/60 px-4 py-3 text-body leading-6">
                {lines(`문장 만들기에서 맞힌 문장이 ${built.fastShort.need}개 쌓이면 열려요. 지금은 ${built.fastShort.have}개예요. 맞힌 지 30분이 지난 문장부터 나와요.`)}
              </p>
            ) : (
              !built.items.length && <p className="text-note text-muted-foreground">{lines('지금 낼 문장이 없어요. 단어를 조금 더 익히면 늘어나요.')}</p>
            )}
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1 rounded-lg border bg-card px-4 py-3">
              <span className="text-meta text-muted-foreground">이번 판</span>
              <span className="text-lead font-semibold">
                L{built.lv} {LV_NAME[built.lv]}
                {shift !== 0 && <span className="text-meta font-normal text-muted-foreground"> (이번 판만)</span>}
              </span>
              <span className="text-note text-muted-foreground">{LV_HOW[built.lv]}</span>
              {built.focus && !['order', 'word', 'spell'].includes(built.focus) && <span className="text-note">이번 판은 {GP_NAME[built.focus]} 문제를 많이 낼게요.</span>}
              <span className="text-note text-muted-foreground">
                {built.items.length}문항, 약 {composeMinutes(st!, shift)}분
              </span>
            </div>
            {/* L4 에서 오를 조건이 되면 한 번 묻는다 (문서 6.2). L5 는 저절로 안 오른다 */}
            {st!.askL5 === 'due' && !st!.l5 && (
              <div className="flex flex-col gap-3 rounded-lg bg-success-soft px-4 py-3">
                <p className="text-body leading-6">{lines('빈칸 여럿을 잘 풀고 있어요. 문장 전체를 직접 쓰는 것도 해 볼까요? 타자가 필요해서 두 손으로 푸는 게 편해요.')}</p>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => onWrite({ l5: true, askL5: 'asked' })}>
                    직접 쓰기 켜기
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => onWrite({ askL5: 'asked' })}>
                    나중에
                  </Button>
                </div>
              </div>
            )}
            {canWrite(st!) && st!.askL5 !== 'due' && (
              <button
                role="switch"
                aria-checked={st!.l5}
                onClick={() => onWrite({ l5: !st!.l5, askL5: 'asked' })}
                className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3 text-left"
              >
                <span className="flex flex-1 flex-col gap-0.5">
                  <span className="text-body font-semibold">직접 쓰기</span>
                  <span className="text-meta text-muted-foreground">한글 뜻만 보고 문장 전체를 써요. 켜 두면 판마다 직접 쓰기 문제가 나와요.</span>
                </span>
                <SwitchMark on={!!st!.l5} />
              </button>
            )}
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="이번 판 어렵기">
              {([['자동', 0], ['한 단 쉽게', -1], ['한 단 어렵게', 1]] as const).map(([label, v]) => (
                <button
                  key={v}
                  role="radio"
                  aria-checked={shift === v}
                  // 직접 쓰기를 켜면 L5 가 맨 위라 「한 단 어렵게」는 없다
                  disabled={st!.l5 && v === 1}
                  onClick={() => onShift(v)}
                  className={cn('rounded-md border px-2 py-2.5 text-note disabled:opacity-40', shift === v ? 'border-primary bg-secondary text-secondary-foreground font-semibold' : 'text-muted-foreground')}
                >
                  {label}
                </button>
              ))}
            </div>
            {playedToday >= T.DAILY_ROUNDS && <p className="text-note text-muted-foreground">오늘 {playedToday}판 했어요. 더 해도 괜찮아요.</p>}
            {!built.items.length && <p className="text-note text-muted-foreground">{lines('이 단에서 낼 문장이 아직 없어요. 다른 단을 골라 봐요.')}</p>}
          </>
        )}
      </div>
      <div className="action-bar flex flex-col gap-2">
        {/* 아직 못 여는 날에는 눌리지 않는 단추 대신 여는 길을 준다 (12/28) */}
        {built?.blocked ? (
          <Button size="lg" onClick={onStudy}>
            새 단어 배우기
          </Button>
        ) : (
          <Button size="lg" disabled={!built || !ready || !built.items.length} onClick={onStart}>
            시작하기
          </Button>
        )}
      </div>
    </div>
  )
}

/* ---------------- 조각 놓기 (L0~L3) ---------------- */

function ChipPlay({ item, lex, onDone }: { item: RoundItem; lex: Lexicon; onDone: (a: Answered) => void }) {
  const [placed, setPlaced] = useState<number[]>([])
  const [hint, setHint] = useState(false)
  const [graded, setGraded] = useState<Graded | null>(null)
  const [ms, setMs] = useState(0)
  const { paused, elapsed } = useCardClock(item.key, usePlayCovered())
  const need = item.ans.length - item.given
  // 빠르게 다시: 시간 한도 막대 (다 줄어도 끊지 않고 색만 바꾼다)
  const limit = item.limitMs
  // 접고 펴는 동안과 화면이 꺼진 동안은 한도도 막대도 선다 (12/24)
  const [late, setLate] = useState(false)
  useEffect(() => {
    if (!limit || late || paused) return
    const id = window.setTimeout(() => setLate(true), Math.max(0, limit - elapsed()))
    return () => window.clearTimeout(id)
  }, [limit, paused, late]) // eslint-disable-line react-hooks/exhaustive-deps
  const over = !!limit && ms > limit
  const byId = useMemo(() => new Map(item.chips.map((c) => [c.id, c])), [item])
  const pool = item.chips.filter((c) => !placed.includes(c.id))

  const giveHint = () => {
    // 맞게 놓인 앞쪽까지만 남기고 다음 정답 조각 하나를 놓는다
    let ok = 0
    // 정답보다 많이 놓았으면 정답 길이에서 멈춘다 (12/20 D11: item.ans[…] 가 undefined 라 TypeError)
    while (ok < placed.length && ok < need && byId.get(placed[ok])!.tok.k === item.ans[item.given + ok].k) ok++
    const keep = placed.slice(0, ok)
    const want = item.ans[item.given + ok]
    const next = want && item.chips.find((c) => !keep.includes(c.id) && !c.trap && c.tok.k === want.k)
    if (next) setPlaced([...keep, next.id])
    setHint(true)
  }
  const check = () => {
    setMs(elapsed())
    setGraded(gradeChips(item, placed, lex))
    buzz(10)
  }
  /** 「다음」을 누를 때 넘기는 답 (self = 내 순서도 맞다고 고름) */
  const out = (g: Graded, self: boolean): Answered => ({ res: self ? 'self' : g.res, diffs: g.diffs, ms, hint, ...(over ? { over: true } : {}) })
  usePendingAnswer(graded ? () => out(graded, false) : null)

  return (
    <>
      <div className="card-in flex flex-1 flex-col gap-4 px-4 pt-2 break-keep">
        {limit && !graded && (
          <div className="flex flex-col gap-1" role="timer" aria-label={`시간 한도 ${Math.round(limit / 1000)}초`}>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div className={cn('h-full rounded-full', late ? 'bg-warning' : 'bg-primary')} style={late ? undefined : { animation: `limit-bar ${limit}ms linear forwards`, animationPlayState: paused ? 'paused' : 'running' }} />
            </div>
            {late && <span className="text-cap text-muted-foreground">시간이 지났어요. 그래도 끝까지 놓아 봐요.</span>}
          </div>
        )}
        <ItemHead item={item} />
        {/* 답 줄: 놓은 조각 (누르면 돌아간다) */}
        <div className="flex min-h-[62px] flex-wrap content-start items-center gap-1.5 rounded-lg border border-dashed px-2 py-2" aria-label="답 줄">
          {item.ans.slice(0, item.given).map((t, k) => (
            <span lang="en" key={`g${k}`} className="rounded-md px-1.5 py-1.5 font-word text-lead text-muted-foreground">
              {t.t}
            </span>
          ))}
          {placed.map((id) => (
            <button lang="en"
              key={id}
              disabled={!!graded}
              onClick={() => setPlaced(placed.filter((x) => x !== id))}
              className="min-h-11 min-w-11 rounded-md border bg-card px-2.5 py-1.5 font-word text-lead active:scale-[0.97]"
            >
              {byId.get(id)!.tok.t}
            </button>
          ))}
          {!placed.length && !item.given && <span className="px-1.5 py-1.5 text-note text-muted-foreground">아래 조각을 순서대로 누르세요</span>}
        </div>
        {graded && limit && (
          <p className="text-note text-muted-foreground tabular-nums">
            {(ms / 1000).toFixed(1)}초 걸렸어요, 한도 {Math.round(limit / 1000)}초{over ? '를 넘겼어요' : ' 안이에요'}
            {item.prevMs ? `, 지난번 ${(item.prevMs / 1000).toFixed(1)}초` : ''}
          </p>
        )}
        {graded && <ResultPanel item={item} graded={graded} />}
      </div>
      <div className="action-bar flex flex-col gap-3">
        {!graded ? (
          <>
            {/* 조각 모음: 오른손 엄지가 닿는 아래쪽 */}
            <div className="flex flex-wrap gap-2">
              {pool.map((c) => (
                <button lang="en" key={c.id} onClick={() => setPlaced([...placed, c.id])} className="rounded-lg border bg-card px-3 py-2.5 font-word text-big shadow-sm active:scale-[0.96]">
                  {c.tok.t}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              {/* 빠르게 다시에는 힌트가 없다 (아는 문장을 빨리 꺼내는 연습) */}
              {!limit && (
                <Button variant="outline" size="lg" className="gap-1.5 px-3" onClick={giveHint} disabled={placed.length >= need && !pool.length}>
                  <Lightbulb className="size-4" /> 다음 조각
                </Button>
              )}
              <Button size="lg" className="flex-1" disabled={placed.length !== need} onClick={check}>
                확인
              </Button>
            </div>
          </>
        ) : (
          <NextButtons graded={graded} selfLabel="이 순서도 맞아요" onNext={(self) => onDone(out(graded, self))} />
        )}
      </div>
    </>
  )
}

/* ---------------- 같이 쓰는 조각 ---------------- */

export function ItemHead({ item }: { item: RoundItem }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-meta text-muted-foreground">
        {item.mode ? MODE_NAME[item.mode] : item.colloc ? '덩어리' : `L${item.lv} ${LV_NAME[item.lv]}`}
        {item.kind === 'retry' && ', 전에 틀린 문장'}
        {item.kind === 'again' && ', 한 번 더'}
      </span>
      <p className="text-title leading-8 font-medium">{item.ko}</p>
    </div>
  )
}

const RES_TEXT: Record<Res, string> = { ok: '맞았어요', soft: '맞았어요', near: '거의 맞았어요', miss: '다시 볼까요' }

/** 채점 화면: 정답 문장(틀린 자리에 색) · 차이마다 이름과 한 줄 설명 · 발음 · 목표 단어의 연어 */
export function ResultPanel({ item, graded }: { item: RoundItem; graded: Graded }) {
  const [word, setWord] = useState<Word | null>(null)
  useEffect(() => {
    void db.words.get(item.wordId).then((w) => setWord(w ?? null))
    if (graded.res !== 'miss' && !isMuted()) void speaker.speak(answerText(item), 0.9)
  }, [item, graded])
  const hardAt = new Set(graded.diffs.filter((d) => d.hard && d.ri !== undefined).flatMap((d) => (d.sub === 'near' ? [d.ri!, d.ri! + 1] : [d.ri!])))
  const softAt = new Set(graded.diffs.filter((d) => !d.hard && d.ri !== undefined).map((d) => d.ri!))
  // 같은 종류의 차이는 한 칸에 모으되, 낱말 짝은 모두 보여 준다 (12/27: went → flew 가 빠지고 뒤의 것 하나만 보였다)
  const subs: Diff[][] = []
  for (const d of graded.diffs) {
    const same = subs.find((x) => x[0].gp === d.gp && x[0].sub === d.sub)
    if (!same) subs.push([d])
    else if (!same.some((x) => x.got === d.got && x.want === d.want)) same.push(d)
  }
  const good = graded.res === 'ok' || graded.res === 'soft'
  const gaps = gapsOf(item.en, item.ans)
  const colls = (word?.collocations ?? []).filter((c) => !item.colloc || c.en.replace(/[[\]]/g, '') !== item.en).slice(0, 2)
  return (
    <div className="card-in flex flex-col gap-3">
      <p className={cn('text-lead font-bold', good ? 'text-success' : graded.res === 'near' ? 'text-warning' : 'text-danger')}>
        {RES_TEXT[graded.res]}
        {graded.alt && <span className="ml-1 text-note font-normal text-muted-foreground">(이 순서도 받아 줘요)</span>}
      </p>
      <div className="flex items-start gap-2 rounded-lg bg-card px-3 py-3 ring-1 ring-border">
        <p lang="en" className="flex-1 font-word text-big leading-8">
          {gaps?.[0]}
          {item.ans.map((t, k) => (
            <Fragment key={k}>
              <span className={cn(hardAt.has(k) && 'rounded bg-danger-soft px-0.5 text-danger', softAt.has(k) && 'rounded bg-muted px-0.5')}>
                {k === 0 && !item.colloc ? t.t[0].toUpperCase() + t.t.slice(1) : t.t}
              </span>
              {gaps ? gaps[k + 1] : k === item.ans.length - 1 ? (item.colloc ? '' : endPunct(item.en)) : ' '}
            </Fragment>
          ))}
        </p>
        <Button variant="ghost" size="icon" aria-label="정답 문장 듣기" onClick={() => void speaker.speak(answerText(item), 0.9)}>
          <Volume2 className="size-5" />
        </Button>
      </div>
      {subs.length > 0 && (
        <div className="flex flex-col gap-2">
          {subs.map((ds) => (
            <DiffLine key={`${ds[0].gp}.${ds[0].sub}`} ds={ds} />
          ))}
        </div>
      )}
      {colls.length > 0 && (
        <div className="flex flex-col gap-1 rounded-lg bg-muted/50 px-3 py-2.5">
          <span className="text-cap text-muted-foreground">자주 붙는 말: {word?.lemma}</span>
          {colls.map((c) => (
            <span key={c.en} className="text-body">
              <span lang="en" className="font-word">{c.en.replace(/[[\]]/g, '')}</span> <span className="text-muted-foreground">{c.ko}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function DiffLine({ ds }: { ds: Diff[] }) {
  const d = ds[0]
  const pairs = ds.filter((x) => x.want || x.got)
  return (
    <div className="flex flex-col gap-0.5 rounded-lg border px-3 py-2">
      <span className={cn('text-note font-semibold', d.hard ? 'text-danger' : 'text-muted-foreground')}>
        {subName(d.gp, d.sub)}
        {pairs.map((x, i) => (
          <span key={i} lang="en" className={cn('font-word font-normal text-foreground/80', i === 0 ? 'ml-1.5' : 'ml-1')}>
            {/* 둘 다 되는 답(무른 차이)에는 줄을 긋지 않는다 (12/27) */}
            {x.got ? x.hard ? <s className="opacity-70">{x.got === '∅' ? '(없음)' : x.got}</s> : x.got === '∅' ? '(없음)' : x.got : null}
            {x.got && x.want ? ' → ' : ''}
            {x.want ? (x.want === '∅' ? '(없음)' : x.want) : x.got ? ' → (없음)' : ''}
            {i < pairs.length - 1 ? ',' : ''}
          </span>
        ))}
      </span>
      <span className="text-meta leading-5 text-muted-foreground">{subExplain(d.gp, d.sub)}</span>
      <PrepScene ds={ds} />
    </div>
  )
}

export function NextButtons({ graded, selfLabel, onNext, extra }: { graded: Graded; selfLabel: string; onNext: (self: boolean) => void; extra?: ReactNode }) {
  const wrong = graded.res === 'near' || graded.res === 'miss'
  // 「확인」을 두 번 누르면 같은 자리에 온 「내 답도 맞아요」가 눌려, 틀린 답이 맞은 것으로 남았다 (12/28).
  // 단추가 바뀐 자리는 0.3초 동안 받지 않는다 (SpeakScreen 과 같은 공용 규칙)
  const [at] = useState(() => performance.now())
  const go = (self: boolean) => performance.now() - at >= 300 && onNext(self)
  return (
    <div className="flex flex-col gap-2">
      {extra}
      <Button size="lg" onClick={() => go(false)}>
        다음
      </Button>
      {wrong && (
        <Button size="lg" variant="ghost" onClick={() => go(true)}>
          {selfLabel}
        </Button>
      )}
    </div>
  )
}

// 정답 문장 읽기: 원문 그대로 (Duet C3). 토큰을 다시 붙인 글은 쉼표가 빠지고 ’ 가 ' 로 바뀌어 미리 만든 음성 파일을 못 찾고
// 폰 음성으로 읽었다 (DictPlay 의 play 와 같은 까닭). 연어(콜로케이션) 문항만 토큰으로
const answerText = (item: RoundItem) => (item.colloc ? joinToks(item.ans, false) : item.en)

/* ---------------- 끝 화면 ---------------- */

function EndView({ done, startLv, mode, startBand, end, onAgain, onExit, onFocusFix }: { done: Done[]; startLv: number; mode?: Mode; startBand?: number; end: ComposeState; onAgain: () => void; onExit: () => void; onFocusFix: (gp: GP) => void }) {
  const first = done.filter((d) => d.item.kind !== 'again')
  // 빠르게 다시는 시간 한도 안에 맞힌 것만 센다
  const right = first.filter((d) => (d.res === 'ok' || d.res === 'soft' || d.res === 'self') && !(mode === 'fast' && d.over)).length
  const avgSec = first.length ? first.reduce((a, d) => a + d.ms, 0) / first.length / 1000 : 0
  const faster = first.filter((d) => d.item.prevMs && d.ms < d.item.prevMs).length
  const hadPrev = first.filter((d) => d.item.prevMs).length
  const subCount = new Map<string, { gp: GP; sub: string; n: number; pairs: string[] }>()
  // 「…도 맞아요」로 넘긴 문항(self)은 위에서 맞은 수로 세니 틀린 곳에는 안 넣는다 (약점 수 · 통계와 같음)
  for (const d of first) if (d.res !== 'self') for (const x of d.diffs) if (x.hard) {
    const k = `${x.gp}.${x.sub}`
    const was = subCount.get(k)
    // 끝 화면에서는 자리가 안 보이니, 무엇을 무엇으로 고쳤는지 짝을 셋까지 같이 보여 준다 (12/27)
    const pair = x.got && x.want && x.got !== '∅' && x.want !== '∅' ? `${x.got} → ${x.want}` : ''
    const pairs = was?.pairs ?? []
    subCount.set(k, { gp: x.gp, sub: x.sub, n: (was?.n ?? 0) + 1, pairs: pair && !pairs.includes(pair) && pairs.length < 3 ? [...pairs, pair] : pairs })
  }
  const top = [...subCount.values()].sort((a, b) => b.n - a.n)[0]
  const up = !mode && end.lv > startLv
  const down = !mode && end.lv < startLv
  // 듣고 쓰기: 문장 길이 띠가 바뀌었는가 (「짧게 · 길게」로 푼 판은 띠를 안 움직인다)
  const endBand = mode === 'fast' ? end.px?.fast?.band : end.px?.dict?.band
  const longer = mode === 'dict' && startBand !== undefined && endBand !== undefined && endBand > startBand
  const shorter = mode === 'dict' && startBand !== undefined && endBand !== undefined && endBand < startBand
  const tighter = mode === 'fast' && startBand !== undefined && endBand !== undefined && endBand > startBand
  const looser = mode === 'fast' && startBand !== undefined && endBand !== undefined && endBand < startBand
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title={titleOf(mode)} onBack={onExit} />
      <div className="flex flex-1 flex-col gap-5 px-4 pt-6 pb-4 break-keep">
        <RoundEnd
          row
          pic={<SceneArt name={right >= first.length * 0.8 ? 'perfect' : right < first.length * 0.5 ? 'tryagain' : 'done'} className="h-16 w-20 max-w-none shrink-0 rounded-md" />}
          score={right}
          good={right >= first.length * 0.8}
          title={(n) => <>{first.length}문항 중 {n}문항{mode === 'fast' ? '을 시간 안에 맞혔어요' : ' 맞았어요'}</>}
        />
        {up && <SceneArt name={SCENE_STAGEUP} className="self-center" />}
        {up && <p className="rounded-lg bg-success-soft px-4 py-3 text-body">한 단 올랐어요. 다음 판은 L{end.lv} 「{LV_NAME[end.lv as Lv]}」 단계예요.</p>}
        {down && <p className="rounded-lg bg-muted px-4 py-3 text-body">다음 판은 한 단 쉽게 가요. 익숙해지면 다시 올라가요.</p>}
        {longer && <p className="rounded-lg bg-success-soft px-4 py-3 text-body">잘 들었어요. 다음 판은 조금 더 긴 문장이 나와요.</p>}
        {shorter && <p className="rounded-lg bg-muted px-4 py-3 text-body">다음 판은 조금 짧은 문장으로 가요. 익숙해지면 다시 길어져요.</p>}
        {mode === 'fast' && first.length > 0 && (
          <p className="text-body text-muted-foreground tabular-nums">
            한 문장에 평균 {avgSec.toFixed(1)}초{hadPrev > 0 && `, 지난번보다 빨라진 문장 ${faster}개`}
          </p>
        )}
        {tighter && <p className="rounded-lg bg-success-soft px-4 py-3 text-body">빨라졌어요. 다음 판은 시간 한도가 조금 짧아져요.</p>}
        {looser && <p className="rounded-lg bg-muted px-4 py-3 text-body">다음 판은 시간 한도를 조금 넉넉하게 줄게요.</p>}
        {top && (
          <div className="flex flex-col gap-1 rounded-lg border px-4 py-3">
            <span className="text-meta text-muted-foreground">이번 판에서 가장 자주 틀린 곳</span>
            <span className="text-md font-semibold">
              {subName(top.gp, top.sub)}, {top.n}번
            </span>
            {top.pairs.length > 0 && (
              <span lang="en" className="font-word text-body">
                {top.pairs.map((p, i) => (
                  <span key={p} className="inline-block">
                    {p}
                    {i < top.pairs.length - 1 ? <>,&nbsp;</> : ''}
                  </span>
                ))}
              </span>
            )}
            {/* 「이 자리엔 다른 낱말이 와요」는 문장 옆에서만 뜻이 통한다 */}
            {`${top.gp}.${top.sub}` !== 'word.word' && <span className="text-note leading-6 text-muted-foreground">{subExplain(top.gp, top.sub)}</span>}
          </div>
        )}
      </div>
      <EndBar>
        {/* 만들기 판에서 가장 많이 틀린 지점이 고치기로 낼 수 있는 지점이면, 그 지점만 모아 고치기로 이어 간다 */}
        {!mode && top && fixable(top.gp) && (
          <Button size="lg" variant="outline" onClick={() => onFocusFix(top.gp)}>
            {GP_NAME[top.gp]}만 모아 고치기
          </Button>
        )}
        <Button size="lg" onClick={onAgain}>
          한 판 더
        </Button>
        <Button size="lg" variant="ghost" onClick={onExit}>
          나가기
        </Button>
      </EndBar>
    </div>
  )
}
