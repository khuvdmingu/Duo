import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Picking } from '@/components/Picking'
import { TopBar } from '@/components/TopBar'
import { SceneArt } from '@/components/SceneArt'
import { EndBar } from '@/components/beat/EndBar'
import { RoundEnd } from '@/components/beat/RoundEnd'
import { cn } from '@/lib/utils'
import { nativeListen, playerPause } from '@/native/listenPlayer'
import { radioPause } from '@/features/radio/radioPlayer'
import { CHUNKS, CONTRASTS, PATTERNS, VOICES, contrastName, contrastOf, type Chunk, type SoundStart } from './data'
import { LEVEL_NAME, accuracy, applyDiagnosis, buildDiagnosis, buildTrials, cstate, planSession, tally, weakness, type Change, type SoundState, type Trial } from './ladder'
import { loadSound, myLemmas, myWordCounts, saveSound } from './store'
import { PairDrill } from './PairDrill'
import { ChunkDrill } from './ChunkDrill'

/*
 * 귀 훈련 (12/13): 소리 짝(여러 목소리로 듣고 고르기) + 연음 덩어리. 라디오로 이해하고, 여기서 구별을 익힌다.
 * 첫 화면: 짝마다 단계·정답률·「이 소리가 든 내 단어」(들리는 단어량), 연음 갈래 여섯. 단추는 아래쪽.
 * 설계: docs/handoff/sound-train.md
 */
type View =
  | { k: 'hub' }
  | { k: 'pairs'; trials: Trial[]; mode: 'practice' | 'diag' }
  | { k: 'diag'; res: Record<string, { ok: number; n: number }> }
  | { k: 'pairsDone'; trials: Trial[]; answers: boolean[]; changes: { key: string; change: Change }[] }
  | { k: 'chunks'; items: Chunk[] }
  | { k: 'chunksDone'; items: Chunk[]; answers: boolean[] }

const KEYS = CONTRASTS.map((c) => c.key)

/** 연음 한 판: 갈래를 고르면 그 갈래 전부, 아니면 갈래마다 하나씩 (덜 맞힌 것부터) */
function pickChunks(s: SoundState, pattern?: string): Chunk[] {
  const score = (c: Chunk) => {
    const r = s.chunks[c.id]
    return r ? r.ok / r.n + r.n * 0.05 : -1 + Math.random() * 0.1
  }
  const sorted = (p: string) => CHUNKS.filter((c) => c.p === p).sort((a, b) => score(a) - score(b))
  return pattern ? sorted(pattern) : PATTERNS.map((p) => sorted(p.key)[0]).filter(Boolean)
}

