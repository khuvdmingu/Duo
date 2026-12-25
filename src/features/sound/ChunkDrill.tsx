import { useEffect, useMemo, useRef, useState } from 'react'
import { Snail, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TopBar } from '@/components/TopBar'
import { cn } from '@/lib/utils'
import { sfx } from '@/lib/sfx'
import { CHUNK_VOICES, patternOf, type Chunk } from './data'
import type { SoundState } from './ladder'
import { playSound, stopSound, wait } from './store'

/*
 * 연음 덩어리 (12/13): 문장을 자연 속도로 듣고, 빈칸을 낱말 조각으로 채운다 (받아쓰기형 — 철자는 원래 단어로, 자판 없이 한 손).
 * 맞힌 뒤 「자연 속도」(이어진 소리) · 「또박또박」(단어 끊어 읽기)을 견주어 듣고, 들리는 모양(피키럽)을 본다.
 * 「천천히」는 같은 연음 소리를 0.75배로 (연음은 그대로 남는다).
 */
const words = (s: string) => s.toLowerCase().split(' ')

function shuffle<T>(a: T[]): T[] {
  const x = [...a]
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[x[i], x[j]] = [x[j], x[i]]
  }
  return x
}

export function ChunkDrill({
  items,
  state,
  onState,
  onDone,
  onExit,
}: {
  items: Chunk[]
  state: SoundState
  onState: (s: SoundState) => void
  onDone: (answers: boolean[]) => void
  onExit: () => void
}) {
  const [i, setI] = useState(0)
  const [fill, setFill] = useState<number[]>([])
  const [answers, setAnswers] = useState<boolean[]>([])
  const [done, setDone] = useState<boolean | null>(null)
  const c = items[i]
  const voice = CHUNK_VOICES[i % CHUNK_VOICES.length]
  const target = useMemo(() => (c ? words(c.chunk) : []), [c])
  const tiles = useMemo(() => (c ? shuffle([...target, ...c.decoys.map((d) => d.toLowerCase())]) : []), [c, target])
  const pat = c ? patternOf(c.p) : undefined

  const sentence = (rate = 1) => void playSound(voice, 'n', c.sentence, rate)
  useEffect(() => {
    if (!c) return
    const id = setTimeout(() => sentence(), 300)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])
  // 새 단추가 뜬 뒤 0.3초 안의 누름은 무시 (마지막 조각을 두 번 누르면 「다음」으로 넘어가던 것, 12/14 S1)
  const shownAt = useRef(0)
  // 맞힌 뒤 이어 틀기: 다음으로 넘어가면 멈춘다
  const seq = useRef(0)
  // 화면을 나가면 소리·이어 틀기 모두 멈춤
  useEffect(
    () => () => {
      seq.current++
      stopSound()
    },
    [],
  )

  if (!c) return null
  const at = c.sentence.toLowerCase().indexOf(c.chunk.toLowerCase())
  const before = c.sentence.slice(0, at)
  const after = c.sentence.slice(at + c.chunk.length)
  const shown = c.sentence.slice(at, at + c.chunk.length)

  /** 직접 다시 듣기: 이어 트는 중이면 그건 그만둔다 (누른 소리를 끊고 다음 소리가 나왔다) */
  const replay = (kind: 'n' | 'c' | 's', rate = 1) => {
    seq.current++
    if (kind === 'n') sentence(rate)
    else void playSound(voice, kind, c.chunk)
  }

  const tap = (k: number) => {
    if (done !== null || fill.includes(k) || Date.now() - shownAt.current < 300) return
    const f = [...fill, k]
    setFill(f)
    if (f.length < target.length) return
    const right = f.every((t, j) => tiles[t] === target[j])
    setDone(right)
    shownAt.current = Date.now()
    setAnswers((a) => [...a, right])
    const prev = state.chunks[c.id] ?? { n: 0, ok: 0, last: 0 }
    onState({ ...state, chunks: { ...state.chunks, [c.id]: { n: prev.n + 1, ok: prev.ok + (right ? 1 : 0), last: Date.now() } } })
    if (right) sfx.correct()
    else sfx.wrong()
    // 이어진 소리 → 또박또박 차례로 견주어 듣기
    const my = ++seq.current
    void (async () => {
      await wait(500)
      if (seq.current !== my) return
      await playSound(voice, 'c', c.chunk)
      await wait(400)
      if (seq.current !== my) return
      await playSound(voice, 's', c.chunk)
    })()
  }

  const next = () => {
    if (Date.now() - shownAt.current < 300) return
    shownAt.current = Date.now()
    seq.current++
    stopSound()
    setFill([])
    setDone(null)
    if (i + 1 >= items.length) onDone(answers)
    else setI(i + 1)
  }

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="연음 덩어리" onBack={() => (answers.length ? onDone(answers) : onExit())} right={<span className="pr-3 text-sm text-muted-foreground tabular-nums">{i + 1} / {items.length}</span>} />
      <div key={i} className="card-in flex flex-1 flex-col gap-4 px-4 pt-2 break-keep">
        <div className="flex flex-col gap-1">
          <span className="text-meta text-muted-foreground">{pat?.label}</span>
          <p className="text-body text-muted-foreground">들린 말을 원래 단어로 채워요</p>
        </div>
        {/* 문장: 덩어리 자리는 빈칸, 누른 조각이 차례로 들어간다 (빈칸 누르면 빼기) */}
        <p lang="en" className="font-word text-title2 leading-[1.9]">
          {before}
          {done !== null ? (
            <span className={cn('rounded-md px-1 font-semibold', done ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger')}>{shown}</span>
          ) : (
            target.map((_, j) => (
              <button
                key={j}
                onClick={() => fill[j] !== undefined && setFill(fill.slice(0, j))}
                className={cn('mx-0.5 inline-block min-w-12 border-b-2 px-1 text-center leading-8', fill[j] !== undefined ? 'border-primary text-primary' : 'border-muted-foreground/50 text-transparent')}
              >
                {fill[j] !== undefined ? tiles[fill[j]] : <>&nbsp;<span className="sr-only">{j + 1}번 빈칸</span></>}
              </button>
            ))
          )}
          {after}
        </p>
        <div className="flex gap-2">
          <button onClick={() => replay('n')} className="flex min-h-11 items-center gap-1.5 rounded-full py-2 pr-4 pl-3 text-body font-semibold text-primary active:bg-primary/10">
            <Volume2 className="size-5" /> 다시 듣기
          </button>
          <button onClick={() => replay('n', 0.75)} className="flex min-h-11 items-center gap-1.5 rounded-full py-2 pr-4 pl-3 text-body font-semibold text-muted-foreground active:bg-muted">
            <Snail className="size-5" /> 천천히
          </button>
        </div>
        {done !== null && (
          <div className="card-in flex flex-col gap-3">
            {!done && (
              <p className="text-body text-danger">
                고른 말: <span lang="en" className="font-word">{fill.map((t) => tiles[t]).join(' ')}</span>
              </p>
            )}
            <p className="text-lead leading-7">
              <span lang="en" className="font-word font-semibold">{c.chunk}</span>
              <span className="text-muted-foreground"> → 「{c.sounds}」처럼 들려요</span>
            </p>
            <p className="text-body leading-6 text-foreground/85">{pat?.tip}</p>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => replay('c')} className="flex min-h-11 items-center gap-1.5 rounded-full bg-muted/60 py-2 pr-4 pl-3 text-body font-semibold active:bg-muted">
                <Volume2 className="size-4 text-muted-foreground" /> 자연 속도
              </button>
              <button onClick={() => replay('s')} className="flex min-h-11 items-center gap-1.5 rounded-full bg-muted/60 py-2 pr-4 pl-3 text-body font-semibold active:bg-muted">
                <Volume2 className="size-4 text-muted-foreground" /> 또박또박
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="action-bar flex flex-col gap-2">
        {done !== null ? (
          <Button size="lg" onClick={next}>
            {i + 1 >= items.length ? '결과 보기' : '다음'}
          </Button>
        ) : (
          // 낱말 조각: 오른쪽 아래부터 채워 엄지가 닿게
          <div className="flex flex-wrap justify-end gap-2">
            {tiles.map((w, k) => (
              <Button lang="en" key={k} variant="outline" size="lg" disabled={fill.includes(k)} onClick={() => tap(k)} className="h-12 px-4 font-word text-big">
                {w}
              </Button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
