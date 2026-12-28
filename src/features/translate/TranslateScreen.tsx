import { useEffect, useRef, useState } from 'react'
import { Languages, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Picking } from '@/components/Picking'
import { TopBar } from '@/components/TopBar'
import { LeaveSheet, useBackGuard } from '@/components/LeaveSheet'
import { Emoji } from '@/components/Emoji'
import { KiwiStage } from '@/components/KiwiStage'
import { lines } from '@/components/Lines'
import { SceneArt } from '@/components/SceneArt'
import type { Word } from '@/data/types'
import { END_HIT, RoundEnd } from '@/components/beat/RoundEnd'
import { Rise, useBeat } from '@/components/beat/Beat'
import { cn } from '@/lib/utils'
import { buzz } from '@/lib/sfx'
import { speaker } from '@/speech/tts'
import { buildRound, glossOf, saveRating, type Rating, type TQ, type TRound } from './round'
import { resumed, stopResume, useDraft } from '@/lib/draft'

interface TranslateDraft {
  round: TRound
  i: number
  shown: boolean
  rates: Rating[]
}

/*
 * 해석 연습 (12/7): 배운 단어가 든 영어 문장을 읽고 뜻을 먼저 떠올린 뒤 해석을 본다.
 * - 카드로 외운 단어를 문장 속에서 알아보고, 문장 전체 뜻을 잡는 연습 (DET 읽기 문제로 이어지게)
 * - 밑줄 단어를 누르면 뜻이 문장 아래에 나온다. 「발음」은 문장을 읽어 준다
 * - 해석을 본 뒤 스스로 이해도를 고른다. 복습 일정에는 넣지 않고 기록만 남긴다 (round.ts)
 */
const RATINGS: { r: Rating; label: string }[] = [
  { r: 'all', label: '다 이해했어요' },
  { r: 'most', label: '거의' },
  { r: 'lost', label: '잘 모르겠어요' },
]

