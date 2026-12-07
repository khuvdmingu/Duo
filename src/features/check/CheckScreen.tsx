import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { TimerBar, TopBar } from '@/components/TopBar'
import { Emoji } from '@/components/Emoji'
import { Eye } from 'lucide-react'
import { LeaveSheet, useBackGuard } from '@/components/LeaveSheet'
import { PosTag } from '@/features/study/WordDetail'
import { StudyBuddy, type BuddyPos, type BuddyReact, type BuddyShow } from '@/components/StudyBuddy'
import { MeaningCheck, pickForCheck, type MeaningCheckResult } from './MeaningCheck'
import type { Word } from '@/data/types'
import { computeRank, type Rank } from '@/srs/rank'
import { RankDelta } from '@/features/rank/RankScreen'
import { SwipeCard, type InputStyle } from '@/components/SwipeCard'
import { LEVELS, type PlacementResult } from '@/data/types'
import { getSettings, introduceWord, restoreSnapshot, takeSnapshot, type UndoSnapshot } from '@/srs/session'
import {
  TIME_LIMIT_MS,
  buildPlacement,
  buildScreening,
  screeningProgress,
  scorePlacement,
  type ScreeningResult,
  type YesNoAnswer,
  type YesNoItem,
} from './yesno'
import { fitWord } from '@/lib/fitWord'
import { db } from '@/db/db'

type Mode = 'placement' | 'screening'
/** 거르기에서 맞았다고 한 단어는 일주일 뒤 뜻 카드로 한 번 더 확인 (뒤집어 보고 스스로 채점했으니) */
const SCREEN_CHECK_DAYS = 7

const COPY: Record<Mode, { title: string; intro: string[] }> = {
  placement: {
    title: '어휘량 재기',
    intro: [
      '단어가 하나씩 5초 동안 나와요. 뜻을 아는 진짜 영어 단어면 「안다」를 누르세요.',
      '가짜 단어도 섞여 있어요. 모르는 단어를 안다고 하면 그만큼 점수를 깎아서 계산해요.',
      '한 달에 한 번 재면 어휘가 느는 게 보여요.',
    ],
  },
  screening: {
    title: '아는 단어 거르기',
    intro: [
      'Oxford 5천 단어를 한 번씩 훑어서\n이미 아는 단어와 먼저 외울 단어로 나눠요.\n쉬운 수준부터 50개씩 나와요.\n(A1·A2는 아직 뜻이 없어서 B1부터 나와요.)',
      '단어를 보고 뜻을 먼저 떠올려요.\n그다음 카드를 뒤집어 뜻을 확인해요.',
      '뜻이 맞았으면 「맞았어요」,\n틀렸으면 「틀렸어요」를 눌러요.\n아예 모르겠으면 「모름」을 눌러도 돼요.',
      '맞힌 단어는 아는 단어로 빼고 일주일 뒤 한 번 더 확인해요.\n틀리거나 모른 단어는 새 단어를 배울 때 먼저 나와요.',
      '누를 때마다 저장돼서 중간에 나가도 괜찮아요.',
    ],
  },
}

