import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { SceneArt } from '@/components/SceneArt'
import { Lightbulb, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TopBar } from '@/components/TopBar'
import { LeaveSheet, useBackGuard } from '@/components/LeaveSheet'
import { Emoji } from '@/components/Emoji'
import { lines } from '@/components/Lines'
import { db } from '@/db/db'
import type { Word } from '@/data/types'
import { cn } from '@/lib/utils'
import { speaker } from '@/speech/tts'
import { dayKey } from '@/srs/streak'
import { endPunct, joinToks, type GP, type Lexicon } from './tokens'
import { shuffle, type Lv } from './items'
import { gradeChips, type Diff, type Graded, type Res } from './grade'
import { GP_NAME, LV_HOW, LV_NAME, subExplain, subName } from './labels'
import { buildComposeRound, canWrite, composeMinutes, finishComposeRound, patchComposeState, recordAnswer, type BuildResult, type RoundItem } from './round'
import { scoreOf, type ComposeState } from './skill'
import { SlotPlay } from './SlotPlay'
import { WritePlay } from './WritePlay'
import * as T from './tuning'

/*
 * 문장 만들기 (12/11, 문서 10장): 시작 창 → 문항(조각 놓기 L0~L3 · 빈칸 여럿 L4) → 채점 → 끝 화면.
 * 답은 문항마다 KV(composeState · composeLog)에 바로 남는다. 카드·복습 일정은 건드리지 않는다.
 * 화면 글은 해요체, 문장은 왼쪽 정렬.
 */

export interface Answered {
  res: Res | 'self'
  diffs: Diff[]
  ms: number
  hint?: boolean
  typed?: string
}

interface Done extends Answered {
  item: RoundItem
}

export function ComposeScreen({ onExit }: { onExit: () => void }) {
  const [shift, setShift] = useState<-1 | 0 | 1>(0)
  const [built, setBuilt] = useState<BuildResult | null>(null)
  const [phase, setPhase] = useState<'start' | 'play' | 'end'>('start')
  const [queue, setQueue] = useState<RoundItem[]>([])
  const [i, setI] = useState(0)
  const [done, setDone] = useState<Done[]>([])
  const [endState, setEndState] = useState<ComposeState | null>(null)
  const [ask, setAsk] = useState(false)

  const build = (s: -1 | 0 | 1) => {
    setBuilt(null)
    void buildComposeRound(s).then(setBuilt)
  }
  useEffect(() => build(shift), [shift])
  useEffect(() => () => speaker.stop(), [])

  const startLv = built?.state.lv ?? 2
  const leave = () => (phase === 'play' && i > 0 ? setAsk(true) : onExit())
  useBackGuard(leave)

  const finish = async (all: Done[]) => {
    const scores = all.filter((d) => d.item.kind !== 'again' && !d.hint && d.res !== 'self').map((d) => scoreOf(d.res))
    setEndState(await finishComposeRound(scores, !!built?.state.justUp))
    setPhase('end')
  }

  const answer = async (a: Answered) => {
    const item = queue[i]
    await recordAnswer({ item, ...a })
    const all = [...done, { item, ...a }]
    setDone(all)
    let q = queue
    // 틀린 새 문장은 그 판 끝에 한 번 더 (채점은 하되 약점 셈에는 안 넣음, 문서 7.4)
    if ((a.res === 'near' || a.res === 'miss') && item.kind !== 'again') {
      q = [...queue, { ...item, kind: 'again', chips: shuffle(item.chips) }]
      setQueue(q)
    }
    if (i + 1 >= q.length) void finish(all)
    else setI(i + 1)
  }

  if (phase === 'end' && endState) return <EndView done={done} startLv={startLv} end={endState} onAgain={() => restart()} onExit={onExit} />

  function restart() {
    setPhase('start')
    setI(0)
    setDone([])
    setQueue([])
    setEndState(null)
    build(shift)
  }

  if (phase === 'start' || !built?.lex)
    return (
      <StartView
        built={built}
        shift={shift}
        onShift={setShift}
        onWrite={(p) => void patchComposeState(p).then(() => build(shift))}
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
      <TopBar title="문장 만들기" onBack={leave} right={<span className="pr-3 text-sm text-muted-foreground tabular-nums">{Math.min(i + 1, queue.length)} / {queue.length}</span>} />
      {ask && (
        <LeaveSheet
          practice
          summary={`${queue.length}문항 중 ${i}문항을 풀었어요.`}
          note="푼 문항은 이미 남아 있어요."
          onSave={() => {
            setAsk(false)
            void finish(done)
          }}
          onDiscard={onExit}
          onStay={() => setAsk(false)}
        />
      )}
      {item.lv <= 3 ? (
        <ChipPlay key={`${item.key}-${i}`} item={item} lex={built.lex} onDone={answer} />
      ) : item.lv === 4 ? (
        <SlotPlay key={`${item.key}-${i}`} item={item} lex={built.lex} onDone={answer} />
      ) : (
        <WritePlay key={`${item.key}-${i}`} item={item} lex={built.lex} onDone={answer} />
      )}
    </div>
  )
}