export function SoundScreen({ onExit, start }: { onExit: () => void; start?: SoundStart }) {
  const [s, setS] = useState<SoundState | null>(null)
  const [lemmas, setLemmas] = useState<string[]>([])
  const [view, setView] = useState<View>({ k: 'hub' })
  // 목록에서 보던 자리를 적어 두었다가 연습에서 돌아오면 되돌린다 (12/28: 맨 아래 줄을 하나 할 때마다 다시 끝까지 내려야 했다)
  const hubY = useRef(0)
  useLayoutEffect(() => {
    if (view.k !== 'hub') return
    window.scrollTo(0, hubY.current)
    const on = () => (hubY.current = window.scrollY)
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [view.k])

  // 라디오와 듣기 모드를 멈춘다: 안드로이드는 화면을 나가도 계속 읽어서 문제 소리와 겹쳤다 (12/28, 말하기 화면과 같음)
  useEffect(() => {
    radioPause()
    if (nativeListen()) void playerPause()
  }, [])

  const [failed, setFailed] = useState(false)
  const load = () => {
    setFailed(false)
    void loadSound().then((st) => {
      setS(st)
      // 라디오 「이 소리 연습하기」에서 왔으면 바로 그 연습으로
      if (start?.kind === 'pairs') {
        const prefer = new Set((start.words ?? []).map((w) => w.toLowerCase()))
        const keys = start.contrasts.filter((k) => contrastOf(k))
        setView({ k: 'pairs', mode: 'practice', trials: buildTrials(st, keys, CONTRASTS, VOICES, { per: keys.length > 1 ? 7 : 14, prefer }) })
      } else if (start?.kind === 'chunks') setView({ k: 'chunks', items: pickChunks(st, start.patterns?.[0]) })
    }, () => setFailed(true))
    void myLemmas().then(setLemmas, () => {})
  }
  useEffect(load, [start]) // eslint-disable-line react-hooks/exhaustive-deps

  const update = (n: SoundState) => {
    setS(n)
    void saveSound(n)
  }
  const hub = () => setView({ k: 'hub' })
  const practice = (st: SoundState) => setView({ k: 'pairs', mode: 'practice', trials: buildTrials(st, planSession(st, KEYS), CONTRASTS, VOICES, { prefer: new Set(lemmas) }) })

  if (!s) return <Picking title="귀 훈련" failed={failed} onRetry={load} onBack={onExit} />

  switch (view.k) {
    case 'pairs':
      return (
        <PairDrill
          trials={view.trials}
          mode={view.mode}
          state={s}
          onState={update}
          onExit={hub}
          onDone={(answers, changes) => {
            if (view.mode === 'diag') {
              const res = tally(view.trials, answers)
              update(applyDiagnosis(s, res, Date.now()))
              setView({ k: 'diag', res })
            } else setView({ k: 'pairsDone', trials: view.trials, answers, changes })
          }}
        />
      )
    case 'diag':
      return <DiagResult res={view.res} onPractice={() => practice(s)} onHub={hub} />
    case 'pairsDone':
      return <PairsDone {...view} s={s} onAgain={() => practice(s)} onHub={hub} />
    case 'chunks':
      return <ChunkDrill items={view.items} state={s} onState={update} onExit={hub} onDone={(answers) => setView({ k: 'chunksDone', items: view.items, answers })} />
    case 'chunksDone':
      return <ChunksDone {...view} onAgain={() => setView({ k: 'chunks', items: pickChunks(s) })} onHub={hub} />
    default:
      return (
        <Hub
          s={s}
          lemmas={lemmas}
          onExit={onExit}
          onDiag={() => setView({ k: 'pairs', mode: 'diag', trials: buildDiagnosis(CONTRASTS, VOICES) })}
          onPractice={() => practice(s)}
          onContrast={(key) => setView({ k: 'pairs', mode: 'practice', trials: buildTrials(s, [key], CONTRASTS, VOICES, { per: 14, prefer: new Set(lemmas) }) })}
          onChunks={(p) => setView({ k: 'chunks', items: pickChunks(s, p) })}
        />
      )
  }
}

/* ---------------- 첫 화면 ---------------- */

function Dots({ level, mastered }: { level: number; mastered: boolean }) {
  return (
    <span className="flex items-center gap-1" aria-label={mastered ? '익힘' : `${level}단계`}>
      {mastered ? (
        <Check className="size-4 text-success" />
      ) : (
        [1, 2, 3].map((n) => <span key={n} className={cn('size-1.5 rounded-full', n <= level ? 'bg-primary' : 'bg-muted-foreground/30')} />)
      )}
    </span>
  )
}

function Hub({
  s,
  lemmas,
  onExit,
  onDiag,
  onPractice,
  onContrast,
  onChunks,
}: {
  s: SoundState
  lemmas: string[]
  onExit: () => void
  onDiag: () => void
  onPractice: () => void
  onContrast: (key: string) => void
  onChunks: (pattern?: string) => void
}) {
  const counts = useMemo(() => myWordCounts(lemmas), [lemmas])
  const diag = !!s.diagAt
  const order = diag ? [...CONTRASTS].sort((a, b) => weakness(cstate(s, b.key)) - weakness(cstate(s, a.key))) : CONTRASTS
  const mastered = CONTRASTS.filter((c) => cstate(s, c.key).mastered)
  const weak = diag ? order[0] : undefined
  // 들리는 단어량: 익힌 짝의 소리가 든 내 단어 (철자로 대강)
  const heard = lemmas.filter((w) => mastered.some((c) => myWordCounts([w])[c.key])).length

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="귀 훈련" onBack={onExit} />
      <div className="flex flex-1 flex-col gap-6 px-4 pt-2 pb-4 break-keep">
        <div className="flex items-center gap-3">
          <SceneArt name="ear" className="h-12 w-16 max-w-none shrink-0 rounded-md" />
          <div className="flex flex-col gap-1">
            <p className="text-lead leading-6 font-semibold">{diag ? (weak ? `약한 소리: ${contrastName(weak)}` : '소리 짝 연습') : '헷갈리는 소리 짝부터 찾아요'}</p>
            <p className="text-meta leading-5 text-muted-foreground">
              {diag ? `익힌 짝 ${mastered.length}/${CONTRASTS.length}${heard ? `, 익힌 소리가 든 내 단어 ${heard.toLocaleString()}개` : ''}` : '여러 목소리로 듣고 골라요. 라디오로 이해하고, 여기서 구별을 익혀요.'}
            </p>
          </div>
        </div>

        <section className="flex flex-col gap-1">
          <h2 className="px-1 text-meta font-semibold text-muted-foreground">소리 짝{diag ? ' (약한 순)' : ''}</h2>
          <ul className="flex flex-col">
            {order.map((c) => {
              const st = cstate(s, c.key)
              const played = st.n > 0
              return (
                <li key={c.key}>
                  <button onClick={() => onContrast(c.key)} className="flex w-full items-center gap-3 rounded-item px-1 py-3 text-left active:bg-muted/50">
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span lang="en" className="font-word text-lead leading-6 font-semibold">{contrastName(c)}</span>
                      <span className="truncate text-meta leading-5 text-muted-foreground">
                        <span lang="en" className="font-word">{c.pairs[0].join(', ')}</span>
                        {counts[c.key] ? `, 내 단어 ${counts[c.key].toLocaleString()}개` : ''}
                      </span>
                    </span>
                    {played && <span className="text-meta text-muted-foreground tabular-nums">{Math.round(accuracy(st) * 100)}%</span>}
                    <Dots level={st.level} mastered={st.mastered} />
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>

        <section className="flex flex-col gap-1">
          <h2 className="px-1 text-meta font-semibold text-muted-foreground">연음 덩어리</h2>
          <ul className="flex flex-col">
            {PATTERNS.map((p) => {
              const items = CHUNKS.filter((c) => c.p === p.key)
              const got = items.filter((c) => (s.chunks[c.id]?.ok ?? 0) > 0).length
              return (
                <li key={p.key}>
                  <button onClick={() => onChunks(p.key)} className="flex w-full items-center gap-3 rounded-item px-1 py-3 text-left active:bg-muted/50">
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-body leading-6 font-semibold">{p.label}</span>
                      <span lang="en" className="truncate font-word text-meta leading-5 text-muted-foreground">{items.slice(0, 2).map((c) => c.chunk).join(', ')}</span>
                    </span>
                    <span className="text-meta text-muted-foreground tabular-nums">
                      {got}/{items.length}
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
      <div className="action-bar flex flex-col gap-2">
        {diag ? (
          <Button size="lg" onClick={onPractice}>
            오늘 연습, 약한 소리부터
          </Button>
        ) : (
          <Button size="lg" onClick={onDiag}>
            첫 진단 시작, 약 3분
          </Button>
        )}
        <div className="flex gap-2">
          {diag && (
            <Button size="lg" variant="ghost" className="flex-1" onClick={onDiag}>
              다시 진단
            </Button>
          )}
          <Button size="lg" variant="outline" className="flex-1" onClick={() => onChunks()}>
            연음 연습
          </Button>
        </div>
      </div>
    </div>
  )
}

/* ---------------- 결과 ---------------- */

function Bar({ v }: { v: number }) {
  return (
    <span className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-muted">
      <span className={cn('block h-full rounded-full', v >= 0.99 ? 'bg-success' : v >= 0.6 ? 'bg-primary' : 'bg-danger')} style={{ width: `${Math.max(6, v * 100)}%` }} />
    </span>
  )
}

function DiagResult({ res, onPractice, onHub }: { res: Record<string, { ok: number; n: number }>; onPractice: () => void; onHub: () => void }) {
  const rows = Object.entries(res)
    .map(([k, r]) => ({ c: contrastOf(k)!, ...r }))
    .filter((r) => r.c)
    .sort((a, b) => a.ok / a.n - b.ok / b.n)
  const weak = rows.filter((r) => r.ok < r.n)
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="진단 결과" onBack={onHub} />
      <div className="flex flex-1 flex-col gap-6 px-4 pt-2 pb-4 break-keep">
        <div className="flex flex-col gap-1">
          <p className="text-2xl font-bold">{weak.length ? `헷갈린 짝 ${weak.length}가지` : '모든 짝을 다 맞혔어요'}</p>
          <p className="text-body text-muted-foreground">{weak.length ? `${contrastName(weak[0].c)}부터 연습해요. 다 맞힌 짝은 여러 목소리 단계에서 시작해요.` : '여러 목소리 단계에서 빠르기를 올려 가요.'}</p>
        </div>
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r.c.key} className="flex items-center gap-3">
              <span lang="en" className="w-28 shrink-0 font-word text-body font-semibold">{contrastName(r.c)}</span>
              <Bar v={r.ok / r.n} />
              <span className="ml-auto text-meta text-muted-foreground tabular-nums">
                {r.ok}/{r.n}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <EndBar>
        <Button size="lg" onClick={onPractice}>
          약한 소리부터 연습해요
        </Button>
        <Button size="lg" variant="ghost" onClick={onHub}>
          나중에
        </Button>
      </EndBar>
    </div>
  )
}

function PairsDone({ trials, answers, changes, s, onAgain, onHub }: { trials: Trial[]; answers: boolean[]; changes: { key: string; change: Change }[]; s: SoundState; onAgain: () => void; onHub: () => void }) {
  const ok = answers.filter(Boolean).length
  const keys = [...new Set(trials.slice(0, answers.length).map((t) => t.contrast))]
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="귀 훈련" onBack={onHub} />
      <div className="flex flex-1 flex-col gap-6 px-4 pt-6 pb-4 break-keep">
        <RoundEnd
          pic={<SceneArt name={ok >= answers.length * 0.85 ? 'earresult' : ok < answers.length * 0.5 ? 'tryagain' : 'ear'} className="max-w-48" />}
          score={ok}
          good={ok >= answers.length * 0.85}
          title={(n) => <>{answers.length}문제 중 {n}개 맞혔어요</>}
        />
        <ul className="flex flex-col gap-3">
          {keys.map((k) => {
            const c = contrastOf(k)!
            const mine = trials.map((t, i) => (t.contrast === k && i < answers.length ? answers[i] : null)).filter((x) => x !== null)
            const st = cstate(s, k)
            const ch = changes.filter((x) => x.key === k).at(-1)?.change
            return (
              <li key={k} className="flex items-center gap-3">
                <span lang="en" className="w-28 shrink-0 font-word text-body font-semibold">{contrastName(c)}</span>
                <Bar v={mine.filter(Boolean).length / Math.max(1, mine.length)} />
                <span className={cn('ml-auto text-meta tabular-nums', ch === 'up' || ch === 'mastered' ? 'font-semibold text-primary' : 'text-muted-foreground')}>
                  {st.mastered ? '익힘' : `${st.level}단계 ${LEVEL_NAME[st.level]}`}
                </span>
              </li>
            )
          })}
        </ul>
      </div>
      <EndBar>
        <Button size="lg" onClick={onAgain}>
          한 판 더
        </Button>
        <Button size="lg" variant="ghost" onClick={onHub}>
          귀 훈련 처음으로
        </Button>
      </EndBar>
    </div>
  )
}

function ChunksDone({ items, answers, onAgain, onHub }: { items: Chunk[]; answers: boolean[]; onAgain: () => void; onHub: () => void }) {
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="연음 덩어리" onBack={onHub} />
      <div className="flex flex-1 flex-col gap-6 px-4 pt-6 pb-4 break-keep">
        <p className="text-2xl font-bold">
          {answers.length}개 중 {answers.filter(Boolean).length}개 맞혔어요
        </p>
        <ul className="flex flex-col gap-3">
          {items.slice(0, answers.length).map((c, i) => (
            <li key={c.id} className="flex items-baseline gap-2">
              <span className={cn('size-2 shrink-0 self-center rounded-full', answers[i] ? 'bg-success' : 'bg-danger')} />
              <span lang="en" className="font-word text-md font-semibold">{c.chunk}</span>
              <span className="text-note text-muted-foreground">「{c.sounds}」</span>
            </li>
          ))}
        </ul>
      </div>
      <EndBar>
        <Button size="lg" onClick={onAgain}>
          한 판 더
        </Button>
        <Button size="lg" variant="ghost" onClick={onHub}>
          귀 훈련 처음으로
        </Button>
      </EndBar>
    </div>
  )
}