export function CheckScreen({ mode, onExit, onDecisions }: { mode: Mode; onExit: () => void; onDecisions?: () => void }) {
  const [items, setItems] = useState<YesNoItem[] | null>(null)
  const [started, setStarted] = useState(false)
  const [i, setI] = useState(0)
  const [answers, setAnswers] = useState<YesNoAnswer[]>([])
  const [left, setLeft] = useState(TIME_LIMIT_MS)
  const [placement, setPlacement] = useState<PlacementResult | null>(null)
  const [screening, setScreening] = useState<ScreeningResult | null>(null)
  const [rank, setRank] = useState<{ before: Rank | null; after: Rank } | null>(null)
  const rankBefore = useRef<Rank | null>(null)
  const shownAt = useRef(0)
  // 뜻 확인 단계 (안다/모른다가 끝난 뒤)
  const [checkWords, setCheckWords] = useState<Word[] | null>(null)
  const pendingAnswers = useRef<YesNoAnswer[]>([])

  const [inputStyle, setInputStyle] = useState<InputStyle>('swipe')
  // 거르기: 뜻을 뒤집었나
  const [flipped, setFlipped] = useState(false)
  useEffect(() => setFlipped(false), [i])
  const selfGrade = mode === 'screening'
  // 거르기에도 떠 있는 친구 (설정 「학습 친구」): 맞았어요 → 폴짝, 틀렸어요·모름 → 깜짝
  const [buddy, setBuddy] = useState<BuddyReact | undefined>()
  const [buddyPos, setBuddyPos] = useState<BuddyPos>('top')
  const [buddyShow, setBuddyShow] = useState<BuddyShow>('always')

  useEffect(() => {
    let stale = false
    ;(async () => {
      const s = await getSettings()
      void computeRank().then((r) => (rankBefore.current = r))
      const list = mode === 'placement' ? await buildPlacement() : await buildScreening()
      if (stale) return
      setInputStyle(s.inputStyle)
      setBuddyPos(s.buddyPos ?? 'top')
      setBuddyShow(s.buddyShow ?? 'always')
      setItems(list)
    })()
    return () => {
      stale = true
    }
  }, [mode])

  // 거르기는 「맞았어요」를 누를 때마다 바로 저장한다 (12/7: 앱을 내리거나 꺼져도 고른 것이 남게).
  // 차례대로 저장하려고 한 줄로 잇고, 「이번 판 지우기」를 위해 저장 전 상태를 남긴다
  const saving = useRef<Promise<void>>(Promise.resolve())
  const snaps = useRef<UndoSnapshot[]>([])
  // 맞았어요 → 아는 단어로 빼기, 틀렸어요·모름 → 「먼저 외울 단어」로 표시 (새 단어를 배울 때 먼저)
  const saveNow = (w: Word, ok: boolean) => {
    saving.current = saving.current.then(async () => {
      snaps.current.push(await takeSnapshot(w.id))
      if (ok) await introduceWord(w, { asKnown: true, checkInDays: SCREEN_CHECK_DAYS, via: 'check' })
      await db.words.update(w.id, { screened: { at: Date.now(), ok } })
    })
  }
  const discardSaved = async () => {
    await saving.current
    for (const s of [...snaps.current].reverse()) await restoreSnapshot(s)
    snaps.current = []
  }

  const finish = useCallback(
    async (all: YesNoAnswer[], checks: MeaningCheckResult[] = []) => {
      await saving.current
      const result =
        mode === 'placement'
          ? await scorePlacement(all, checks)
          : // 이미 하나씩 저장했으니 개수만 센다
            { known: all.filter((a) => a.yes).length, unknown: all.filter((a) => !a.yes).length, falseAlarm: 0, checkInDays: SCREEN_CHECK_DAYS, progress: await screeningProgress() }
      setRank({ before: rankBefore.current, after: await computeRank() })
      if (mode === 'placement') setPlacement(result as PlacementResult)
      else setScreening(result as ScreeningResult)
    },
    [mode],
  )

  const answer = useCallback(
    (yes: boolean) => {
      if (!items || i >= items.length) return
      const next = [...answers, { item: items[i], yes, ms: performance.now() - shownAt.current }]
      setAnswers(next)
      if (selfGrade && items[i].word) saveNow(items[i].word!, yes)
      if (selfGrade) {
        const say = (xs: string[]) => xs[Math.floor(Math.random() * xs.length)]
        // 연속으로 「맞았어요」면 춤
        let run = 0
        for (let k = next.length - 1; k >= 0 && next[k].yes; k--) run++
        setBuddy(
          yes
            ? run >= 5 && run % 5 === 0
              ? { pool: 'combo', id: Date.now(), text: `🔥 ${run}개 연속 앎!` }
              : { pool: 'cheer', id: Date.now(), text: say(['🎉 알고 있었네요', '👍 하나 빼요', '✨ 이건 통과', '😎 쉽죠?']) }
            : { pool: 'sorry', id: Date.now(), text: say(['📌 외울 단어로', '🙂 괜찮아요', '📚 곧 배워요']) },
        )
      }
      if (i + 1 >= items.length) {
        // 안다고 한 단어가 3개 넘으면 10개까지 뜻을 확인하고 끝낸다
        const known = next.filter((a) => a.item.real && a.yes && a.item.word).map((a) => a.item.word!)
        // 거르기는 뒤집어서 이미 확인했으니 4지선다 뜻 확인은 건너뛴다
        const pick = selfGrade ? [] : pickForCheck(known, 10)
        if (pick.length >= 3) {
          pendingAnswers.current = next
          setCheckWords(pick)
        } else void finish(next)
      }
      setI(i + 1)
    },
    [answers, finish, i, items, selfGrade],
  )

  // 5초 타이머. 시간이 지나면 「모름」 처리 (DET 도 시간 초과는 오답)
  useEffect(() => {
    if (!started || !items || i >= items.length) return
    shownAt.current = performance.now()
    // 거르기는 천천히 떠올려도 된다 (시간 제한 없음)
    if (selfGrade) return
    setLeft(TIME_LIMIT_MS)
    const t = setInterval(() => {
      const l = TIME_LIMIT_MS - (performance.now() - shownAt.current)
      setLeft(l)
      if (l <= 0) {
        clearInterval(t)
        answer(false)
      }
    }, 100)
    return () => clearInterval(t)
  }, [started, i, items]) // eslint-disable-line react-hooks/exhaustive-deps


  const copy = COPY[mode]

  // 중간에 나가기: 거르기는 지금까지 고른 것을 저장할지 묻는다 (휴대폰 뒤로 가기도 같이)
  const [askExit, setAskExit] = useState(false)
  const leave = () => {
    if (checkWords) return // 뜻 확인 단계는 그 화면이 묻는다
    if (mode === 'screening' && started && !screening && answers.length > 0) setAskExit(true)
    else onExit()
  }
  useBackGuard(leave)
  const leaveSheet = askExit && (
    <LeaveSheet
      summary={`지금까지 ${answers.length}개를 골랐어요 (맞았어요 ${answers.filter((a) => a.yes).length}개).`}
      onSave={() => {
        setAskExit(false)
        void finish(answers)
      }}
      autoSaved
      onDiscard={() => void discardSaved().then(onExit)}
      onStay={() => setAskExit(false)}
    />
  )

  if (placement) return <PlacementDone r={placement} rank={rank} onExit={onExit} />
  if (checkWords && !screening)
    return (
      <MeaningCheck
        words={checkWords}
        title="뜻 확인"
        onExit={onExit}
        canSavePartial
        onDone={(r) => {
          setCheckWords(null)
          void finish(pendingAnswers.current, r)
        }}
      />
    )
  if (screening) return <ScreeningDone r={screening} rank={rank} onExit={onExit} onDecisions={onDecisions} />

  if (!started) {
    return (
      <div className="flex min-h-full flex-col">
        <TopBar title={copy.title} onBack={onExit} />
        <div className="flex flex-1 flex-col gap-4 px-4 pt-4">
          {copy.intro.map((t) => (
            <p key={t} className="text-[15px] leading-relaxed whitespace-pre-line text-muted-foreground">
              {t}
            </p>
          ))}
          {items && items.length === 0 && (
            <p className="text-[15px] text-warning">거를 단어가 남아 있지 않아요.</p>
          )}
        </div>
        <div className="action-bar">
          <Button size="lg" className="w-full" disabled={!items?.length} onClick={() => setStarted(true)}>
            {items ? `시작 (${items.length}개)` : '준비 중…'}
          </Button>
        </div>
      </div>
    )
  }

  const item = items![Math.min(i, items!.length - 1)]
  if (selfGrade && item.word) {
    const w = item.word
    return (
      <div className="flex min-h-full flex-col">
        <StudyBuddy pos={buddyPos} show={buddyShow} react={buddy} />
        {leaveSheet}
        <TopBar title={copy.title} onBack={leave} right={<span className="pr-3 text-sm text-muted-foreground">{Math.min(i + 1, items!.length)} / {items!.length}</span>} />
        {/* 위 가운데 친구의 칩이 진행 막대를 가리지 않게 */}
        {buddyPos === 'top' && buddyShow === 'always' && <div aria-hidden className="h-8 shrink-0" />}
        <div className="px-4">
          <Progress value={i / items!.length} />
        </div>
        <SwipeCard
          key={i}
          // 맞았어요·틀렸어요는 단추가 늘 보이게. 스와이프를 쓰던 사람은 밀어도 되게
          mode={inputStyle === 'swipe' || inputStyle === 'both' ? 'both' : 'buttons'}
          enabled={flipped}
          onTap={() => setFlipped(true)}
          labels={{ left: '틀렸어요', right: '맞았어요' }}
          tones={{ left: 'outline', right: 'default' }}
          onSwipe={(dir) => answer(dir === 'right')}
          footer={
            flipped ? undefined : (
              <div className="flex gap-2">
                <Button size="lg" variant="outline" className="flex-1" onClick={() => answer(false)}>
                  모름
                </Button>
                <Button size="lg" className="flex-[2]" onClick={() => setFlipped(true)}>
                  <Eye /> 뜻 보기
                </Button>
              </div>
            )
          }
        >
          <div className="flex flex-1 flex-col items-start justify-center gap-4 p-6">
            <p className="font-word text-5xl font-bold tracking-wide" style={fitWord(w.lemma, 48, 96)}>{w.lemma}</p>
            {flipped ? (
              <div className="card-in flex flex-col items-start gap-2">
                <PosTag pos={w.pos} />
                <p className="text-xl leading-8 font-semibold break-keep">{w.ko}</p>
                <p className="text-sm text-muted-foreground">떠올린 뜻과 같았나요?</p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">뜻을 떠올린 다음 뒤집어 보세요</p>
            )}
          </div>
        </SwipeCard>
      </div>
    )
  }
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title={copy.title} onBack={onExit} right={<span className="pr-3 text-sm text-muted-foreground">{Math.min(i + 1, items!.length)} / {items!.length}</span>} />
      <div className="px-4">
        <Progress value={i / items!.length} />
      </div>
      <SwipeCard
        key={i}
        mode={inputStyle}
        labels={{ left: '모름 · 가짜', right: '안다' }}
        tones={{ left: 'outline', right: 'default' }}
        onSwipe={(dir) => answer(dir === 'right')}
      >
        <div className="flex flex-1 flex-col items-center justify-center gap-8 p-6">
          <p className="font-word text-5xl font-bold tracking-wide" style={fitWord(item.text, 48, 96)}>{item.text}</p>
          <div className="w-48">
            <TimerBar total={TIME_LIMIT_MS} left={left} />
          </div>
        </div>
      </SwipeCard>
    </div>
  )
}