/* ---------------- 시작 창 ---------------- */

function StartView({
  built,
  shift,
  onShift,
  onWrite,
  onStart,
  onExit,
}: {
  built: BuildResult | null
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
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="문장 만들기" onBack={onExit} />
      <div className="flex flex-1 flex-col gap-5 px-4 pt-4 pb-4 break-keep">
        <div className="flex items-center gap-3">
          <SceneArt name="compose" className="h-12 w-16 max-w-none shrink-0 rounded-md" />
          <p className="text-[15px] leading-6 text-muted-foreground">{lines('한글 뜻을 보고 영어 문장을 만들어요. 배운 단어가 든 문장만 나와요.')}</p>
        </div>
        {!built ? (
          <p className="text-muted-foreground">문장을 고르는 중…</p>
        ) : built.blocked ? (
          <p className="rounded-lg bg-muted/60 px-4 py-3 text-[15px] leading-6">
            {lines(`단어를 조금 더 익히면 열려요. 뜻 카드가 나흘 넘게 기억된 단어가 ${built.blocked.need}개부터 문장을 낼 수 있어요. 지금은 ${built.blocked.learned}개예요.`)}
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-1 rounded-lg border bg-card px-4 py-3">
              <span className="text-[13px] text-muted-foreground">이번 판</span>
              <span className="text-[17px] font-semibold">
                L{built.lv} {LV_NAME[built.lv]}
                {shift !== 0 && <span className="text-[13px] font-normal text-muted-foreground"> (이번 판만)</span>}
              </span>
              <span className="text-[14px] text-muted-foreground">{LV_HOW[built.lv]}</span>
              {built.focus && !['order', 'word', 'spell'].includes(built.focus) && <span className="text-[14px]">이번 판은 {GP_NAME[built.focus]} 문제를 많이 낼게요.</span>}
              <span className="text-[14px] text-muted-foreground">
                {built.items.length}문항 · 약 {composeMinutes(st!, shift)}분
              </span>
            </div>
            {/* L4 에서 오를 조건이 되면 한 번 묻는다 (문서 6.2). L5 는 저절로 안 오른다 */}
            {st!.askL5 === 'due' && !st!.l5 && (
              <div className="flex flex-col gap-3 rounded-lg bg-success-soft px-4 py-3">
                <p className="text-[15px] leading-6">{lines('빈칸 여럿을 잘 풀고 있어요. 문장 전체를 직접 쓰는 것도 해 볼까요? 타자가 필요해서 두 손으로 푸는 게 편해요.')}</p>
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
                  <span className="text-[15px] font-semibold">직접 쓰기</span>
                  <span className="text-[13px] text-muted-foreground">한글 뜻만 보고 문장 전체를 써요. 켜 두면 판마다 L5 로 나와요.</span>
                </span>
                <span className={cn('relative inline-block h-6 w-10 shrink-0 rounded-full transition-colors', st!.l5 ? 'bg-primary' : 'bg-muted')}>
                  <span className={cn('absolute top-0.5 size-5 rounded-full bg-background transition-all', st!.l5 ? 'left-[18px]' : 'left-0.5')} />
                </span>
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
                  className={cn('rounded-lg border px-2 py-2.5 text-[14px] disabled:opacity-40', shift === v ? 'border-primary bg-primary/10 font-semibold' : 'bg-card')}
                >
                  {label}
                </button>
              ))}
            </div>
            {playedToday >= T.DAILY_ROUNDS && <p className="text-[14px] text-muted-foreground">오늘 {playedToday}판 했어요. 더 해도 괜찮아요.</p>}
            {!built.items.length && <p className="text-[14px] text-muted-foreground">{lines('이 단에서 낼 문장이 아직 없어요. 다른 단을 골라 봐요.')}</p>}
          </>
        )}
      </div>
      <div className="action-bar flex flex-col gap-2">
        <Button size="lg" disabled={!built || !!built.blocked || !built.items.length} onClick={onStart}>
          시작하기
        </Button>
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
  const t0 = useRef(Date.now())
  const need = item.ans.length - item.given
  const byId = useMemo(() => new Map(item.chips.map((c) => [c.id, c])), [item])
  const pool = item.chips.filter((c) => !placed.includes(c.id))

  const giveHint = () => {
    // 맞게 놓인 앞쪽까지만 남기고 다음 정답 조각 하나를 놓는다
    let ok = 0
    while (ok < placed.length && byId.get(placed[ok])!.tok.k === item.ans[item.given + ok].k) ok++
    const keep = placed.slice(0, ok)
    const want = item.ans[item.given + ok]
    const next = want && item.chips.find((c) => !keep.includes(c.id) && !c.trap && c.tok.k === want.k)
    if (next) setPlaced([...keep, next.id])
    setHint(true)
  }
  const check = () => {
    setMs(Date.now() - t0.current)
    setGraded(gradeChips(item, placed, lex))
    navigator.vibrate?.(10)
  }

  return (
    <>
      <div className="card-in flex flex-1 flex-col gap-4 px-4 pt-2 break-keep">
        <ItemHead item={item} />
        {/* 답 줄: 놓은 조각 (누르면 돌아간다) */}
        <div className="flex min-h-14 flex-wrap content-start gap-1.5 rounded-lg border border-dashed px-2 py-2" aria-label="답 줄">
          {item.ans.slice(0, item.given).map((t, k) => (
            <span key={`g${k}`} className="rounded-md px-1.5 py-1.5 font-word text-[17px] text-muted-foreground">
              {t.t}
            </span>
          ))}
          {placed.map((id) => (
            <button
              key={id}
              disabled={!!graded}
              onClick={() => setPlaced(placed.filter((x) => x !== id))}
              className="rounded-md border bg-card px-2.5 py-1.5 font-word text-[17px] active:scale-[0.97]"
            >
              {byId.get(id)!.tok.t}
            </button>
          ))}
          {!placed.length && !item.given && <span className="px-1.5 py-1.5 text-[14px] text-muted-foreground">아래 조각을 순서대로 눌러요</span>}
        </div>
        {graded && <ResultPanel item={item} graded={graded} />}
      </div>
      <div className="action-bar flex flex-col gap-3">
        {!graded ? (
          <>
            {/* 조각 모음: 오른손 엄지가 닿는 아래쪽 */}
            <div className="flex flex-wrap gap-2">
              {pool.map((c) => (
                <button key={c.id} onClick={() => setPlaced([...placed, c.id])} className="rounded-lg border bg-card px-3 py-2.5 font-word text-[18px] shadow-sm active:scale-[0.96]">
                  {c.tok.t}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="lg" className="gap-1.5 px-3" onClick={giveHint} disabled={placed.length >= need && !pool.length}>
                <Lightbulb className="size-4" /> 다음 조각
              </Button>
              <Button size="lg" className="flex-1" disabled={placed.length !== need} onClick={check}>
                확인
              </Button>
            </div>
          </>
        ) : (
          <NextButtons graded={graded} selfLabel="이 순서도 맞아요" onNext={(self) => onDone({ res: self ? 'self' : graded.res, diffs: graded.diffs, ms, hint })} />
        )}
      </div>
    </>
  )
}

/* ---------------- 같이 쓰는 조각 ---------------- */

export function ItemHead({ item }: { item: RoundItem }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] text-muted-foreground">
        {item.colloc ? '덩어리' : `L${item.lv} ${LV_NAME[item.lv]}`}
        {item.kind === 'retry' && ' · 전에 틀린 문장'}
        {item.kind === 'again' && ' · 한 번 더'}
      </span>
      <p className="text-[20px] leading-8 font-medium">{item.ko}</p>
    </div>
  )
}

const RES_TEXT: Record<Res, string> = { ok: '맞았어요', soft: '맞았어요', near: '거의 맞았어요', miss: '다시 볼까요' }

/** 채점 화면: 정답 문장(틀린 자리에 색) · 차이마다 이름과 한 줄 설명 · 발음 · 목표 단어의 연어 */
export function ResultPanel({ item, graded }: { item: RoundItem; graded: Graded }) {
  const [word, setWord] = useState<Word | null>(null)
  useEffect(() => {
    void db.words.get(item.wordId).then((w) => setWord(w ?? null))
    if (graded.res !== 'miss') void speaker.speak(answerText(item), 0.9)
  }, [item, graded])
  const hardAt = new Set(graded.diffs.filter((d) => d.hard && d.ri !== undefined).map((d) => d.ri!))
  const softAt = new Set(graded.diffs.filter((d) => !d.hard && d.ri !== undefined).map((d) => d.ri!))
  const subs = [...new Map(graded.diffs.map((d) => [`${d.gp}.${d.sub}`, d])).values()]
  const good = graded.res === 'ok' || graded.res === 'soft'
  const colls = (word?.collocations ?? []).filter((c) => !item.colloc || c.en.replace(/[[\]]/g, '') !== item.en).slice(0, 2)
  return (
    <div className="card-in flex flex-col gap-3">
      <p className={cn('text-[17px] font-bold', good ? 'text-success' : graded.res === 'near' ? 'text-warning' : 'text-danger')}>
        {RES_TEXT[graded.res]}
        {graded.alt && <span className="ml-1 text-[14px] font-normal text-muted-foreground">(이 순서도 받아 줘요)</span>}
      </p>
      <div className="flex items-start gap-2 rounded-lg bg-card px-3 py-3 ring-1 ring-border">
        <p className="flex-1 font-word text-[18px] leading-8">
          {item.ans.map((t, k) => (
            <span key={k} className={cn(hardAt.has(k) && 'rounded bg-danger-soft px-0.5 text-danger', softAt.has(k) && 'rounded bg-muted px-0.5')}>
              {k === 0 && !item.colloc ? t.t[0].toUpperCase() + t.t.slice(1) : t.t}
              {k === item.ans.length - 1 ? (item.colloc ? '' : endPunct(item.en)) : ' '}
            </span>
          ))}
        </p>
        <Button variant="ghost" size="icon" aria-label="정답 문장 듣기" onClick={() => void speaker.speak(answerText(item), 0.9)}>
          <Volume2 className="size-5" />
        </Button>
      </div>
      {subs.length > 0 && (
        <div className="flex flex-col gap-2">
          {subs.map((d) => (
            <DiffLine key={`${d.gp}.${d.sub}`} d={d} />
          ))}
        </div>
      )}
      {colls.length > 0 && (
        <div className="flex flex-col gap-1 rounded-lg bg-muted/50 px-3 py-2.5">
          <span className="text-[12px] text-muted-foreground">{word?.lemma} 와 자주 붙는 말</span>
          {colls.map((c) => (
            <span key={c.en} className="text-[15px]">
              <span className="font-word">{c.en.replace(/[[\]]/g, '')}</span> <span className="text-muted-foreground">{c.ko}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function DiffLine({ d }: { d: Diff }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg border px-3 py-2">
      <span className={cn('text-[14px] font-semibold', d.hard ? 'text-danger' : 'text-muted-foreground')}>
        {subName(d.gp, d.sub)}
        {(d.want || d.got) && (
          <span className="ml-1.5 font-word font-normal text-foreground/80">
            {d.got ? <s className="opacity-70">{d.got === '∅' ? '(없음)' : d.got}</s> : null}
            {d.got && d.want ? ' → ' : ''}
            {d.want ? (d.want === '∅' ? '(없음)' : d.want) : d.got ? ' → (없음)' : ''}
          </span>
        )}
      </span>
      <span className="text-[13px] leading-5 text-muted-foreground">{subExplain(d.gp, d.sub)}</span>
    </div>
  )
}

export function NextButtons({ graded, selfLabel, onNext, extra }: { graded: Graded; selfLabel: string; onNext: (self: boolean) => void; extra?: ReactNode }) {
  const wrong = graded.res === 'near' || graded.res === 'miss'
  return (
    <div className="flex flex-col gap-2">
      {extra}
      <Button size="lg" onClick={() => onNext(false)}>
        다음
      </Button>
      {wrong && (
        <Button size="lg" variant="ghost" onClick={() => onNext(true)}>
          {selfLabel}
        </Button>
      )}
    </div>
  )
}

const answerText = (item: RoundItem) => joinToks(item.ans, !item.colloc) + (item.colloc ? '' : endPunct(item.en))

/* ---------------- 끝 화면 ---------------- */

function EndView({ done, startLv, end, onAgain, onExit }: { done: Done[]; startLv: number; end: ComposeState; onAgain: () => void; onExit: () => void }) {
  const first = done.filter((d) => d.item.kind !== 'again')
  const right = first.filter((d) => d.res === 'ok' || d.res === 'soft' || d.res === 'self').length
  const subCount = new Map<string, { gp: GP; sub: string; n: number }>()
  for (const d of first) for (const x of d.diffs) if (x.hard) {
    const k = `${x.gp}.${x.sub}`
    subCount.set(k, { gp: x.gp, sub: x.sub, n: (subCount.get(k)?.n ?? 0) + 1 })
  }
  const top = [...subCount.values()].sort((a, b) => b.n - a.n)[0]
  const up = end.lv > startLv
  const down = end.lv < startLv
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="문장 만들기" onBack={onExit} />
      <div className="flex flex-1 flex-col gap-5 px-4 pt-6 pb-4 break-keep">
        <div className="flex items-center gap-3">
          <Emoji name={right >= first.length * 0.8 ? 'trophy' : 'memo'} className="size-16" />
          <p className="text-2xl font-bold">
            {first.length}문항 중 {right}문항 맞았어요
          </p>
        </div>
        {up && <SceneArt name="levelup" className="self-center" />}
        {up && <p className="rounded-lg bg-success-soft px-4 py-3 text-[15px]">한 단 올랐어요. 다음 판은 L{end.lv} {LV_NAME[end.lv as Lv]}예요.</p>}
        {down && <p className="rounded-lg bg-muted px-4 py-3 text-[15px]">다음 판은 한 단 쉽게 가요. 익숙해지면 다시 올라가요.</p>}
        {top && (
          <div className="flex flex-col gap-1 rounded-lg border px-4 py-3">
            <span className="text-[13px] text-muted-foreground">이번 판에서 가장 자주 틀린 곳</span>
            <span className="text-[16px] font-semibold">
              {subName(top.gp, top.sub)} · {top.n}번
            </span>
            <span className="text-[14px] leading-6 text-muted-foreground">{subExplain(top.gp, top.sub)}</span>
          </div>
        )}
      </div>
      <div className="action-bar flex flex-col gap-2">
        <Button size="lg" onClick={onAgain}>
          한 판 더
        </Button>
        <Button size="lg" variant="ghost" onClick={onExit}>
          나가기
        </Button>
      </div>
    </div>
  )
}
