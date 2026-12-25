import { useEffect, useRef, useState } from 'react'
import { Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TopBar } from '@/components/TopBar'
import { LeaveSheet, useBackGuard } from '@/components/LeaveSheet'
import { cn } from '@/lib/utils'
import { sfx } from '@/lib/sfx'
import { contrastName, contrastOf, voiceLabel } from './data'
import { LEVEL_NAME, cstate, record, type Change, type SoundState, type Trial } from './ladder'
import { playSound, stopSound, wait } from './store'

/*
 * 소리 짝 고르기 (12/13): 소리가 바로 나오고, 아래 두 단어 중 들린 쪽을 고른다 (오른손 엄지 자리).
 * 맞으면 짧은 소리 뒤 다음, 틀리면 두 단어를 같은 목소리로 번갈아 다시 들려주고 「다음」.
 * mode practice: 답마다 사다리에 남긴다 / diag: 끝에 한꺼번에 (SoundScreen 이 applyDiagnosis)
 */
export function PairDrill({
  trials,
  mode,
  state,
  onState,
  onDone,
  onExit,
}: {
  trials: Trial[]
  mode: 'practice' | 'diag'
  state: SoundState
  onState: (s: SoundState) => void
  onDone: (answers: boolean[], changes: { key: string; change: Change }[]) => void
  onExit: () => void
}) {
  const [i, setI] = useState(0)
  const [answers, setAnswers] = useState<boolean[]>([])
  const [picked, setPicked] = useState<0 | 1 | null>(null)
  const [changes, setChanges] = useState<{ key: string; change: Change }[]>([])
  const [news, setNews] = useState<string | null>(null)
  const [ask, setAsk] = useState(false)
  const stRef = useRef(state)
  // 새 단추가 뜬 뒤 0.3초 안의 누름은 무시 (두 번 빠르게 누르면 둘째가 다음 문제·「다음」에 들어가던 것, 12/14 S1)
  const shownAt = useRef(0)
  const fresh = () => Date.now() - shownAt.current < 300
  // 틀린 뒤 두 소리 이어 틀기: 다음 문제로 넘어가면 멈춘다
  const seq = useRef(0)
  // 화면을 나가면 소리·이어 틀기 모두 멈춤
  useEffect(
    () => () => {
      seq.current++
      stopSound()
    },
    [],
  )
  stRef.current = state
  const t = trials[i]
  const c = t ? contrastOf(t.contrast) : undefined

  const play = (which: 0 | 1 = t.target) => void playSound(t.voice, 'p', t.pair[which], t.rate)

  // 문제가 바뀌면 바로 들려준다
  useEffect(() => {
    shownAt.current = Date.now()
    if (!t) return
    const id = setTimeout(() => play(), 280)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])

  const finish = (ans: boolean[], ch = changes) => {
    seq.current++ // 기다리던 자동 넘김이 onDone 을 한 번 더 부르지 않게 (Duet P1)
    stopSound()
    onDone(ans, ch)
  }
  const leave = () => {
    seq.current++
    if (answers.length > 0 && i < trials.length) setAsk(true)
    else onExit()
  }
  useBackGuard(leave)

  if (!t || !c) return null
  const ok = picked !== null && picked === t.target

  /** 직접 다시 듣기: 틀린 뒤 두 소리를 이어 트는 중이면 그건 그만둔다 (누른 소리를 끊고 다른 단어가 나왔다). 맞힌 뒤엔 자동 넘김이라 그대로 */
  const replay = (k?: 0 | 1) => {
    if (picked !== null && !ok) seq.current++
    play(k)
  }

  const choose = (k: 0 | 1) => {
    if (picked !== null || fresh()) return
    shownAt.current = Date.now()
    setPicked(k)
    const right = k === t.target
    const ans = [...answers, right]
    setAnswers(ans)
    let ch = changes
    if (mode === 'practice') {
      const r = record(stRef.current, t.contrast, right, Date.now())
      onState(r.state)
      if (r.change) {
        ch = [...changes, { key: t.contrast, change: r.change }]
        setChanges(ch)
        const lv = cstate(r.state, t.contrast).level
        setNews(r.change === 'mastered' ? `${contrastName(c)} 짝을 익혔어요!` : r.change === 'up' ? `${contrastName(c)} 짝이 ${lv}단계(${LEVEL_NAME[lv]})로 올라갔어요` : `${contrastName(c)} 짝은 ${lv}단계에서 다시 해요`)
      }
    }
    if (right) {
      sfx.correct()
      // 나가거나 나가기 창을 열면(seq 가 바뀜) 넘기지 않는다 (12/20 D12: 나간 뒤에도 결과로 끌려가고 버린 진단이 저장되던 것)
      const my = ++seq.current
      setTimeout(() => {
        if (seq.current === my) next(ans, ch, true)
      }, 700)
    } else {
      sfx.wrong()
      // 틀리면 두 소리를 같은 목소리로 번갈아: 고른 쪽 → 들린 쪽
      const my = ++seq.current
      void (async () => {
        await wait(450)
        if (seq.current !== my) return
        await playSound(t.voice, 'p', t.pair[k], t.rate)
        await wait(350)
        if (seq.current !== my) return
        await playSound(t.voice, 'p', t.pair[t.target], t.rate)
      })()
    }
  }

  const next = (ans = answers, ch = changes, auto = false) => {
    if (!auto && fresh()) return
    seq.current++
    stopSound()
    setPicked(null)
    setNews(null)
    if (i + 1 >= trials.length) finish(ans, ch)
    else setI(i + 1)
  }

  const st = cstate(state, t.contrast)
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title={mode === 'diag' ? '첫 진단' : '소리 짝'} onBack={leave} right={<span className="pr-3 text-sm text-muted-foreground tabular-nums">{i + 1} / {trials.length}</span>} />
      {ask && (
        <LeaveSheet
          practice
          summary={`${trials.length}문제 중 ${answers.length}문제를 풀었어요.`}
          note={mode === 'diag' ? '여기까지 푼 것으로 진단해요. 덜 푼 짝은 나중에 연습하며 맞춰 가요.' : '푼 건 이미 남아 있어요.'}
          onSave={() => {
            setAsk(false)
            finish(answers)
          }}
          onDiscard={onExit}
          onStay={() => {
            setAsk(false)
            // 맞힌 직후 나가기 창을 열었으면 자동 넘김이 취소됐으니 여기서 넘긴다 (맞힌 문제엔 「다음」 단추가 없다)
            if (ok) next(answers, changes, true)
          }}
        />
      )}
      <div key={i} className="card-in flex flex-1 flex-col gap-4 px-4 pt-2 break-keep">
        <div className="flex flex-col gap-1">
          <span className="text-meta text-muted-foreground">
            {contrastName(c)}, {mode === 'diag' ? '여러 목소리' : `${st.level}단계 ${LEVEL_NAME[st.level]}`}
          </span>
          <p className="text-title2 leading-8 font-bold">어느 쪽이 들렸나요?</p>
        </div>
        <button onClick={() => replay()} className="flex min-h-11 w-fit items-center gap-2 rounded-full py-2 pr-4 pl-3 text-body font-semibold text-primary active:bg-primary/10" aria-label="다시 듣기">
          <Volume2 className="size-5" /> 다시 듣기
        </button>
        {picked !== null && (
          <div className="card-in flex flex-col gap-2">
            <p className={cn('text-lead leading-7 font-semibold', ok ? 'text-success' : 'text-danger')}>
              {ok ? '맞았어요' : (
                <>
                  들린 단어: <span lang="en" className="font-word">{t.pair[t.target]}</span>
                </>
              )}
            </p>
            <p className="text-meta text-muted-foreground">{voiceLabel(t.voice)} 목소리</p>
            {!ok && (
              <>
                <p className="text-body leading-6 text-foreground/85">{c.tip}</p>
                {/* 두 소리 견주어 듣기: 같은 목소리로 */}
                <div className="flex gap-2">
                  {([0, 1] as const).map((k) => (
                    <button key={k} onClick={() => replay(k)} className="flex min-h-11 items-center gap-1.5 rounded-full bg-muted/60 py-2 pr-4 pl-3 active:bg-muted">
                      <Volume2 className="size-4 text-muted-foreground" />
                      <span lang="en" className="font-word text-md font-semibold">{t.pair[k]}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
        {news && <p className="card-in text-body font-semibold text-primary">{news}</p>}
      </div>
      <div className="action-bar flex flex-col gap-2">
        {picked !== null && !ok ? (
          <Button size="lg" onClick={() => next()}>
            다음
          </Button>
        ) : (
          ([0, 1] as const).map((k) => (
            // 열쇠에 문제 번호: 단추를 이어 쓰면 앞 문제의 초록색이 새 단어에 잠깐 묻어 답처럼 보였다 (12/23)
            <Button lang="en"
              key={`${i}-${k}`}
              size="lg"
              variant="outline"
              onClick={() => choose(k)}
              className={cn('h-16 font-word text-title2', picked === k && (ok ? 'border-success text-success' : 'border-danger text-danger'), picked !== null && picked !== k && k === t.target && 'border-success text-success')}
            >
              {t.pair[k]}
            </Button>
          ))
        )}
      </div>
    </div>
  )
}