export function TranslateScreen({ onExit, onStudy }: { onExit: () => void; /** 낼 문장이 없을 때 학습 시작으로 */ onStudy: () => void }) {
  // 도중에 앱이 꺼졌으면 풀던 문장부터 (12/24)
  const [back] = useState(() => resumed<TranslateDraft>('translate'))
  const [round, setRound] = useState<TRound | null>(back?.round ?? null)
  const [i, setI] = useState(back?.i ?? 0)
  const [shown, setShown] = useState(back?.shown ?? false)
  const shownAt = useRef(0)
  /** 답을 고른 때: 두 번 누르면 다음 문장의 해석이 미리 열렸다 (12/28) */
  const ratedAt = useRef(-1000)
  const [peek, setPeek] = useState<Word | null>(null)
  const [rates, setRates] = useState<Rating[]>(back?.rates ?? [])
  useDraft('translate', round && i > 0 && i < round.qs.length ? ({ round, i, shown, rates } satisfies TranslateDraft) : null)

  const [failed, setFailed] = useState(false)
  const start = () => {
    setRound(null)
    setI(0)
    setShown(false)
    setPeek(null)
    setRates([])
    setFailed(false)
    buildRound().then(setRound, (e) => {
      console.warn('문장 고르기 실패', e)
      setFailed(true)
    })
  }
  useEffect(() => {
    if (!back) start()
    else stopResume()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => speaker.stop(), [])
  // 중간에 나가기 (12/10): 고른 건 문장마다 이미 남는다. 결과를 보면 「잘 모르겠어요」 단어를 모아 보여 준다
  const [ask, setAsk] = useState(false)
  const leave = () => (round && i > 0 && i < round.qs.length ? setAsk(true) : onExit())
  useBackGuard(leave)

  if (!round) return <Picking title="해석 연습" text="문장을 고르는 중…" failed={failed} onRetry={start} onBack={onExit} />
  const { qs, filled, more } = round
  if (!qs.length)
    return (
      <div className="flex min-h-full flex-col">
        <TopBar title="해석 연습" onBack={onExit} />
        <div className="flex flex-col items-center gap-4 p-8">
          <SceneArt name="emptysentence" />
          <p className="text-center text-muted-foreground">{lines('연습할 문장이 아직 없어요. 단어를 조금 배운 뒤에 다시 와요.')}</p>
        </div>
        <div className="action-bar mt-auto flex flex-col">
          <Button size="lg" className="w-full" onClick={onStudy}>
            새 단어 배우기
          </Button>
        </div>
      </div>
    )

  if (i >= qs.length) return <Summary qs={qs} rates={rates} more={more} onAgain={start} onExit={onExit} />

  const q = qs[i]
  const rate = (r: Rating) => {
    // 「해석 보기」를 두 번 누르면 해석을 읽기도 전에 같은 자리의 답이 눌렸다 (12/28): 0.3초는 받지 않는다
    if (performance.now() - shownAt.current < 300) return
    ratedAt.current = performance.now()
    void saveRating(q.key, r)
    buzz(10)
    speaker.stop()
    setRates((x) => [...x, r])
    setShown(false)
    setPeek(null)
    setI(i + 1)
  }

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="해석 연습" onBack={leave} right={<span className="pr-3 text-sm text-muted-foreground tabular-nums">{i + 1} / {qs.length}</span>} />
      {ask && (
        <LeaveSheet
          practice
          summary={`${qs.length}문장 중 ${i}문장을 해석했어요.`}
          note="고른 건 이미 남아 있어요. 결과 화면에서 「잘 모르겠어요」를 고른 문장의 단어를 모아 보여 줘요."
          onSave={() => {
            setAsk(false)
            setRound({ ...round, qs: qs.slice(0, i) })
          }}
          onDiscard={onExit}
          onStay={() => setAsk(false)}
        />
      )}
      <div key={q.key} className="card-in flex flex-1 flex-col gap-5 px-4 pt-2 break-keep">
        {i === 0 && !shown && <KiwiStage count={1} mood="joy" height={80} say="📖 배운 단어를 문장에서 찾아봐요" className="-mb-2 w-full" />}
        {i === 0 && filled.known + filled.new > 0 && (
          <p className="text-meta text-muted-foreground">
            배운 단어가 아직 적어서 {[filled.known && '「알아요」로 고른 단어', filled.new && '새 단어'].filter(Boolean).join('와 ')}가 든 문장도 섞었어요.
          </p>
        )}
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">{shown ? '얼마나 이해했나요?' : '뜻을 먼저 떠올려 보세요'}</span>
          {q.kind !== 'learned' && <span className="text-cap text-muted-foreground">{q.kind === 'known' ? '알아요로 고른 단어' : '새 단어 문장'}</span>}
        </div>
        <p lang="en" className="font-word text-title2 leading-[1.7]">
          {q.parts.map((p, k) =>
            p.word ? (
              <span
                key={k}
                role="button"
                tabIndex={0} // Duet A1: 키보드·스위치로도
                aria-expanded={peek?.id === p.word.id}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return
                  e.preventDefault()
                  setPeek((w) => (w?.id === p.word!.id ? null : p.word!))
                }}
                onClick={() => setPeek((w) => (w?.id === p.word!.id ? null : p.word!))}
                className={cn(
                  // 위아래 안쪽 여백은 줄 높이를 바꾸지 않고 누르는 자리만 넓힌다 (글자 높이 27px → 45px, 12/27)
                  'cursor-pointer py-[9px] underline decoration-dotted decoration-1 underline-offset-[6px]',
                  peek?.id === p.word.id ? 'text-primary decoration-primary' : 'decoration-muted-foreground/60',
                )}
              >
                {p.text}
              </span>
            ) : (
              <span key={k}>{p.text}</span>
            ),
          )}
        </p>
        {peek ? (
          // 누른 단어 뜻: 문장 바로 아래 한 줄
          <button className="-mt-2 flex items-baseline gap-2 rounded-lg bg-muted/60 px-3 py-2 text-left" onClick={() => setPeek(null)}>
            <WordLine w={peek} {...glossOf(q, peek, more)} />
            {peek.status === 'new' && <span className="ml-auto shrink-0 self-center text-cap text-muted-foreground">새 단어</span>}
          </button>
        ) : (
          !shown && <p className="-mt-2 text-meta text-muted-foreground">밑줄 단어를 누르면 뜻이 나와요</p>
        )}
        <Button variant="outline" size="sm" className="w-fit gap-1.5" onClick={() => void speaker.speak(q.en, 0.9)}>
          <Volume2 className="size-4" /> 발음
        </Button>
        {shown && (
          <div className="card-in flex flex-col gap-3">
            <p className="rounded-lg bg-card px-3 py-3 text-md leading-7 ring-1 ring-border">{q.ko}</p>
            {q.words.length > 0 && (
              // 문장 속 배운 단어 뜻: 어디서 막혔는지 보이게
              <div className="flex flex-col gap-1.5 rounded-lg bg-muted/50 px-3 py-3">
                {q.words.map((w) => (
                  <div key={w.id} className="flex items-baseline gap-2">
                    <WordLine w={w} {...glossOf(q, w, more)} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="action-bar flex flex-col gap-2">
        {!shown ? (
          <Button size="lg" className="gap-2" onClick={() => {
              if (performance.now() - ratedAt.current < 300) return
              shownAt.current = performance.now()
              setShown(true)
            }}>
            <Languages className="size-5" /> 해석 보기
          </Button>
        ) : (
          <>
            <Button size="lg" onClick={() => rate('all')}>
              {RATINGS[0].label}
            </Button>
            <div className="flex gap-2">
              {RATINGS.slice(1).map((x) => (
                <Button key={x.r} size="lg" variant="outline" className="flex-1 px-2" onClick={() => rate(x.r)}>
                  {x.label}
                </Button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** 한 판 끝: 이해도별 문장 수 + 「잘 모르겠어요」 문장에 있던 단어 뜻 */
function Summary({ qs, rates, more, onAgain, onExit }: { qs: TQ[]; rates: Rating[]; more: TRound['more']; onAgain: () => void; onExit: () => void }) {
  const count = (r: Rating) => rates.filter((x) => x === r).length
  const all = count('all')
  const on = useBeat()
  // 마지막 답을 두 번 누르면 결과를 못 보고 새 판이 열리거나 나가졌다 (12/28): 뜬 직후 0.3초는 받지 않는다
  const openedAt = useRef(performance.now())
  const calm = (go: () => void) => () => performance.now() - openedAt.current >= 300 && go()
  const lostWords = [...new Map(qs.filter((_, k) => rates[k] === 'lost').flatMap((q) => q.words.map((w) => [w.id, { w, q }] as const))).values()]
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="해석 연습" onBack={onExit} />
      <div className="flex flex-1 flex-col gap-6 px-4 pt-6 pb-4 break-keep">
        <RoundEnd
          pic={<Emoji name={all >= qs.length * 0.8 ? 'trophy' : 'light-bulb'} className="size-20" />}
          score={all}
          good={all >= qs.length * 0.8}
          title={(n) => (all === qs.length ? `${qs.length}문장 모두 이해했어요` : all > 0 ? <>{qs.length}문장 중 {n}문장을 다 이해했어요</> : `${qs.length}문장을 읽었어요`)}
        />
        <div className="grid grid-cols-3 gap-2">
          {RATINGS.map((x, k) => (
            <Rise on={on} at={END_HIT + 260 + k * 80} key={x.r} className="flex flex-col items-center gap-0.5 rounded-lg border bg-card px-2 py-3">
              <span className={cn('text-2xl font-bold tabular-nums', x.r === 'all' && 'text-success', x.r === 'lost' && count('lost') > 0 && 'text-danger')}>{count(x.r)}</span>
              <span className="text-meta text-muted-foreground">{x.label}</span>
            </Rise>
          ))}
        </div>
        {lostWords.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-muted-foreground">막힌 문장에 있던 단어</span>
            <div className="flex flex-col gap-1.5 rounded-lg bg-muted/50 px-3 py-3">
              {lostWords.map(({ w, q }) => (
                <div key={w.id} className="flex items-baseline gap-2">
                  <WordLine w={w} {...glossOf(q, w, more)} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="action-bar flex flex-col gap-2">
        <Button size="lg" onClick={calm(onAgain)}>
          한 판 더
        </Button>
        <Button size="lg" variant="ghost" onClick={calm(onExit)}>
          나가기
        </Button>
      </div>
    </div>
  )
}

/** 단어 + 이 문장의 뜻 (+ 다른 뜻은 흐리게) */
function WordLine({ w, ko, more }: { w: Word; ko: string; more?: string }) {
  return (
    <>
      <span lang="en" className="font-word text-md font-semibold">{w.lemma}</span>
      <span className="min-w-0 text-note text-foreground/80">
        {ko}
        {more && <span className="text-muted-foreground">, {more}</span>}
      </span>
    </>
  )
}