function PlacementDone({ r, rank, onExit }: { r: PlacementResult; rank: { before: Rank | null; after: Rank } | null; onExit: () => void }) {
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="어휘량 결과" onBack={onExit} />
      <div className="flex flex-1 flex-col gap-4 px-4 pt-2">
        <Card>
          <CardContent className="flex flex-col gap-3 pt-4">
            {LEVELS.filter((l) => r.levels[l] !== undefined).map((l) => (
              <div key={l} className="flex items-center gap-3">
                <span className="w-8 text-sm font-semibold">{l}</span>
                <Progress value={r.levels[l] ?? 0} className="h-3" />
                <span className="w-12 text-right text-sm tabular-nums">{Math.round((r.levels[l] ?? 0) * 100)}%</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <p className="text-[15px] leading-relaxed">
          <b>{r.startLevel}</b> 단어부터 시작해요.
          {r.estimatedWords !== null && <><br />추정 어휘량은 Oxford 5000 기준 약 <b>{r.estimatedWords.toLocaleString()}</b>개예요.</>}
        </p>
        {r.meaningCheck && (
          <p className="text-sm text-muted-foreground">
            안다고 한 단어 {r.meaningCheck.asked}개 중 뜻까지 맞힌 건 <b className="text-foreground">{r.meaningCheck.correct}개</b>예요.
            <br />
            그만큼 반영해서 계산했어요.
          </p>
        )}
        {rank && <RankDelta before={rank.before} after={rank.after} />}
        <p className="text-sm text-muted-foreground">
          가짜 단어를 안다고 한 비율은 {Math.round(r.falseAlarm * 100)}%예요.
          <br />
          이만큼 점수를 보정했어요.
          {r.falseAlarm > 0.1 && <><br />10%가 넘으니 다음엔 확실할 때만 「안다」를 눌러 보세요.</>}
        </p>
      </div>
      <div className="action-bar">
        <Button size="lg" className="w-full" onClick={onExit}>
          확인
        </Button>
      </div>
    </div>
  )
}

function ScreeningDone({ r, rank, onExit, onDecisions }: { r: ScreeningResult; rank: { before: Rank | null; after: Rank } | null; onExit: () => void; onDecisions?: () => void }) {
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="거르기 결과" onBack={onExit} />
      <div className="flex flex-1 flex-col gap-3 px-4 pt-4 text-[15px] leading-relaxed">
        <Emoji name="party-popper" className="size-20 self-center" />
        <p>
          맞힌 단어 <b>{r.known}</b>개는 아는 단어로 뺐어요.
          <br />
          틀리거나 모른 단어 <b>{r.unknown}</b>개는 「먼저 외울 단어」로 표시했어요. 새 단어를 배울 때 이 단어부터 나와요.
        </p>
        {r.progress && (
          <div className="flex flex-col gap-2 rounded-lg border bg-card px-4 py-3 text-[14px]">
            <div className="flex items-baseline justify-between">
              <span className="font-semibold">단어 1차 분류</span>
              <span className="tabular-nums text-muted-foreground">
                {r.progress.done.toLocaleString()} / {(r.progress.done + r.progress.left).toLocaleString()}
              </span>
            </div>
            <Progress value={(r.progress.done / Math.max(1, r.progress.done + r.progress.left)) * 100} />
            <span className="text-[13px] text-muted-foreground">
              남은 {r.progress.left.toLocaleString()}개 · 먼저 외울 단어 {r.progress.toLearn.toLocaleString()}개
            </span>
          </div>
        )}
        <p className="text-muted-foreground">
          뺀 단어는 {r.checkInDays}일 뒤 뜻 카드로 한 번 더 확인해요.
          {r.falseAlarm > 0.1 && <><br />가짜 단어를 {Math.round(r.falseAlarm * 100)}% 안다고 해서 확인을 앞당겼어요.</>}
        </p>
        {r.asked ? (
          <p className="text-muted-foreground">
            뜻 확인 {r.asked}개 중 <b className="text-foreground">{r.missed}개</b>는 뜻이 헷갈려서 아는 단어로 빼지 않았어요.
            <br />
            다음 학습에서 먼저 나오게 했어요.
          </p>
        ) : null}
        {rank && <RankDelta before={rank.before} after={rank.after} />}
      </div>
      <div className="action-bar flex flex-col gap-2">
        {onDecisions && r.known > 0 && (
          <Button size="lg" variant="outline" className="w-full" onClick={onDecisions}>
            안다고 한 단어 보기 · 고치기
          </Button>
        )}
        <Button size="lg" className="w-full" onClick={onExit}>
          확인
        </Button>
      </div>
    </div>
  )
}
