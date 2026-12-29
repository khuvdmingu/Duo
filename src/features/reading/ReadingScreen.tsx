import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { recordNewWord } from '@/srs/streak'
import { Burst, Count, Hero, useBeat, useCue } from '@/components/beat/Beat'
import { cues, HERO_HIT } from '@/components/beat/cue'
import { Sheet } from '@/components/ui/sheet'
import { readingArt } from '@/data/readingArt'
import { Check, ChevronDown, ChevronRight, Lightbulb, Pause, Volume2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { TopBar } from '@/components/TopBar'
import { Emoji } from '@/components/Emoji'
import { lines } from '@/components/Lines'
import { Confetti } from '@/components/Confetti'
import { KiwiStage } from '@/components/KiwiStage'
import { db, getKV, setKV } from '@/db/db'
import { READINGS, plainText, type Choice, type ReadSentence, type Reading } from '@/data/readings'
import type { Word } from '@/data/types'
import { cn, plainDots } from '@/lib/utils'
import { sfx } from '@/lib/sfx'
import { speaker } from '@/speech/tts'
import { voiceText } from '@/speech/voiceFix'
import { introduceWord } from '@/srs/session'
import { KNOW_LABEL, knowState } from '@/srs/progress'
import { PosTag } from '@/features/study/WordDetail'
import { fitWord } from '@/lib/fitWord'

/*
 * 재미있는 지문 읽기
 * 1. 목록: 한 줄 미끼(hook)로 고른다
 * 2. 읽기: 문장을 누르면 끊어 읽기 → 해석 → 구문 팁. 밑줄 단어를 누르면 단어장 뜻, 「외울게요」로 담기
 * 3. 문제: DET Interactive Reading 형식 — 빈칸 글자 채우기, 요지 고르기, 제목 고르기
 */
type Done = Record<string, { at: number; score: number; total: number }>

export async function readingProgress(): Promise<Done> {
  return getKV<Done>('readings', {})
}

/** 아직 안 읽은 지문 중 첫째 (다 읽었으면 가장 오래전에 읽은 것) */
export function nextReading(done: Done): Reading {
  return READINGS.find((r) => !done[r.id]) ?? [...READINGS].sort((a, b) => done[a.id].at - done[b.id].at)[0]
}

export function ReadingScreen({ onExit, startId }: { onExit: () => void; startId?: string }) {
  const [done, setDone] = useState<Done>({})
  const [open, setOpen] = useState<string | null>(startId ?? null)
  const [mode, setMode] = useState<'read' | 'quiz'>('read')
  // 지문과 문제는 맨 위에서 열고, 목록으로 돌아오면 보던 자리로 (12/28: 목록을 내린 만큼 글의 끝부터 보였고, 돌아오면 목록이 맨 위였다)
  const listY = useRef(0)
  useLayoutEffect(() => {
    window.scrollTo(0, open === null ? listY.current : 0)
  }, [open, mode])
  // 거르기 (12/7): 수준·주제는 여러 개 같이 고르기, 안 읽은 것만
  const [lvSel, setLvSel] = useState<Set<string>>(new Set())
  const [topicSel, setTopicSel] = useState<Set<string>>(new Set())
  const [unreadOnly, setUnreadOnly] = useState(false)
  const levelsIn = useMemo(() => [...new Set(READINGS.map((x) => x.level))].sort(), [])
  const topicsIn = useMemo(() => [...new Set(READINGS.map((x) => x.topic))], [])
  const toggleIn = (set: Set<string>, v: string) => {
    const n = new Set(set)
    if (n.has(v)) n.delete(v)
    else n.add(v)
    return n
  }
  const shown = READINGS.filter((x) => (!lvSel.size || lvSel.has(x.level)) && (!topicSel.size || topicSel.has(x.topic)) && (!unreadOnly || !done[x.id]))

  useEffect(() => {
    void readingProgress().then(setDone)
  }, [])

  const r = READINGS.find((x) => x.id === open)
  if (r && mode === 'quiz')
    return (
      <Quiz
        r={r}
        onBack={() => setMode('read')}
        onFinish={async (score, total) => {
          const next = { ...done, [r.id]: { at: Date.now(), score, total } }
          await setKV('readings', next)
          setDone(next)
        }}
        onList={() => {
          setMode('read')
          setOpen(null)
        }}
      />
    )
  if (r) return <Reader r={r} onBack={() => setOpen(null)} onQuiz={() => setMode('quiz')} />

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="재미있는 지문" onBack={onExit} />
      <div className="flex flex-col gap-3 px-4 pt-2 pb-8">
        <p className="text-meta leading-5 text-muted-foreground">
          {lines('신기하지만 사실인 이야기예요. 문장을 누르면 끊어 읽기와 해석이 나와요. 다 읽으면 DET 형식 문제를 세 개 풀어요.')}
        </p>
        {/* 수준·주제로 거르기 (여러 개 같이 고를 수 있어요) */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {levelsIn.map((lv) => (
              <button
                key={lv}
                onClick={() => setLvSel(toggleIn(lvSel, lv))}
                className={cn('tap-44 h-9 rounded-full border px-4 text-sm', lvSel.has(lv) ? 'border-primary bg-secondary font-semibold text-secondary-foreground' : 'text-muted-foreground')}
              >
                {lv} <span className="font-normal tabular-nums">{READINGS.filter((x) => x.level === lv).length}</span>
              </button>
            ))}
            <button
              onClick={() => setUnreadOnly(!unreadOnly)}
              className={cn('tap-44 h-9 rounded-full border px-4 text-sm', unreadOnly ? 'border-primary bg-secondary font-semibold text-secondary-foreground' : 'text-muted-foreground')}
            >
              안 읽은 것만
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {topicsIn.map((t) => (
              <button
                key={t}
                onClick={() => setTopicSel(toggleIn(topicSel, t))}
                className={cn('tap-44 h-9 rounded-full border px-3 text-meta', topicSel.has(t) ? 'border-primary bg-secondary font-semibold text-secondary-foreground' : 'text-muted-foreground')}
              >
                {t}
              </button>
            ))}
          </div>
          {(lvSel.size > 0 || topicSel.size > 0 || unreadOnly) && <p className="text-cap text-muted-foreground">{shown.length}개 보여요</p>}
        </div>
        <ul className="flex flex-col gap-2">
          {shown.length === 0 && <li className="py-8 text-center text-sm text-muted-foreground">고른 조건에 맞는 지문이 없어요.</li>}
          {shown.map((x) => {
            const d = done[x.id]
            const art = readingArt(x.id)
            return (
              <li key={x.id}>
                <button onClick={() => { listY.current = window.scrollY; setOpen(x.id) }} className="flex w-full flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-3 text-left active:scale-[0.99]">
                  {/* 12/12 지문 머리 그림 (작게). 그림은 글자를 키워도 그대로 두고, 글 칸이 좁아지면 글이 그림 아래로 내려간다 (12/28: 낱말이 가운데에서 끊겼다) */}
                  {art && <img src={art} alt="" loading="lazy" className="h-[48px] w-[64px] shrink-0 self-start rounded-md object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />}
                  <span className="flex min-w-0 flex-1 basis-32 flex-col gap-1 [overflow-wrap:anywhere]">
                    <span className="flex flex-wrap items-center gap-2 text-cap text-muted-foreground">
                      <span className="rounded-full border px-2 py-0.5 font-semibold">{x.level}</span>
                      {x.topic}
                      {d && (
                        <span className="flex items-center gap-1 text-success">
                          <Check className="size-3.5" /> {d.score}/{d.total}
                        </span>
                      )}
                    </span>
                    <span className="text-body font-semibold break-keep">{x.ko}</span>
                    <span className="text-meta leading-5 text-muted-foreground break-keep">{x.hook}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

/** [모양|기본형] 을 밑줄 단어로, 나머지는 글자로 */
function Marked({ en, onWord }: { en: string; onWord: (lemma: string) => void }) {
  const parts = en.split(/(\[[^\]]+\])/g)
  return (
    <>
      {parts.map((p, i) => {
        const m = p.match(/^\[([^\]|]+)(?:\|([^\]]+))?\]$/)
        if (!m) return <span key={i}>{p}</span>
        const lemma = (m[2] ?? m[1]).toLowerCase()
        return (
          <span
            key={i}
            role="button"
            // 키보드·스위치로도 닿게 (Duet A1)
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return
              e.preventDefault()
              e.stopPropagation()
              onWord(lemma)
            }}
            onClick={(e) => {
              e.stopPropagation()
              onWord(lemma)
            }}
            className="cursor-pointer font-semibold text-primary underline decoration-primary/50 decoration-dotted underline-offset-4"
          >
            {m[1]}
          </span>
        )
      })}
    </>
  )
}

function Reader({ r, onBack, onQuiz }: { r: Reading; onBack: () => void; onQuiz: () => void }) {
  const [openIdx, setOpenIdx] = useState<Set<number>>(new Set())
  const [peek, setPeek] = useState<string | null>(null)
  const [reading, setReading] = useState<number | null>(null)
  const run = useRef(0)

  useEffect(() => () => {
    run.current++
    speaker.stop()
  }, [])

  // 「듣기」(전체 읽기) 중에 한 문장·낱말을 따로 들으면 전체 읽기를 멈춘다 (Duet R1: 따로 누른 소리가 끊기고 다음 문장으로 건너뛰었다)
  const haltReadAll = () => {
    if (reading === null) return
    run.current++
    setReading(null)
  }

  // 문단으로 묶기
  const paras = useMemo(() => {
    const out: { s: ReadSentence; i: number }[][] = []
    r.sentences.forEach((s, i) => {
      if (i === 0 || s.br) out.push([])
      out[out.length - 1].push({ s, i })
    })
    return out
  }, [r])

  async function readAll() {
    if (reading !== null) {
      run.current++
      speaker.stop()
      setReading(null)
      return
    }
    const me = ++run.current
    for (let i = 0; i < r.sentences.length; i++) {
      if (run.current !== me) return
      setReading(i)
      await speaker.speak(plainText(r.sentences[i].en), 0.9)
      await new Promise((x) => setTimeout(x, 350))
    }
    if (run.current === me) setReading(null)
  }

  const toggle = (i: number) =>
    setOpenIdx((s) => {
      const n = new Set(s)
      if (n.has(i)) n.delete(i)
      else n.add(i)
      return n
    })

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title={r.ko} onBack={onBack} />
      <div className="flex flex-col gap-4 px-4 pt-2 pb-8 break-keep">
        <header className="flex flex-col gap-1">
          {readingArt(r.id) && (
            <img src={readingArt(r.id)} alt="" className="mb-2 aspect-[16/9] w-full rounded-lg object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />
          )}
          <span className="text-cap font-semibold text-muted-foreground">
            {r.level}, {r.topic}
          </span>
          <h2 lang="en" className="font-word text-2xl leading-8 font-bold">{r.title}</h2>
          <p className="text-meta text-muted-foreground">{lines('문장을 누르면 끊어 읽기와 해석이 나와요. 밑줄 단어를 누르면 뜻이 나와요.')}</p>
        </header>
        {paras.map((p, k) => (
          <section key={k} className="flex flex-col gap-1">
            {p.map(({ s, i }) => {
              const isOpen = openIdx.has(i)
              return (
                <div key={i} className={cn('rounded-lg transition-colors', isOpen ? 'bg-card ring-1 ring-border' : reading === i && 'bg-secondary/60')}>
                  {/* 문장 어디를 눌러도 펼쳐진다. 화면 읽기와 키보드는 끝의 단추로 (12/28 Duet A1: 단추 안에 낱말 단추가 겹쳐 하나로 읽혔다) */}
                  <p lang="en" onClick={() => toggle(i)} className="cursor-pointer px-3 py-2 font-word text-lead leading-7">
                    <Marked en={s.en} onWord={(l) => { haltReadAll(); setPeek(l) }} />
                    <button
                      lang="ko"
                      aria-label={`${i + 1}번째 문장 해석`}
                      aria-expanded={isOpen}
                      onClick={(e) => {
                        e.stopPropagation()
                        toggle(i)
                      }}
                      className="ml-1 inline align-baseline"
                    >
                      <ChevronDown className={cn('inline size-4 text-muted-foreground transition-transform', isOpen && 'rotate-180')} />
                    </button>
                  </p>
                  {isOpen && (
                    <div className="card-in flex flex-col gap-3 px-3 pb-3">
                      <div className="flex flex-col gap-1.5">
                        <span className="text-cap font-semibold text-muted-foreground">끊어 읽기</span>
                        {s.chunks.map(([en, ko], j) => (
                          <div key={j} className="flex flex-col rounded-md bg-muted/60 px-3 py-1.5">
                            <span lang="en" className="font-word text-note leading-5">{en}</span>
                            <span className="text-meta leading-5 text-primary">→ {ko}</span>
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-cap font-semibold text-muted-foreground">자연스럽게</span>
                        <p className="text-body leading-6">{s.ko}</p>
                      </div>
                      {s.tip && (
                        <p className="flex gap-2 rounded-md bg-warning/10 px-3 py-2 text-meta leading-5">
                          <Emoji name="light-bulb" className="mt-0.5 size-4" />
                          <span>{s.tip}</span>
                        </p>
                      )}
                      <button className="tap-44 flex items-center gap-1 self-start text-meta font-semibold text-muted-foreground" onClick={() => { haltReadAll(); void speaker.speak(plainText(s.en), 0.85) }}>
                        <Volume2 className="size-4" /> 이 문장 듣기
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </section>
        ))}
      </div>
      <div className="action-bar">
        <div className="flex gap-3">
          <Button size="lg" variant="outline" className="shrink-0 gap-1 pr-5 pl-4" onClick={() => void readAll()} aria-label={reading !== null ? '읽어 주기 멈춤' : '처음부터 읽어 주기'}>
            {reading !== null ? <Pause /> : <Emoji name="headphone" className="size-6" />} {reading !== null ? '멈춤' : '듣기'}
          </Button>
          <Button size="lg" className="flex-1" onClick={onQuiz}>
            다 읽었어요, 문제 풀기
          </Button>
        </div>
      </div>
      {peek && <WordPeek lemma={peek} gloss={r.gloss[peek]} onClose={() => setPeek(null)} />}
    </div>
  )
}

/** 밑줄 단어: 이 글 속 뜻(gloss)을 먼저, 단어장에 있으면 상태와 「외울게요」 */
function WordPeek({ lemma, gloss, onClose }: { lemma: string; gloss?: string; onClose: () => void }) {
  const [w, setW] = useState<Word | null | undefined>(undefined)
  const [state, setState] = useState<string>('')
  const [gPos, gKo] = gloss ? [gloss.slice(0, gloss.indexOf(':')), gloss.slice(gloss.indexOf(':') + 1)] : ['', '']
  useEffect(() => {
    void (async () => {
      // 이 글에서 쓰인 품사의 단어를 먼저 (produce 는 명사 「농산물」이 아니라 동사 「생산하다」)
      const ws = await db.words.where('lemma').equals(lemma).toArray()
      const pick = ws.find((x) => x.pos === gPos) ?? ws.find((x) => x.ko && x.source === 'oxford') ?? ws.find((x) => x.ko) ?? null
      setW(pick)
      if (pick) {
        const card = await db.cards.get(`${pick.id}|meaning`)
        setState(KNOW_LABEL[knowState(pick, card)])
      }
    })()
  }, [lemma])

  const learning = useRef(false)
  async function learn() {
    if (!w || learning.current) return
    learning.current = true
    // 단어장에 아직 뜻이 없으면 이 글 속 뜻으로 채워서 담는다
    try {
      if (!w.ko && gKo) await db.words.update(w.id, { ko: gKo })
      await introduceWord({ ...w, ko: w.ko || gKo }, { via: 'reading' })
      await recordNewWord() // 다른 「외울게요」와 같이 오늘 새 단어로 센다 (12/28)
    } catch (e) {
      // 다시 누를 수 있게 푼다 (12/28: 한 번 실패하면 안내도 없이 단추가 멈췄다)
      console.warn('단어 담기 실패', e)
      learning.current = false
      setState('담지 못했어요. 저장 공간을 확인하고 다시 눌러 주세요')
      return
    }
    sfx.correct()
    setState('담았어요, 다음 학습에서 복습해요')
    setW({ ...w, status: 'learning' })
  }

  return (
    <Sheet label={`${lemma} 뜻`} onClose={onClose} className="sheet-in flex w-full max-w-[440px] flex-col gap-3 rounded-t-sheet border-t bg-card px-5 pt-6 pb-sheet">
        <div className="flex items-center gap-2">
          <span lang="en" className="font-word text-3xl font-bold" style={fitWord(lemma, 30, 160)}>{lemma}</span>
          {gPos && <PosTag pos={gPos} />}
          {w?.level && <span className="rounded-full border px-2 py-0.5 text-cap font-semibold text-muted-foreground">{w.level}</span>}
          <button aria-label="발음 듣기" className="ml-auto grid size-12 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-muted" onClick={() => void speaker.speak(w && (!gPos || w.pos === gPos) ? voiceText(w) : lemma)}>
            <Volume2 className="size-5" />
          </button>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-cap font-semibold text-muted-foreground">이 글에서</span>
          <p className="text-lg font-semibold break-keep">{gKo || w?.ko || '—'}</p>
        </div>
        {w && w.ko && w.ko !== gKo && (
          <p className="text-meta text-muted-foreground break-keep">
            단어장 대표 뜻: {plainDots(w.ko)}
            {w.moreSenses?.length ? `, ${w.moreSenses.map((m) => plainDots(m.ko)).join(', ')}` : ''}
          </p>
        )}
        {w === null && <p className="text-meta text-muted-foreground">{lines('목표 단어장(Oxford 5000) 밖의 단어예요. 뜻만 알고 넘어가도 돼요.')}</p>}
        {state && <p className="text-meta text-muted-foreground">지금 상태: {state}</p>}
        <div className="mt-1 flex gap-2">
          <Button size="lg" variant="outline" className="flex-1" onClick={onClose}>
            닫기
          </Button>
          {w && w.status === 'new' && (
            <Button size="lg" className="flex-1" onClick={() => void learn()}>
              외울게요
            </Button>
          )}
        </div>
    </Sheet>
  )
}

/* ---------------- 문제 ---------------- */

interface Blank {
  keep: string
  miss: string
}
type Piece = string | Blank

/** DET 「Complete the Words」: 둘째 단어부터 한 단어 걸러 뒤쪽 글자를 지운다 (최대 10개) */
function makeCTest(text: string): Piece[] {
  const out: Piece[] = []
  let n = 0
  let blanks = 0
  for (const tok of text.split(/(\s+)/)) {
    const m = tok.match(/^([^A-Za-z]*)([A-Za-z]+)([^A-Za-z]*)$/)
    if (!m) {
      out.push(tok)
      continue
    }
    n++
    const [, pre, core, post] = m
    if (n % 2 === 0 && core.length >= 2 && blanks < 10) {
      const k = Math.max(1, Math.floor(core.length / 2))
      out.push(pre, { keep: core.slice(0, k), miss: core.slice(k) }, post)
      blanks++
    } else out.push(tok)
  }
  return out
}

/** 결과 화면의 차례 (12/27): 그림이 내려앉는 순간에 점수가 올라가고, 다 맞혔으면 조각과 꽃가루가 그때 터진다 */
const BEAT = cues([['hero', 120], ['hit', HERO_HIT], ['line', 240]] as const)
function ResultHead({ allRight }: { allRight: boolean }) {
  const hit = useCue(BEAT.hit, useBeat())
  return allRight && hit ? <Confetti /> : null
}

function Quiz({ r, onBack, onFinish, onList }: { r: Reading; onBack: () => void; onFinish: (score: number, total: number) => Promise<void>; onList: () => void }) {
  const beat = useBeat()
  const pieces = useMemo(() => makeCTest(r.quiz.ctest.map((i) => plainText(r.sentences[i].en)).join(' ')), [r])
  const blanks = pieces.filter((p): p is Blank => typeof p !== 'string')
  const [step, setStep] = useState(0)
  const [typed, setTyped] = useState<string[]>(() => blanks.map(() => ''))
  const [checked, setChecked] = useState(false)
  const [picks, setPicks] = useState<(number | null)[]>([null, null])
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  // 힌트: 지금 칸(없으면 아직 못 채운 첫 칸)에 맞는 글자를 한 글자 더
  const [focused, setFocused] = useState(0)
  const [hints, setHints] = useState(0)
  const rightPrefix = (v: string, miss: string) => {
    let k = 0
    while (k < v.length && k < miss.length && v[k].toLowerCase() === miss[k].toLowerCase()) k++
    return k
  }
  function hint() {
    const done = (i: number) => rightPrefix(typed[i], blanks[i].miss) === blanks[i].miss.length
    const bi = focused < blanks.length && !done(focused) ? focused : blanks.findIndex((_, i) => !done(i))
    if (bi < 0) return
    const miss = blanks[bi].miss
    const v = miss.slice(0, rightPrefix(typed[bi], miss) + 1)
    setTyped((t) => t.map((x, j) => (j === bi ? v : x)))
    setHints((h) => h + 1)
    // 다 채웠으면 다음 칸으로. 마지막 칸이면 그대로 둔다 (다음 힌트는 아직 못 채운 첫 칸으로 간다)
    const to = v.length >= miss.length ? Math.min(bi + 1, blanks.length - 1) : bi
    inputs.current[to]?.focus()
    setFocused(to)
  }
  const okBlank = (b: Blank, i: number) => typed[i].trim().toLowerCase() === b.miss.toLowerCase()
  const cScore = blanks.filter(okBlank).length
  const total = blanks.length + 2
  const score = cScore + (picks[0] === r.quiz.idea.answer ? 1 : 0) + (picks[1] === r.quiz.title.answer ? 1 : 0)
  const allRight = score === total

  function checkC() {
    setChecked(true)
    if (cScore === blanks.length) sfx.combo(blanks.length)
    else if (cScore >= blanks.length / 2) sfx.correct()
    else sfx.wrong()
  }

  async function pick(q: 0 | 1, k: number, c: Choice) {
    if (picks[q] !== null) return
    const next = [...picks]
    next[q] = k
    setPicks(next)
    if (k === c.answer) sfx.correct()
    else sfx.wrong()
  }

  useEffect(() => {
    if (step === 3) {
      void onFinish(score, total)
      if (allRight) sfx.levelUp()
      else sfx.done()
    }
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  if (step === 3)
    return (
      <div className="flex min-h-full flex-col">
        <ResultHead allRight={allRight} />
        <TopBar title="결과" onBack={onList} />
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center break-keep">
          <div className="relative">
            <Hero on={beat} at={BEAT.hero} className={cn(!beat && 'motion-safe:animate-[pop_600ms_ease-out]')}>
              <Emoji name={allRight ? 'trophy' : 'open-book'} className="size-24" />
            </Hero>
            <Burst on={beat && allRight} at={BEAT.hit} />
          </div>
          <KiwiStage count={allRight ? 2 : 1} mood={allRight ? 'proud' : 'think'} pool={allRight ? 'gladhop' : 'study'} height={72} className="w-full max-w-64" />
          <p className="text-3xl font-bold tabular-nums">
            <Count on={beat} at={BEAT.hit} to={score} ms={Math.min(700, 120 * score)} /> / {total}
          </p>
          <p className={cn('text-body text-muted-foreground', beat && 'bt-rise')} style={beat ? ({ '--at': BEAT.line } as CSSProperties) : undefined}>
            빈칸 {cScore}/{blanks.length}
            {hints > 0 ? `(힌트 ${hints}번)` : ''}, 요지 {picks[0] === r.quiz.idea.answer ? '맞힘' : '아쉬움'}, 제목 {picks[1] === r.quiz.title.answer ? '맞힘' : '아쉬움'}
          </p>
          <p className={cn('text-body', beat && 'bt-rise')} style={beat ? ({ '--at': BEAT.line + 120 } as CSSProperties) : undefined}>{lines(allRight ? '완벽해요! 이야기도 단어도 다 내 것이에요.' : cScore < blanks.length / 2 ? '빈칸은 앞뒤 단어와 문법이 힌트예요. 한 번 더 읽어 볼까요?' : '좋아요, 거의 다 왔어요.')}</p>
        </div>
        <div className="action-bar flex flex-col gap-2">
          <Button size="lg" variant="outline" className="w-full" onClick={onBack}>
            지문 다시 보기
          </Button>
          <Button size="lg" className="w-full" onClick={onList}>
            다른 지문 고르기
          </Button>
        </div>
      </div>
    )

  return (
    <div className="panes flex min-h-full flex-col">
      <TopBar title={['빈칸 글자 채우기', '요지 고르기', '제목 고르기'][step]} onBack={onBack} right={<span className="pr-3 text-sm text-muted-foreground">{step + 1} / 3</span>} />
      <div className="px-4">
        <Progress label={null} value={step / 3} />
      </div>
      <div className="flex flex-1">
      <QuizPassage r={r} hide={step === 0} />
      <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-8">
        {step === 0 && (
          <>
            <p className="text-meta text-muted-foreground">DET처럼 문장의 빠진 글자를 채워 보세요.</p>
            <p lang="en" className="font-word text-lead leading-10">
              {pieces.map((p, i) => {
                if (typeof p === 'string') return <span key={i}>{p}</span>
                const bi = blanks.indexOf(p)
                const ok = checked && okBlank(p, bi)
                const bad = checked && !ok
                return (
                  <span key={i} className="whitespace-nowrap">
                    {p.keep}
                    <input lang="en"
                      ref={(el) => {
                        inputs.current[bi] = el
                      }}
                      value={typed[bi]}
                      readOnly={checked}
                      maxLength={p.miss.length}
                      autoCapitalize="off"
                      autoCorrect="off"
                      autoComplete="off"
                      spellCheck={false}
                      aria-label={`앞 글자 ${p.keep}, 나머지 ${p.miss.length}글자`}
                      onFocus={() => setFocused(bi)}
                      onChange={(e) => {
                        const v = e.target.value.replace(/[^A-Za-z]/g, '')
                        setTyped((t) => t.map((x, j) => (j === bi ? v : x)))
                        if (v.length >= p.miss.length) inputs.current[bi + 1]?.focus()
                      }}
                      style={{ width: `${p.miss.length * 0.72 + 0.6}em` }}
                      className={cn(
                        'mx-0.5 rounded-t-sm rounded-b-none border-b-2 bg-muted/60 px-1 text-center font-word outline-none focus:border-primary',
                        ok && 'border-success bg-success-soft text-success',
                        bad && 'border-danger bg-danger-soft text-danger',
                      )}
                    />
                    {bad && <span className="text-meta text-success">({p.miss})</span>}
                  </span>
                )
              })}
            </p>
            {checked && (
              <p className="text-body font-semibold">
                {cScore}/{blanks.length} 맞혔어요{cScore === blanks.length ? '. 전부 맞혔어요!' : ''}
                {hints > 0 && <span className="text-meta font-normal text-muted-foreground"> (힌트 {hints}번)</span>}
              </p>
            )}
          </>
        )}
        {step > 0 && <ChoiceView c={step === 1 ? r.quiz.idea : r.quiz.title} picked={picks[step - 1]} onPick={(k) => void pick((step - 1) as 0 | 1, k, step === 1 ? r.quiz.idea : r.quiz.title)} />}
      </div>
      <div className="action-bar">
        {step === 0 && !checked ? (
          <div className="flex gap-2">
            {/* 누를 때 입력칸 포커스를 뺏지 않게(키보드가 닫히지 않게) */}
            <Button size="lg" variant="outline" className="shrink-0" onPointerDown={(e) => e.preventDefault()} onClick={hint}>
              <Lightbulb /> 힌트
            </Button>
            <Button size="lg" className="flex-1" onClick={checkC}>
              채점하기
            </Button>
          </div>
        ) : (
          <Button size="lg" className="w-full" disabled={step > 0 && picks[step - 1] === null} onClick={() => setStep(step + 1)}>
            {step === 2 ? '결과 보기' : '다음 문제'}
          </Button>
        )}
      </div>
      </div>
      </div>
    </div>
  )
}

/**
 * 펼친 화면에서 문제 옆에 놓는 지문 (12/24). DET 도 지문과 문제를 나란히 보여 준다. 접으면 CSS 로 숨는다.
 * hide: 빈칸 문제를 푸는 동안은 그 문장을 가린다 (답이 그대로 적혀 있다)
 */
function QuizPassage({ r, hide }: { r: Reading; hide: boolean }) {
  return (
    <aside aria-label="지문" className="pane-side px-4 pt-4 pb-8">
      <h2 lang="en" className="mb-2 font-word text-lg font-semibold">{r.title}</h2>
      {hide && <p className="mb-2 text-meta text-muted-foreground break-keep">빈칸 문제로 나온 문장은 가려 뒀어요.</p>}
      <p lang="en" className="font-word text-body leading-7">
        {r.sentences.map((s, i) => (
          <span key={i}>
            {i > 0 && (s.br ? <span className="block h-3" /> : ' ')}
            {hide && r.quiz.ctest.includes(i) ? <span lang="ko" className="rounded-sm bg-muted px-2 text-meta text-muted-foreground">가린 문장</span> : plainText(s.en)}
          </span>
        ))}
      </p>
    </aside>
  )
}

function ChoiceView({ c, picked, onPick }: { c: Choice; picked: number | null; onPick: (k: number) => void }) {
  return (
    <>
      <p lang="en" className="font-word text-lg font-semibold">{c.q}</p>
      <div className="flex flex-col gap-2">
        {c.options.map((o, k) => {
          const st = picked === null ? '' : k === c.answer ? 'right' : k === picked ? 'wrong' : 'dim'
          return (
            <button lang="en"
              key={o}
              onClick={() => onPick(k)}
              className={cn(
                'flex items-center gap-3 rounded-lg border bg-card px-4 py-3 text-left font-word text-body leading-6',
                st === 'right' && 'border-success bg-success-soft text-success',
                st === 'wrong' && 'border-danger bg-danger-soft text-danger',
                st === 'dim' && 'opacity-50',
              )}
            >
              {st === 'right' ? <Check className="size-5 shrink-0" /> : st === 'wrong' ? <X className="size-5 shrink-0" /> : <span className="w-5 shrink-0 text-center text-sm text-muted-foreground">{k + 1}</span>}
              {o}
            </button>
          )
        })}
      </div>
    </>
  )
}
