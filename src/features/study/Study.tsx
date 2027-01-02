import { bgmConfigure } from '@/lib/bgm'
import { Sheet } from '@/components/ui/sheet'
import { invalidateModel, learnerModel } from '@/srs/model'
import { palText } from '@/components/clawd'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { lines } from '@/components/Lines'
import { Check, ChevronDown, MessageCircleQuestion, Repeat2, Star, Undo2, Volume2, VolumeX, X } from 'lucide-react'
import { askClaude, buildQuestion } from '@/lib/askClaude'
import { markTyped, spellAdvice, typoDistance } from '@/lib/spellDiff'
import { Button } from '@/components/ui/button'
import { cn, shuffle } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { TopBar, useScreenTitle } from '@/components/TopBar'
import { db } from '@/db/db'
import type { CardRow, Settings, Word } from '@/data/types'
import { applyReview, askByChoice, buildQueue, dueCounts, easyStrictNow, getSettings, introduceWord, missSpelling, readSettings, pendingChecks, restoreSnapshot, takeSnapshot, onlyEarly, rewindRecall, type QueueItem, type UndoSnapshot } from '@/srs/session'
import { checkDaysOf } from '@/srs/graduate'
import { Rating } from 'ts-fsrs'
import { dayKey, markTodayDone, recordAnswer, recordNewWord, unrecordAnswer, unrecordNewWord, unrecordSession } from '@/srs/streak'
import { Emoji } from '@/components/Emoji'
import { Confetti } from '@/components/Confetti'
import { comboLine, newWordsLine } from '@/data/quotes'
import { isMuted, setMuted, sfx } from '@/lib/sfx'
import { feelSfx } from '@/lib/feelSfx'
import { Burst, Count, Embers, Hero, Rise, Swap, useBeat, useCue } from '@/components/beat/Beat'
import { cues, HERO_HIT } from '@/components/beat/cue'
import { MomentFx, type FxKind } from '@/components/MomentFx'
import { getKV, setKV } from '@/db/db'
import { AutoSpeakMenuItem } from '@/components/AutoSpeak'
import { KiwiStage } from '@/components/KiwiStage'
import { SCENE_DONE, SCENE_REST, SceneArt } from '@/components/SceneArt'
import { StudyBuddy, type BuddyPos, type BuddyReact, type BuddyShow } from '@/components/StudyBuddy'
import { computeRank, type Rank } from '@/srs/rank'
import { RankDelta } from '@/features/rank/RankScreen'
import { ScoreReveal } from '@/features/check/ScoreReveal'
import { autoBackupSoon } from '@/backup/backup'
import { useFoldMoving, winNow } from '@/lib/fold'
import { CardPause, IntroCard, ListeningCard, MeaningCard, SpellChoiceCard, SpellingCard, type CardResult } from './Cards'
import { WordDetail, exampleKey, hasQuizSentence, quizExampleAt, quizExampleKey } from './WordDetail'
import { PosAskView, posAskLine } from './PosAskView'
import { DEEP_ASK_PER_SESSION, POS_ASK_PER_SESSION, fillSenses, loadPosIndex, posFront, siblingPosOf, type PosAsk } from '@/srs/pos'
import { deepStage, takeDeepNews } from '@/srs/depth'
import { answerPosAsk, findPosAsk, uncountPosAsk } from '@/srs/posAsk'
import { TourCoach } from '@/features/tour/TourCoach'
import { fitWord } from '@/lib/fitWord'
import { fineMotion, labOn } from '@/fun/lab'
import { clearHype, hype, onHype } from '@/fun/hype'
import { memoryOf } from '@/fun/memory'
import { FINALE_MIN, commentOf, highlightsOf, type Highlights, type Played } from '@/fun/finale'
import { FinaleBurst, HighlightPanel, LastCardBar } from '@/fun/FinaleStage'
import { BOSS_AFTER, bossSkill, loadBoss, restoreBoss, saveStrike, skipBoss, strike, type BossFight } from '@/fun/boss'
import { loadNext, type LightGo, type NextChoice, type NextPlan } from '@/fun/nextRound'
import { NextSheet } from '@/fun/NextSheet'
import { scrollTop, useStartAtTop } from '@/lib/scrollMemory'
import { WRONG_NOTE, wrongKind } from '@/srs/wrongNote'
import { BossBar, BossIntro, BossResult, type BossFx } from '@/fun/BossStage'
import { HypeChat } from '@/fun/HypeChat'
import { MemePop } from '@/fun/MemePop'
import { speaker } from '@/speech/tts'
import { useBackGuard } from '@/lib/backKey'
import { pictureCue } from '@/srs/picture'
import { QUIZ_MODES, heldBy, quizModeOf, saveQuizMode } from '@/srs/quizMode'
import { headsetOn } from '@/native/audioPack'
import { remindersRoundDone } from '@/native/reminder'
import { widgetRoundDone } from '@/native/widget'
import { muteWithoutHeadset } from '@/lib/headsetRule'
import type { QuizMode } from '@/data/types'
import { afterAnswerStreak, undoRepair } from '@/fun/streakPlus'
import { LabProgress } from '@/fun/LabProgress'
import { BetChip, betAccuracy, clearBetMiss, recordBet, restoreBets, takeBets, type BetSnap } from '@/fun/Bet'
import { Coach, useCoachPick } from '@/fun/Coach'
import { COACH, type CoachId } from '@/fun/coachScripts'
import { PackLevelGuess, PackOpen, RarityLine, saveRarity, startRarity, type Rarity } from '@/fun/Pack'

/** 윗줄 제목. 폭 390 폰에서 단추 셋과 나란히 서려면 다섯 글자까지다 (「빈칸 문장 카드」가 「빈칸 문…」으로 잘렸다, 12/22) */
const SKILL_LABEL = { meaning: '뜻 카드', spelling: '빈칸 문장', listening: '듣고 쓰기', sense: '다른 뜻' } as const
type ReviewItem = Extract<QueueItem, { kind: 'review' }>

/** 윗줄 제목. 답을 본 화면(feedback)에서도 그대로 둔다 — 카드마다 제목이 사라졌다 나타났다 (12/22) */
const titleOf = (x: QueueItem | null | undefined): string => (x?.kind === 'review' ? (x.recall ? '떠올리기' : SKILL_LABEL[x.card.skill]) : x?.kind === 'intro' ? '새 단어' : '')

/** 단계가 바뀔 때 한 번 보여 주는 안내 (새 단어 훑기 시작 / 떠올리기 시작) */
interface Stage {
  emoji: string
  title: string
  sub: string
  /** 보스 등장 화면 */
  boss?: boolean
}

interface Feedback {
  item: Extract<QueueItem, { kind: 'review' }>
  result: CardResult
  leech: boolean
  unlocked: boolean
  /** 자꾸 잊는 단어라 빈칸·듣기 카드를 잠시 쉬게 함 (12/9) */
  paused?: boolean
  /** 단어 채우기에서 틀림: 채점 전에 「뜻은 알았나요?」를 묻는다 */
  askSplit?: boolean
  /** 실험실 「확신 걸기」: 확신을 걸고 틀림 → 정답을 크게 다시 보여 준다 */
  betMiss?: boolean
  /** 이번 공부에서 같은 단어를 똑같이 틀리게 썼다 (12/21: 고친 줄 알고 같은 철자를 다시 넣은 것을 알려 준다) */
  again?: boolean
  /** 보스가 버텼다 */
  bossHeld?: boolean
}

/** 방금 한 답 하나를 되돌리기 위한 기록 */
interface UndoEntry {
  snap: UndoSnapshot
  /** 답한 때 (자정을 넘겨 되돌려도 답한 날의 수에서 뺀다) */
  at: number
  item: QueueItem
  correct?: boolean
  newWord?: boolean
  /** 이 답 전의 연속 정답 수 (되돌리면 그대로) */
  combo?: number
  /** 이 답 전의 연속 오답 수, 이 단어가 이번 판에 틀린 단어였나 (12/24 QA: 되돌려도 그대로라, 잘못 누른 「몰랐음」을 되돌리고 맞히면 「복수 성공」이 떴다) */
  wrongRun?: number
  missed?: boolean
  /** 이 답 전의 확신 걸기 기록 */
  bets?: BetSnap
  /** 확신을 걸고 한 답 */
  bet?: boolean
  requeuedCardId?: string
  /** 이 답 뒤의 「다른 품사 한 번 묻기」가 건드린 다른 단어 (12/23): 같이 되돌린다 */
  also?: UndoSnapshot[]
  /** 이 답 뒤의 물음에 답까지 했다 (되돌리면 오늘 몫에서 뺀다) */
  asked?: boolean
  /** 그 물음으로 아는 단어가 되어 이번 판 줄에서 뺀 새 단어 (되돌리면 다시 세운다) */
  dropped?: QueueItem[]
  /** 이 답이 보스전이었다 */
  boss?: boolean
  /** 하이라이트에 적은 답 */
  played?: boolean
}

interface Summary {
  rank: { before: Rank | null; after: Rank }
  intros: number
  cards: number
  correct: number
  newWords: number
  streak: number
  best: number
  firstToday: boolean
  /** 이번에 최고 연속 기록을 넘었다 */
  record: boolean
  /** 실험실 「확신 걸기」: 이번 판 적중·빗나감, 최근 걸기 정답률 */
  bets?: { won: number; lost: number; acc: { n: number; ok: number } | null }
  /** 도파민 모드 「방송 마무리」 */
  show?: { h: Highlights; boss: BossOut | null }
  /** 도파민 모드 「다음 판 고르기」 */
  next?: { choices: NextChoice[]; tired: boolean } | null
}
/** 이번 판 보스전 결과 */
interface BossOut {
  ok: boolean
  won: boolean
  hp: number
  lemma: string
}

interface StudyProps {
  onExit: () => void
  onDecisions?: () => void
  onMistakes?: () => void
  newCount?: number
  quick?: number
  /** 1분 퀴즈에 낼 카드가 없을 때 학습 시작으로 (12/28) */
  onStudy?: () => void
  /** 「다음 판 고르기」의 가벼운 코너 (지문, 귀 훈련 등) */
  onGo?: (to: LightGo) => void
}

/** 한 판. 「다음 판 고르기」에서 고르면 화면을 떠나지 않고 새 판으로 바꿔 낀다 */
export function Study(p: StudyProps) {
  const [next, setNext] = useState<{ n: number; plan: NextPlan } | null>(null)
  const again = (plan: NextPlan) => {
    setNext((x) => ({ n: (x?.n ?? 0) + 1, plan }))
    scrollTop()
  }
  return <Round key={next?.n ?? 0} {...p} quick={next ? undefined : p.quick} plan={next?.plan} onAgain={again} />
}

function Round({ onExit, onStudy, onDecisions, onMistakes, newCount, quick, onGo, plan, onAgain }: StudyProps & { plan?: NextPlan; onAgain: (plan: NextPlan) => void }) {
  const [queue, setQueue] = useState<QueueItem[] | null>(null)
  const [strictEasy, setStrictEasy] = useState(false)
  const [current, setCurrent] = useState<QueueItem | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  // 이어폰 확인처럼 늦게 풀리는 콜백이 지금 피드백을 보게 (Duet L10)
  const feedbackRef = useRef(feedback)
  feedbackRef.current = feedback
  const [rate, setRate] = useState(0.9)
  const [mode, setMode] = useState<Settings['inputStyle']>('swipe')
  const [hint, setHint] = useState<Settings['clozeHint']>('det')
  // 문제 모양 (12/9): 자동 · 카드만 · 빈칸으로. 위 칩으로 학습 중에도 바꾼다
  const [quiz, setQuiz] = useState<QuizMode>('auto')
  const [pictureQuiz, setPictureQuiz] = useState(false)
  const [quizOpen, setQuizOpen] = useState(false)
  /** 문제 모양 메뉴 윗변 (칩 바로 아래, 12/13: 메뉴를 body 로 옮겨 화면 오른쪽 여백에 맞춤) */
  const [quizMenuTop, setQuizMenuTop] = useState(0)
  // 메뉴를 연 채 접거나 펴면 칩 자리가 바뀌니 다시 잰다 (12/24)
  const quizChip = useRef<HTMLButtonElement>(null)
  const turning = useFoldMoving()
  useEffect(() => {
    if (quizChip.current) setQuizMenuTop(quizChip.current.getBoundingClientRect().bottom + 8)
  }, [turning])
  const [done, setDone] = useState<Summary | null>(null)
  const [undo, setUndo] = useState<UndoEntry | null>(null)
  const [stage, setStage] = useState<Stage | null>(null)
  // 다른 품사 한 번 묻기 (12/23, srs/pos.ts): 대표 뜻이 단단해진 복습 바로 뒤에 한 장. 한 판에 몇 장까지만
  const [posAsk, setPosAsk] = useState<{ word: Word; ask: PosAsk } | null>(null)
  const posAskOn = useRef(true)
  /** 나머지 뜻을 배우는 때인가 (12/31, srs/depth.ts): 그때만 뜻을 묻고, 그 전에는 품사만 다른 같은 뜻의 줄만 묻는다 */
  const posAskDeep = useRef(false)
  const posAsks = useRef(0)
  /** 이번 판에 답까지 한 물음 수 (저장하지 않고 나가면 오늘 몫에서 뺀다) */
  const posAnswered = useRef(0)
  const [askExit, setAskExit] = useState(false)
  // 실험실 「하루 팩 열기」: 지금 찢을 팩, 뒤집은 카드, 이번 판 카드 등급·바퀴 순서
  const [pack, setPack] = useState<{ words: Word[]; rarity: Record<string, Rarity> } | null>(null)
  const [flipped, setFlipped] = useState<string | null>(null)
  const rarityRef = useRef<Record<string, Rarity>>({})
  const roundIds = useRef<string[]>([])
  // 실험실 「확신 걸기」: 건 카드 · 이미 건드려서(뒤집기·쓰기) 못 거는 카드
  const [betId, setBetIdState] = useState<string | null>(null)
  const betRef = useRef<string | null>(null)
  const setBetId = (id: string | null) => {
    betRef.current = id
    setBetIdState(id)
  }
  const [lockedId, setLockedId] = useState<string | null>(null)
  /** 풀 카드가 하나도 없었다 (오늘 완료로 치지 않는다) */
  const [empty, setEmpty] = useState(false)
  // 작은 성취감: 연속 정답, 맞음/틀림 반짝, 알림 띠
  const combo = useRef(0)
  const [spellDiff, setSpellDiff] = useState(true)
  // 체감 난이도: 연속 오답 수, 마지막으로 도전 카드를 낸 연속 정답 수
  const wrongRun = useRef(0)
  const challenged = useRef(0)
  // 도파민 모드 「주접 채팅」: 이번 판에 틀린 단어 (다시 맞히면 「복수 성공」)
  const missed = useRef(new Set<string>())
  // 도파민 모드 「보스전」: 오늘 붙을 보스, 지금 붙고 있는 단어, 결과 연출
  const bossRef = useRef<BossFight | null>(null)
  const [bossOn, setBossOn] = useState<string | null>(null)
  const [bossFx, setBossFx] = useState<BossFx | null>(null)
  const bossOut = useRef<BossOut | null>(null)
  // 도파민 모드 「방송 마무리」: 채점한 답 차례, 가장 크게 터진 순간의 댓글, 마지막 한 장 축포(한 판에 한 번)
  const plays = useRef<Played[]>([])
  const comment = useRef<ReturnType<typeof commentOf>>(null)
  const [fever, setFever] = useState(false)
  const feverT = useRef<number | undefined>(undefined)
  useEffect(() => {
    const off = onHype((s) => {
      const c = labOn('finale') && labOn('hype') ? commentOf(s) : null
      if (c && c.score >= (comment.current?.score ?? 0)) comment.current = c
    })
    return () => {
      off()
      clearTimeout(feverT.current)
      clearTimeout(feverOff.current)
    }
  }, [])
  /** 마지막 한 장을 맞힘: 잠깐 조용해졌다가 한꺼번에 터진다 */
  /** 축포가 터지고 끝 화면으로 넘어가기까지 (조용해졌다가 터지기까지 0.4초 + 볼 시간) */
  const FEVER_MS = 2400
  const feverAt = useRef(0)
  const feverOff = useRef<number | undefined>(undefined)
  const lastCheer = (cheerOn: () => void) => {
    clearHype()
    setFever(true)
    feverAt.current = Date.now()
    clearTimeout(feverT.current)
    feverT.current = window.setTimeout(cheerOn, 400)
    // 축포가 끝나면 표시를 내린다 (12/24 QA: 답 화면을 읽고 「다음」을 누르면, 이미 끝난 축포를 2.4초 더 기다리는 동안 빈 화면이 보였다)
    clearTimeout(feverOff.current)
    feverOff.current = window.setTimeout(() => setFever(false), FEVER_MS)
  }
  /** 보스에게 한 방. 하루 한 번이라 붙고 나면 바로 끈다 */
  const strikeBoss = async (ok: boolean) => {
    const f = bossRef.current!
    const { next, won } = strike(f.state, ok, dayKey())
    f.state = next
    bossOut.current = { ok, won, hp: next.hp, lemma: f.word.lemma }
    setBossOn(null)
    setBossFx({ id: Date.now(), ok, won, hp: next.hp })
    hype({ t: 'boss', w: f.word.lemma, ok, won })
    await saveStrike(f, next, won)
  }
  // fx = 정답 표시 둘레에 뜨는 순간 효과 (12/25, components/MomentFx.tsx), n = 연속 정답 수
  const [flash, setFlash] = useState<{ ok: boolean; id: number; fx: FxKind; n?: number } | null>(null)
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null)
  const [soundOff, setSoundOff] = useState(isMuted())
  const cheer = (text: string) => setToast({ text, id: Date.now() })
  // 떠 있는 친구: 맞힘·틀림·연속 정답에 반응 (설정에서 위치·나오는 때)
  const [buddy, setBuddy] = useState<BuddyReact | undefined>()
  // 지침 알림 (srs/model.ts 의 지치는 지점)
  const fatigueAt = useRef<number | null>(null)
  const recent = useRef<boolean[]>([])
  const answered = useRef(0)
  const nudged = useRef(false)
  const [buddyPos, setBuddyPos] = useState<BuddyPos>('top')
  const [buddyShow, setBuddyShow] = useState<BuddyShow>('always')
  useEffect(() => {
    const t = setTimeout(() => setBuddy({ pool: 'cheer', id: Date.now(), text: '👋 같이 해요' }), 1200)
    return () => clearTimeout(t)
  }, [])
  const applySound = (m: boolean) => {
    setSoundOff(m)
    setMuted(m)
    bgmConfigure({ muted: m })
    // 끄는 순간 읽던 발음도 끊는다 (12/28: 예문은 끝까지 났다)
    if (m) speaker.stop()
  }
  /** 소리를 끌 때 (12/9): 풀던 듣기 카드는 목록에 돌려놓고, 미루는 듣기 장수를 알린다 */
  const silenceNote = (why: string, always: boolean) => {
    const cur = current
    // 옛 렌더의 feedback 이 아니라 지금 것 (Duet L10: 이어폰 확인이 답한 뒤에 풀리면 채점한 듣기 카드를 목록에 다시 넣었다)
    const back = !feedbackRef.current && cur?.kind === 'review' && cur.card.skill === 'listening'
    if (back) {
      setQueue((q) => [cur, ...(q ?? [])])
      setCurrent(null)
    }
    const n = (queue ?? []).filter((q) => q.kind === 'review' && q.card.skill === 'listening').length + (back ? 1 : 0)
    if (n) cheer(`${why}. 듣기 ${n}장은 다음으로 미뤄요`)
    else if (always) cheer(why)
  }
  const toggleSound = async () => {
    const m = !soundOff
    autoMuted.current = false
    applySound(m)
    if (m) silenceNote('소리를 껐어요', false)
    const cur = await getKV<Partial<Settings>>('settings', {})
    await setKV('settings', { ...cur, muted: m })
  }
  // 이어폰 (12/9): 시작할 때와 카드마다 연결을 보고, 빠지면 소리를 끄고 다시 끼면 켠다. 직접 끈 소리는 건드리지 않는다
  const autoMuted = useRef(false)
  const lastHs = useRef<boolean | null>(null)
  const byHeadset = useRef(false)
  /** 지금 이어폰이 없으면 소리를 끌지: 「저녁에는 소리 켜 두기」 시간이면 끄지 않는다 (공부하다 그 시각을 넘길 수 있어 그때그때 본다) */
  const muteRule = useRef<() => boolean>(() => true)
  useEffect(() => {
    if (!current || !byHeadset.current) return
    let gone = false
    void headsetOn().then((hs) => {
      if (gone || hs === null || hs === lastHs.current) return
      lastHs.current = hs
      if (!hs && !soundOff && muteRule.current()) {
        autoMuted.current = true
        applySound(true)
        silenceNote('이어폰이 빠져서 소리를 껐어요', true)
      } else if (hs && autoMuted.current) {
        autoMuted.current = false
        applySound(false)
        cheer('이어폰이 연결돼서 소리를 켰어요')
      }
    })
    return () => {
      gone = true
    }
  }, [current]) // eslint-disable-line react-hooks/exhaustive-deps
  // 이어폰 때문에 끈 소리는 나갈 때 되돌린다 (설정의 「소리 끄고 시작하기」와 따로)
  useEffect(
    () => () => {
      if (autoMuted.current) {
        setMuted(false)
        bgmConfigure({ muted: false })
      }
    },
    [],
  )
  /** 맞음·틀림 소리와 연속 정답 */
  /** hard = 겨우 맞힘 (12/25): 정답 소리 대신 「휴」 하는 소리와 몸짓 */
  const reward = (ok: boolean, hard = false) => {
    const id = Date.now()
    const say = (xs: string[]) => xs[Math.floor(Math.random() * xs.length)]
    // 지친 것 같으면 한 번만 쉬자고 (내 패턴의 지치는 지점, 모르면 40장)
    recent.current = [...recent.current.slice(-7), ok]
    answered.current++
    if (!nudged.current && answered.current >= (fatigueAt.current ?? 40) && recent.current.length >= 8 && recent.current.filter(Boolean).length / 8 < 0.6) {
      nudged.current = true
      setTimeout(() => {
        cheer('😮‍💨 좀 지쳤나 봐요. 여기서 끊어도 괜찮아요')
        setBuddy({ pool: 'sorry', id: Date.now(), text: '😮‍💨 쉬었다 해요' })
      }, 900)
    }
    if (!ok) {
      setFlash({ ok, id, fx: 'wrong' })
      combo.current = 0
      wrongRun.current++
      sfx.wrong()
      setBuddy({ pool: 'sorry', id: Date.now(), text: say(['😅 아깝다', '🙂 괜찮아요', '🔁 곧 다시 나와요', '💪 다음엔 맞혀요']) })
      return
    }
    wrongRun.current = 0
    combo.current++
    const n = combo.current
    if (n >= 3 && (n === 3 || n % 5 === 0)) {
      setFlash({ ok, id, fx: 'combo', n })
      sfx.combo(n)
      cheer(comboLine(n))
      setBuddy({ pool: 'combo', id: Date.now(), text: `🔥 ${n}연속!` })
    } else if (hard) {
      setFlash({ ok, id, fx: 'relief' })
      feelSfx.cue('relief')
      setBuddy({ pool: 'relief', id: Date.now(), text: say(['😌 휴, 맞았다', '🙂 겨우 기억났네요', '👍 뜻은 알았어요', '🌱 다음엔 더 쉬워요']) })
    } else {
      setFlash({ ok, id, fx: 'correct' })
      sfx.correct()
      setBuddy({ pool: 'cheer', id: Date.now(), text: say(['🎉 정답!', '👍 좋아요', '✨ 기억났네요', '💯 바로 그거', '😎 잘하고 있어요']) })
    }
  }
  const busy = useRef(false)
  /** 한 판 끝내기는 한 번만 (12/14 S8: 「점수 계산 중…」에 윗줄 단추를 누르면 두 번 불려 팡파르 · 오늘 완료가 두 번 났다) */
  const finishing = useRef(false)
  /**
   * 마지막 답 뒤 끝 화면으로 넘어가기까지 잠깐 기다리는 타이머 (12/20 UX14). 그동안 위 「되돌리기」가 살아 있어
   * 판의 마지막 답도 다른 답처럼 되돌릴 수 있다. finish() 가 남기는 것(오늘 완료·최고 연속·백업)은 기다린 뒤에만 생긴다
   */
  const finishT = useRef<number | null>(null)
  const FINISH_DELAY = 1200
  /** 끝 화면을 기다리던 중에 나가기 창을 열었는지 (12/24 QA F2: 창이 떠 있는 동안 타이머가 돌아 끝 화면이 창을 덮고, 「저장하지 않고 나가기」를 눌러도 오늘 완료가 남았다) */
  const finishPaused = useRef(false)
  /** 나가기 창이 떠 있나 (타이머·효과 안에서 지금 값을 보려고) */
  const askExitRef = useRef(false)
  askExitRef.current = askExit
  const cancelFinish = () => {
    if (finishT.current === null) return false
    window.clearTimeout(finishT.current)
    finishT.current = null
    return true
  }
  const armFinish = (wait = FINISH_DELAY) => {
    cancelFinish()
    if (discarding.current) return
    // 나가기 창이 떠 있으면 걸지 않고 창이 닫힐 때로 미룬다 (12/24 QA J1: 답 화면이 저절로 넘어가며 창 뒤에서 끝내기가 걸렸다)
    if (askExitRef.current) {
      finishPaused.current = true
      return
    }
    finishT.current = window.setTimeout(() => {
      finishT.current = null
      void finish()
    }, wait)
  }
  /** 기다리는 「알아요」 확인 카드 수 — 한 번만 읽고 센다 (12/14 A9: 「알아요」마다 앞으로 올 카드를 전부 훑었다. 거르기 화면과 같은 방식) */
  const pendingRef = useRef<number | null>(null)
  // 나갈 때 읽던 발음을 멈춘다 (12/14 S5: 홈에서도 예문을 끝까지 읽었다)
  useEffect(() => () => speaker.stop(), [])
  // 기다리는 동안 화면을 떠나면 끝내기도 하지 않는다 (나가기 단추 쪽에서 따로 챙긴다)
  useEffect(() => () => void cancelFinish(), []) // eslint-disable-line react-hooks/exhaustive-deps
  /** 판 번호 = 이 화면을 연 시각 (답 기록 LogRow.sess, 12/9) */
  const sessId = useRef(Date.now())
  /** 이번 판에서 처음 답한(새 단어를 외우기로 한) 때. 자정을 넘겨 끝내도 시작한 날의 연속 기록이 이어지게 (12/27) */
  const firstAt = useRef<number | undefined>(undefined)
  const rankBefore = useRef<Rank | null>(null)
  const stats = useRef({ cards: 0, correct: 0, newWords: 0, intros: 0, total: 0, known: 0, betWon: 0, betLost: 0 })
  // 도파민 모드 클라드 코치: 기능을 처음 만나는 그 자리에서 하나씩 (팩 → 카드 뒷면 → 확신 → 진행 막대)
  const showingBack = !stage && !feedback && current?.kind === 'intro' && !!rarityRef.current[current.word.id] && !!current.word.level && flipped !== current.word.id
  const [doneCoached, setDoneCoached] = useState(false)
  const [coachId, closeCoach] = useCoachPick([
    !!stage && !!pack && 'pack',
    showingBack && 'pack-level',
    !stage && !feedback && current?.kind === 'review' && labOn('bet') && lockedId !== current.card.id && 'bet',
    !stage && !feedback && !!current && labOn('progress') && stats.current.cards + stats.current.intros >= 1 && 'progress',
    !stage && !feedback && !!current && labOn('hype') && stats.current.cards + stats.current.intros >= 1 && 'hype',
    !stage && !feedback && !!current && labOn('meme') && stats.current.cards + stats.current.intros >= 2 && 'meme',
    !!stage?.boss && 'boss',
    !!done?.show && 'finale',
    // 끝 화면 안내는 한 번에 하나만: 방송 마무리를 방금 설명했으면 다음 판에
    !!done?.next && !doneCoached && 'next',
  ])
  /** 카드가 가려져 있다: 나가기 창, 문제 모양 메뉴, 클라드 안내. 그동안 카드 시계를 세운다
   *  (12/24 QA: 안내가 카드를 덮은 동안에도 시간이 흘러, 처음 보는 안내를 읽는 사이 「빈칸 문장」 20초가 지나 빈 답으로 넘어갔다) */
  const cardCovered = askExit || quizOpen || !!coachId
  /** 이번 바퀴에서 「외울게요」 한 단어의 뜻 카드 (바퀴가 끝나면 섞어서 낸다) */
  const pendingRecall = useRef<ReviewItem[]>([])
  /** 판 끝에 채점 없이 한 번 더 볼 카드 (틀렸는데 같은 판에 다시 안 나온 것, 12/10 S1) */
  const practiceLater = useRef<ReviewItem[]>([])
  const lastKind = useRef<QueueItem['kind'] | null>(null)
  /** 이번 판에서 처음 건드리기 직전의 단어 상태 (저장하지 않고 나가기용) */
  const sessionSnaps = useRef(new Map<string, UndoSnapshot>())
  /** 이번 판 첫 답 전의 확신 걸기 기록 (저장하지 않고 나가기용) */
  const betStart = useRef<BetSnap | null>(null)
  /** 어제 되살리기를 적는 중인 일: 되돌리기 전에 끝나기를 기다린다 */
  const streakWork = useRef<Promise<unknown>>(Promise.resolve())
  const remember = (snap: UndoSnapshot) => {
    if (!sessionSnaps.current.has(snap.wordId)) sessionSnaps.current.set(snap.wordId, snap)
  }

  /** 저장된 카드를 읽지 못함: 「불러오는 중…」에 멈추지 않고 알린다 (12/28) */
  const [loadFailed, setLoadFailed] = useState(false)
  useEffect(() => {
    let stale = false // 늦게 도착한 목록이 진행 중인 목록을 덮어쓰지 않게
    ;(async () => {
      const s = await getSettings()
      void computeRank().then((r) => (rankBefore.current = r))
      // 「바로 앎」 판정을 조일지: 최근 90일 기록에서 Easy 뒤 다음 복습 정답률이 낮으면, 한 번 켜지면 유지 (12/9 C5 · 12/10)
      // 첫 카드가 뜬 다음에 센다: 기록을 읽느라 첫 카드가 늦지 않게 (12/28)
      setTimeout(() => stale || void easyStrictNow().then((on) => !stale && setStrictEasy(on)), 1200)
      setRate(s.speechRate)
      setMode(s.inputStyle)
      setMuted(!!s.muted)
      setSoundOff(!!s.muted)
      // 이어폰이 없으면 소리를 끄고 시작 (안드로이드 앱, 설정 「이어폰 없으면 소리 끄기」)
      // 12/10 P4: 소리 상태를 줄 세우기 전에 본다 — 미룰 듣기 카드가 그 단어의 빈칸 카드 자리를 차지하지 않게
      let silent = !!s.muted
      byHeadset.current = s.soundByHeadset !== false
      muteRule.current = () => muteWithoutHeadset(s)
      if (byHeadset.current) {
        const hs = await headsetOn()
        if (stale) return
        lastHs.current = hs
        if (hs === false && !s.muted && muteRule.current()) {
          autoMuted.current = true
          silent = true
          applySound(true)
          cheer('이어폰이 없어서 소리를 끄고 시작해요')
        }
      }
      // 나머지 뜻을 배우는 때인지 판을 짜기 전에 본다: 방금 열렸으면 쉬던 「다른 뜻」 카드가 이번 판부터 나온다 (12/31)
      const stage = await deepStage(s).catch(() => null)
      if (stale) return
      const q = await buildQueue(Date.now(), quick ? { limit: quick, silent } : { newCount, silent, plan })
      // 카드 앞면의 품사 표시가 기다리지 않게 표제어별 품사를 먼저 읽어 둔다. 1분 퀴즈에서는 묻지 않는다 (짧게 끝나는 판)
      await loadPosIndex().catch(() => undefined)
      posAskOn.current = (stage ? stage.mode !== 'off' : s.posAsk !== false) && !quick
      posAskDeep.current = !!stage?.open
      // 1분 퀴즈에서는 묻지 않으니 다음 판에 알린다
      if (!quick && stage?.open && stage.mode === 'goal' && (await takeDeepNews())) cheer('목표 진도를 채웠어요! 이제 나머지 뜻도 자주 쓰는 것부터 하나씩 물어볼게요')
      if (stale) return
      if (labOn('boss')) bossRef.current = await loadBoss(q, { quiz: quizModeOf(s), silent, quick: !!quick, hasSentence: hasQuizSentence }).catch(() => null)
      if (stale) return
      setSpellDiff(s.showSpellDiff !== false)
      setHint(s.clozeHint ?? 'det')
      setQuiz(quizModeOf(s))
      setPictureQuiz(!!s.pictureQuiz)
      void learnerModel(s).then((m) => (fatigueAt.current = m.fatigueAt))
      setBuddyPos(s.buddyPos ?? 'top')
      setBuddyShow(s.buddyShow ?? 'always')
      const qm = quizModeOf(s)
      stats.current.total = q.filter((x) => x.kind !== 'recall' && !(x.kind === 'review' && heldBy(qm, x.card.skill, silent))).length
      heldAt.current = { quiz: qm, soundOff: silent }
      setQueue(q)
    })().catch((e) => {
      console.warn('공부할 카드를 불러오지 못했다', e)
      if (!stale) setLoadFailed(true)
    })
    return () => {
      stale = true
    }
  }, [])

  /**
   * 진행 막대의 전체 수는 미뤄 둔 카드를 빼고 센다. 판 중에 소리를 켜고 끄거나 문제 모양을 바꾸면 그만큼 고친다
   * (12/24 QA J2: 소리를 켜고 듣기 카드를 풀면 막대가 0% 에 머물거나, 끄면 끝까지 안 찼다)
   */
  const heldAt = useRef<{ quiz: QuizMode; soundOff: boolean } | null>(null)
  useEffect(() => {
    const prev = heldAt.current
    if (!prev || !queue || (prev.quiz === quiz && prev.soundOff === soundOff)) return
    let d = 0
    for (const x of current ? [...queue, current] : queue)
      if (x.kind === 'review' && !x.practice) d += Number(heldBy(prev.quiz, x.card.skill, prev.soundOff)) - Number(heldBy(quiz, x.card.skill, soundOff))
    stats.current.total += d
    heldAt.current = { quiz, soundOff }
  }, [quiz, soundOff, queue, current])

  /** 보스가 오늘 복습에 없어 따로 내는 문제를, 지금 소리와 문제 모양에서 낼 수 있는 방식으로 맞춘다 (바꿀 것이 없으면 그대로) */
  const bossExtraNow = (f: BossFight): QueueItem | null => {
    const x = f.extra
    if (!x || x.kind !== 'review') return x
    const skill = bossSkill(f.state.hp, { quiz, silent: soundOff, sentence: hasQuizSentence(f.word) })
    return skill === x.card.skill ? x : { ...x, card: { ...x.card, skill } }
  }

  // 다음 카드 고르기: 지금 나올 수 있는 카드 먼저, 없으면 가장 빠른 카드
  useEffect(() => {
    if (!queue || current || feedback || done || stage || empty || posAsk) return
    // 끝내기를 기다리는 중에 소리를 켜거나 문제 모양을 바꿔 카드가 다시 생기면 끝내지 않는다 (아래에서 필요하면 다시 건다)
    cancelFinish()
    // 카드만: 빈칸 문장·듣기 카드는 목록에 둔 채 건너뛴다 (다시 「자동」으로 바꾸면 이어서 나온다)
    const held = (q: QueueItem) => q.kind === 'review' && heldBy(quiz, q.card.skill, soundOff)
    const now0 = Date.now()
    const live = queue.filter((q) => !held(q))
    // 남은 게 모두 조금 뒤(1분·10분)에 다시 낼 카드면 기다리지 않고 판 끝 「한 번 더」로 돌린다. 채점은 다음 공부에서
    // (복습일이 몇 분 뒤라 다음 판 맨 앞에 나온다). 12/10 S1 은 한 장 남았을 때만이라, 판 끝에 두 장 넘게 틀리면
    // 몇 초 전에 정답을 본 카드를 바로 다시 채점했다 (12/22 사용자 결정, Duet L5. 맞힌 카드는 첫 답부터 며칠 뒤로 가서 여기 안 온다)
    const early = onlyEarly(live, now0)
    if (early.length) {
      practiceLater.current.push(...early.map((q) => ({ ...q, notBefore: 0, practice: true })))
      stats.current.total -= early.length // 채점하지 않으니 진행 막대에서 뺀다
      const gone = new Set<QueueItem>(early)
      setQueue(queue.filter((q) => !gone.has(q)))
      return
    }
    // 도파민 모드 「보스전」: 몸이 풀린 뒤(10장) 또는 판 끝에 나타난다. 새 단어 바퀴 중간에는 끼어들지 않는다
    const fight = bossRef.current
    if (fight && !fight.met) {
      const mine = live.find((q) => q.kind === 'review' && !q.recall && !q.practice && q.card.skill !== 'sense' && q.card.wordId === fight.word.id)
      const nextUp = live.find((q) => q.kind !== 'review' || q.notBefore <= now0)
      const n = stats.current.cards + stats.current.intros
      const midRound = nextUp?.kind === 'recall' || (nextUp?.kind === 'review' && !!nextUp.recall) || (nextUp?.kind === 'intro' && lastKind.current === 'intro')
      // 따로 내는 문제는 지금 소리와 문제 모양에 맞춘다 (12/24 QA: 판 도중 소리를 끄거나 「카드만」으로 바꾸면
      // 미뤄지는 종류가 되어, 등장 안내만 뜨고 「붙어 보기」를 눌러도 문제가 나오지 않았다)
      const extra = bossExtraNow(fight)
      const boss = mine ?? extra
      if (boss && ((mine && nextUp === mine) || (n > 0 && !midRound && (n >= BOSS_AFTER || !live.length)))) {
        const old = fight.extra
        fight.extra = extra
        fight.met = true
        lastKind.current = 'review'
        setBossOn(fight.word.id)
        // 앞 카드의 채팅을 걷고 조용해진 다음 쿵 떨어진다
        clearHype()
        setStage({ emoji: '', title: '', sub: '', boss: true })
        setQueue([boss, ...queue.filter((q) => q !== boss && q !== old)])
        return
      }
    }
    // 붙기로 한 뒤에 소리를 끄거나 「카드만」으로 바꿔 따로 낸 보스 문제가 미뤄졌으면, 지금 낼 수 있는 방식으로 바꿔 낸다
    if (fight?.met && bossOn && fight.extra && held(fight.extra) && queue.includes(fight.extra)) {
      const old = fight.extra
      const swapped = bossExtraNow(fight)
      if (swapped && swapped !== old) {
        fight.extra = swapped
        setQueue(queue.map((q) => (q === old ? swapped : q)))
        return
      }
    }
    // 판 끝: 이번 판에 틀렸는데 같은 판에 다시 안 나온 카드를 채점 없이 한 번 더 (12/10 S1, 사용자 결정 ③)
    // 지금 미뤄 둔 종류(소리 끔·이어폰 없음·카드만의 듣기·빈칸)는 빼고 꺼낸다 (12/24 QA F3: 그것뿐이면 안내만 뜨고 카드 없이 끝났다)
    const again = practiceLater.current.filter((q: QueueItem) => !held(q))
    if (!live.length && again.length) {
      practiceLater.current = practiceLater.current.filter(held)
      sfx.stage()
      setStage({ emoji: 'light-bulb', title: `틀린 ${again.length}개, 한 번 더 떠올려 봐요`, sub: '채점 없이 한 번 더 봐요. 기록과 복습 날짜는 그대로예요. 채점은 다음 공부에서 해요.' })
      lastKind.current = 'review'
      setQueue([...again, ...queue])
      return
    }
    if (!queue.some((q) => !held(q))) {
      // 아무것도 안 풀었으면 끝 화면(연속 학습 기록) 대신 「지금 풀 카드가 없어요」
      if (stats.current.cards + stats.current.intros === 0) setEmpty(true)
      // 방금 한 답을 되돌릴 수 있으면 끝 화면은 잠깐 뒤에 (12/20 UX14: 마지막 답만 되돌릴 수 없었다)
      // 보스를 막 쓰러뜨렸으면 그 장면을 다 보고 끝 화면으로
      else if (bossFx) armFinish(bossFx.won ? 2200 : 1500)
      // 마지막 한 장 축포도 (조용해졌다가 터지기까지 0.4초 + 볼 시간)
      else if (fever) armFinish(Math.max(FINISH_DELAY, FEVER_MS - (Date.now() - feverAt.current)))
      else if (undo) armFinish()
      else if (askExitRef.current) finishPaused.current = true
      else void finish()
      return
    }
    const now = Date.now()
    let idx = queue.findIndex((q) => !held(q) && (q.kind !== 'review' || q.notBefore <= now))
    if (idx < 0) idx = queue.findIndex((q) => !held(q))
    const fightIdx = bossOn ? queue.findIndex((q) => !held(q) && q.kind === 'review' && q.card.wordId === bossOn && q.card.skill !== 'sense') : -1
    if (fightIdx >= 0) idx = fightIdx
    // 체감 난이도 (말해보카 「아슬아슬하게 아는 단어」): 연속 3번 틀리면 기억이 가장 단단한 카드로 숨 고르기,
    // 연속 6번 맞히면 가장 어려운 카드로 도전. 복습 카드끼리만 순서를 바꾼다 (새 단어 바퀴는 그대로)
    else if (queue[idx].kind === 'review') {
      // 아직 나타나지 않은 보스 단어의 카드는 순서 바꾸기에서 뺀다 (12/24 QA: 「도전」이 가장 어려운 카드로 그 단어를 골라,
      // 등장 안내도 체력 줄도 없이 여느 카드로 풀렸고 그날 보스는 나타나지 않았다)
      const waiting = fight && !fight.met ? fight.word.id : null
      const ready = queue.flatMap((q, i) => (q.kind === 'review' && !held(q) && q.notBefore <= now && !(waiting && q.card.wordId === waiting && q.card.skill !== 'sense') ? [{ q, i }] : []))
      if (ready.length > 1 && wrongRun.current >= 3) {
        idx = ready.reduce((a, b) => (b.q.card.fsrs.stability > a.q.card.fsrs.stability ? b : a)).i
        wrongRun.current = 0
        cheer('숨 고르기: 조금 쉬운 카드를 하나 낼게요')
      } else if (ready.length > 1 && combo.current >= 6 && combo.current % 6 === 0 && challenged.current !== combo.current) {
        idx = ready.reduce((a, b) => (b.q.card.fsrs.difficulty > a.q.card.fsrs.difficulty ? b : a)).i
        challenged.current = combo.current
        cheer('잘 풀리네요! 어려운 카드 하나 도전해요')
      }
    }
    const item = queue[idx]
    const rest = queue.filter((_, i) => i !== idx)
    if (item.kind === 'recall') {
      // 바퀴 끝: 방금 「외울게요」 한 단어를 섞어서 떠올리기
      const rec = shuffle(pendingRecall.current)
      pendingRecall.current = []
      if (rec.length) sfx.stage()
      if (rec.length) setStage({ emoji: 'brain', title: `방금 본 ${rec.length}개, 기억나요?`, sub: '뜻을 떠올린 다음 넘겨서 확인해요. 틀려도 괜찮아요. 조금 뒤에 다시 만나요.' })
      lastKind.current = 'recall'
      setQueue([...rec, ...rest])
      return
    }
    if (item.kind === 'intro' && lastKind.current !== 'intro') {
      // 새 바퀴 시작
      const n = rest.findIndex((x) => x.kind === 'recall')
      // 미뤄 둔 복습 카드(소리 끔·카드만)가 새 단어 앞에 남아 있어도 새 단어만 센다 (12/24 QA J4: 20개를 「26개」라고 했다)
      const head = rest.slice(0, n < 0 ? rest.length : n)
      const count = head.filter((x: QueueItem) => x.kind === 'intro').length + 1
      if (labOn('pack')) {
        const words = [item.word, ...head.flatMap((x) => (x.kind === 'intro' ? [x.word] : []))]
        const rarity = startRarity(words)
        Object.assign(rarityRef.current, rarity)
        roundIds.current = words.map((w) => w.id)
        setPack({ words, rarity })
      }
      sfx.stage()
      setStage({ emoji: 'eyes', title: `새 단어 ${count}개, 먼저 훑어볼게요`, sub: '단어만 보고 뜻이 떠오르면 「알 것 같아요」, 아니면 「모르겠어요」를 골라요. 뜻은 고른 다음에 짠 하고 보여 줘요.' })
    }
    lastKind.current = item.kind
    setCurrent(item)
    scrollTop() // 앞 카드에서 내려 둔 만큼이 새 카드에 남지 않게 (12/27)
    setQueue(rest)
  }, [queue, current, feedback, done, stage, empty, quiz, soundOff, posAsk]) // eslint-disable-line react-hooks/exhaustive-deps

  /** 학습 중 문제 모양 바꾸기: 다음 공부 기본값으로도 남긴다 */
  const changeQuiz = (m: QuizMode) => {
    setQuizOpen(false)
    if (m === quiz) return
    setQuiz(m)
    void saveQuizMode(m)
    if (m !== 'card') return
    // 풀던 카드가 빈칸·듣기면 목록에 돌려놓고 다음 카드로
    const back = !feedback && current?.kind === 'review' && heldBy('card', current.card.skill)
    if (back) {
      setQueue((q) => [current, ...(q ?? [])])
      setCurrent(null)
    }
    const n = (queue ?? []).filter((q) => q.kind === 'review' && heldBy('card', q.card.skill)).length + (back ? 1 : 0)
    if (n) cheer(`빈칸, 듣기 ${n}장은 다음 공부로 미뤄요`)
  }

  // 휴대폰 뒤로 가기도 「나갈까요?」를 묻는다
  const discarding = useRef(false)
  const exitRef = useRef<() => void>(() => {})
  useBackGuard(() => exitRef.current())
  // 문제 모양 메뉴 (Duet U4): 열려 있으면 뒤로 키·Esc 는 메뉴만 닫고, 열 때 고른 항목으로 초점 (예전엔 뒤로 키가 메뉴를 둔 채 「나갈까요?」를 열었다)
  useBackGuard(quizOpen ? () => setQuizOpen(false) : undefined)
  useEffect(() => {
    if (!quizOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setQuizOpen(false)
    window.addEventListener('keydown', onKey)
    const f = requestAnimationFrame(() => document.querySelector<HTMLElement>('[role="menu"][aria-label="문제 모양"] [role="menuitemradio"][aria-checked="true"]')?.focus())
    return () => {
      window.removeEventListener('keydown', onKey)
      cancelAnimationFrame(f)
    }
  }, [quizOpen])
  const touched = () => stats.current.cards + stats.current.intros > 0
  exitRef.current = () => {
    // 「뜻은 알았나요?」를 묻는 중인 답은 아직 기록 전이라, 첫 카드여도 나가기 창을 띄운다 (12/24 QA J5)
    if (done || (!touched() && !feedback?.askSplit)) return onExit()
    // 이미 끝내는 중(점수 계산 중)이면 이번 판은 저장됐다 → 묻지 않고 나간다
    if (finishing.current) return onExit()
    if (cancelFinish()) finishPaused.current = true
    setAskExit(true)
  }

  const leaving = useRef(false)
  async function exitSaving() {
    // 두 번 눌러도 한 번만 (12/24 QA Z5: 둘째 누름이 첫 답 기록 전에 백업·나가기를 했다)
    if (leaving.current) return
    leaving.current = true
    // 「뜻은 알았나요?」를 묻던 답은 모른 것(철자도 뜻도 틀림)으로 남긴다 (12/24 QA J5: 기록 없이 사라졌다)
    if (feedback?.askSplit) await onAnswer(feedback.item, { ...feedback.result, split: 'none' })
    // 끝 화면을 기다리던 중에 나가면 오늘 완료 표시는 여기서 (finish 가 하던 일, UX14)
    const wasWaiting = cancelFinish() || finishPaused.current
    finishPaused.current = false
    if (wasWaiting && !finishing.current) {
      finishing.current = true
      await markTodayDone(firstAt.current).catch(() => undefined)
    }
    autoBackupSoon()
    onExit()
  }

  /** 저장하지 않고 나가기: 이번 판에서 건드린 단어를 모두 처음 상태로 */
  async function exitDiscarding() {
    if (discarding.current) return
    discarding.current = true
    // 되돌리기가 실패해 머물면 기다리던 끝내기를 되살린다 (12/24 QA Z3)
    const paused = cancelFinish() || finishPaused.current
    finishPaused.current = false
    // 방금 한 답을 쓰는 중이면 끝나길 기다렸다가 되돌린다 (Duet L6: 예전엔 누름이 조용히 무시되었다)
    for (let t = 0; busy.current && t < 100; t++) await new Promise((r) => setTimeout(r, 50))
    busy.current = true
    try {
      for (const snap of [...sessionSnaps.current.values()].reverse()) await restoreSnapshot(snap)
      // 이번 판에 답한 「다른 품사」 물음은 오늘 몫에서 뺀다 (12/24 QA: 판을 버려도 몫은 줄어, 두 판을 버리면 그날은 더 묻지 않았다)
      while (posAnswered.current > 0) {
        await uncountPosAsk()
        posAnswered.current--
      }
      // 확신 걸기 기록도 판을 시작하기 전으로
      if (betStart.current) await restoreBets(betStart.current)
      await streakWork.current
      await unrecordSession(stats.current, firstAt.current)
      await undoRepair()
      if (bossRef.current) await restoreBoss(bossRef.current.snap)
    } catch (e) {
      // 되돌리다 실패하면 잠금을 풀어 다시 누를 수 있게 (12/24 QA J9: 답·되돌리기·나가기가 모두 막혔다). 되돌리기는 같은 것을 다시 해도 된다
      console.warn('이번 판 되돌리기 실패', e)
      busy.current = false
      discarding.current = false
      finishPaused.current = paused
      cheer('이번 판을 되돌리지 못했어요. 다시 눌러 주세요.')
      return
    }
    onExit()
  }

  async function finish() {
    if (finishing.current || discarding.current) return
    finishing.current = true
    setUndo(null)
    let s: Awaited<ReturnType<typeof markTodayDone>>
    let after: Awaited<ReturnType<typeof computeRank>>
    let next: Summary['next'] = null
    try {
      s = await markTodayDone(firstAt.current)
      // 위젯의 D-day 도 오늘 기준으로 같이 보낸다 (설정을 못 읽으면 예전처럼 나머지만)
      const done = s
      // 끝낸 날은 설정을 읽기 전에 정한다: 자정을 넘겨 읽히면 새날의 위젯이 「오늘 완료」가 됐다
      const day = s.day
      void readSettings().then(
        (st) => widgetRoundDone(done, day, st),
        () => widgetRoundDone(done, day),
      )
      void (async () => {
        const st = await readSettings()
        if (st.reminderOn) await remindersRoundDone({ day, due: (await dueCounts()).due, streak: done.streak, weekendTime: st.reminderTime })
      })().catch((e) => console.warn('끝낸 뒤 알림 다시 잡기 실패', e))
      autoBackupSoon()
      invalidateModel() // Duet T1
      const { cards, correct } = stats.current
      const nextP = labOn('next') ? loadNext({ cards, correct, soundOff, headset: lastHs.current }).catch((e) => (console.warn('다음 판 고르기 실패', e), null)) : null
      after = await computeRank()
      next = await nextP
    } catch (e) {
      // 「점수 계산 중…」에 영영 머물지 않게: 답은 이미 저장됐으니 나가기로 나갈 수 있게 둔다 (12/24 QA J9)
      console.warn('끝 화면 계산 실패', e)
      finishing.current = false
      // 저장하고 나가기가 오늘 완료 표시를 다시 하고, 계속하기는 끝내기를 다시 건다 (12/24 QA Z4)
      finishPaused.current = true
      cheer('끝 화면을 열지 못했어요. 답은 저장됐어요. 뒤로 가서 나가 주세요.')
      return
    }
    // 승급 소리는 끝 화면 점수 연출(ScoreReveal)이 점수를 다 센 뒤에 낸다 (12/9). 여기선 한 판 끝 팡파르만
    // 오늘 첫 판이면 「오늘 몫 끝」 소리로 (12/25)
    if (s.first) feelSfx.cue('goal')
    else sfx.done()
    const st = stats.current
    const bets = st.betWon + st.betLost ? { won: st.betWon, lost: st.betLost, acc: await betAccuracy() } : undefined
    setDone({ ...st, streak: s.streak, best: s.best, firstToday: s.first, record: s.record, rank: { before: rankBefore.current, after }, bets, show: labOn('finale') ? { h: highlightsOf(plays.current, comment.current), boss: bossOut.current } : undefined, next })
  }

  async function onIntro(word: Word, known: boolean) {
    if (busy.current) return
    busy.current = true
    // DB 쓰기가 한 번 실패해도 잠금이 풀려 답 · 되돌리기 · 나가기가 죽지 않게 (12/14 S10)
    try {
    const snap = await takeSnapshot(word.id)
    remember(snap)
    const prevCombo = combo.current
    const prevWrongRun = wrongRun.current
    if (known) {
      // 확인은 3일 뒤, 기다리는 확인 카드가 많으면 더 넓게 (3차 A2)
      pendingRef.current ??= await pendingChecks()
      await introduceWord(word, { asKnown: true, checkInDays: checkDaysOf(word.id, pendingRef.current++, 3), via: 'intro' })
      stats.current.known++
      reward(true)
      hype({ t: 'known', w: word.lemma })
    } else {
      const meaning = await introduceWord(word, { via: 'intro' })
      await recordNewWord()
      firstAt.current ??= Date.now()
      const fresh = (await db.words.get(word.id)) ?? word
      stats.current.newWords++
      stats.current.total++
      pendingRecall.current.push({ kind: 'review', card: meaning, word: fresh, notBefore: 0, recall: true })
      if (stats.current.newWords % 10 === 0) cheer(newWordsLine(stats.current.newWords))
      hype({ t: 'learn', w: word.lemma })
    }
    // 쓰기가 다 된 뒤에 센다 (12/24 QA J8: 쓰다 실패하고 다시 누르면 두 번 셌다)
    stats.current.intros++
    setUndo({ snap, at: Date.now(), item: { kind: 'intro', word }, newWord: !known, combo: prevCombo, wrongRun: prevWrongRun })
    setCurrent(null)
    } catch (e) {
      // Z1: 저장 공간 부족 · DB 닫힘 등으로 쓰기가 실패하면 화면에 알린다 (카드는 그대로 남는다)
      console.warn('새 단어 저장 실패', e)
      cheer('답을 저장하지 못했어요. 저장 공간을 확인해 주세요.')
    } finally {
      busy.current = false
    }
  }

  /** 이번 공부에서 틀리게 쓴 철자 (단어 id → 쓴 것) */
  const wrongTyped = useRef(new Map<string, string>())
  /** 방금 답이 바꾸기 전의 값 (되돌리면 이것으로 돌린다, 12/24 QA X4: 지우기만 해서 앞 답의 철자까지 잊었다) */
  const prevTyped = useRef(new Map<string, string | undefined>())
  /** 아까와 똑같이 틀렸나. 부르면 이번에 쓴 것을 남긴다 */
  const sameMiss = (item: Extract<QueueItem, { kind: 'review' }>, r: CardResult) => {
    const id = item.word.id
    prevTyped.current.delete(id)
    const t = r.typed?.trim().toLowerCase()
    if (r.correct || !t) return false
    const same = wrongTyped.current.get(id) === t
    prevTyped.current.set(id, wrongTyped.current.get(id))
    wrongTyped.current.set(id, t)
    return same
  }
  const unTyped = (id: string) => {
    if (!prevTyped.current.has(id)) return
    const p = prevTyped.current.get(id)
    if (p === undefined) wrongTyped.current.delete(id)
    else wrongTyped.current.set(id, p)
    prevTyped.current.delete(id)
  }

  async function onAnswer(item: Extract<QueueItem, { kind: 'review' }>, answer: CardResult) {
    if (busy.current) return
    // 보스전: 힌트 없이 혼자 맞혀야 한 칸 (「뜻은 알았고 철자만 틀림」도 버틴 것으로)
    const fighting = !!bossRef.current && bossOn === item.card.wordId
    const bossOk = answer.correct && !answer.hinted && !answer.split
    // 판 끝 「한 번 더」(12/10 S1): 채점·기록 없이 정답만 보여 주고 넘어간다
    if (item.practice) {
      // 앞 카드의 칭찬 채팅이 이 답에 붙은 것처럼 보이지 않게 (12/21)
      clearHype()
      if (fighting) {
        if (answer.correct) sfx.correct()
        else sfx.wrong()
        void strikeBoss(bossOk)
      } else if (isLast && answer.correct) lastCheer(() => hype({ t: 'correct', w: item.word.lemma, level: item.word.level, combo: combo.current, fast: false, hard: false, comeback: true, last: true }))
      // 아까 틀린 것을 이번엔 맞힘 (12/25): 채점은 없어도 되찾은 기쁨은 알린다. 또 틀렸을 땐 조용히 넘어간다
      if (!fighting && answer.correct) {
        feelSfx.cue('regain')
        setBuddy({ pool: 'cheer', id: Date.now(), text: '🔁 이번엔 맞혔어요' })
      }
      // 넘기기 카드는 이미 답을 봤다. 빈칸으로 낸 뜻 카드(asFill)는 못 봤으니 보여 준다 (12/28)
      setFeedback((answer.asFill || (item.card.skill !== 'meaning' && item.card.skill !== 'sense')) && !answer.correct ? { item, result: answer, leech: false, unlocked: false, again: sameMiss(item, answer), bossHeld: fighting } : null)
      setUndo(null)
      setCurrent(null)
      return
    }
    // 뜻을 아는 것과 철자를 아는 것은 다르다 (12/7): 단어 채우기에서 틀리면 채점 전에 뜻은 알았는지 묻는다
    if (answer.asFill && !answer.correct && !answer.split) {
      setFeedback({ item, result: answer, leech: false, unlocked: false, askSplit: true, again: sameMiss(item, answer) })
      setCurrent(null)
      return
    }
    busy.current = true
    // DB 쓰기가 한 번 실패해도 잠금이 풀려 답 · 되돌리기 · 나가기가 죽지 않게 (12/14 S10)
    try {
    // 뜻은 알았음 → 뜻 카드는 「겨우」로 맞음, 틀린 건 철자 카드로
    const meaningOk = answer.split === 'meaning'
    const r: CardResult = meaningOk ? { ...answer, grade: Rating.Hard, correct: true } : answer
    const snap = await takeSnapshot(item.card.wordId)
    remember(snap)
    const prevCombo = combo.current
    const prevWrongRun = wrongRun.current
    // 확신 걸기 기록은 답하기 전 것을 남겨 둔다 (되돌리기, 저장하지 않고 나가기)
    const betSnap = labOn('bet') ? await takeBets() : undefined
    if (betSnap) betStart.current ??= betSnap
    // 도파민 모드 「기억하는 시청자」: 이 답을 적기 전까지의 기록 (채팅과 마무리가 꺼져 있으면 읽지 않는다)
    const mem = labOn('hype') || labOn('finale') ? memoryOf(await db.logs.where('wordId').equals(item.card.wordId).toArray(), r.correct) : null
    const out = await applyReview(item.card, r.grade, r.correct, r.ms, new Date(), r.confidence, r.hinted, meaningOk ? undefined : r.typed, { fmt: r.fmt, ex: r.ex, sess: sessId.current, win: winNow() === 'wide' ? 'w' : 'n', ...(r.turned ? { turned: true } : {}), ...(r.pic ? { pic: r.pic } : {}) })
    if (meaningOk) await missSpelling(item.card.wordId, answer.typed, new Date(), { fmt: 'split', ex: r.ex, sess: sessId.current })
    reward(r.correct, r.correct && r.grade === Rating.Hard)
    const daysNow = await recordAnswer(r.correct)
    firstAt.current ??= Date.now()
    // 실험실 「연속 기록 다시 짜기」: 오늘 10장 채움 · 30장으로 어제 되살림을 그 자리에서 알린다
    if (labOn('streak')) {
      const work = afterAnswerStreak(daysNow)
      streakWork.current = work.catch(() => null)
      void work.then((m) => m && setTimeout(() => cheer(m), 700))
    }
    stats.current.cards++
    if (r.correct) stats.current.correct++
    if (out.againAt) {
      stats.current.total++
      setQueue((q) => [...(q ?? []), { ...item, card: out.card, notBefore: out.againAt! }])
    } else if (!r.correct && !item.recall) practiceLater.current.push({ ...item, card: out.card, notBefore: 0, practice: true })
    // 실험실 「확신 걸기」: 맞히면 두 배, 틀리면 정답을 크게 다시 (과잉수정 효과)
    const bet = labOn('bet') && betRef.current === item.card.id
    const betMiss = bet && !r.correct
    setLockedId(null) // 같은 카드가 조금 뒤 다시 나오면 다시 걸 수 있게
    if (bet) {
      setBetId(null)
      // 다 적은 뒤에 넘어간다: 바로 되돌려도 적기와 되돌리기가 엇갈리지 않게
      await recordBet(item.card.wordId, r.correct).catch(() => undefined)
      if (r.correct) {
        stats.current.betWon++
        setTimeout(() => cheer('🎯 확신 적중! 두 배!'), 350)
      } else stats.current.betLost++
    } else if (labOn('bet') && r.correct) await clearBetMiss(item.card.wordId).catch(() => undefined)
    // 도파민 모드 「주접 채팅」: 시청자 반응 (뜻 카드 빠름 = 1.5초 안에 뒤집음, 쓰는 카드는 3초)
    const selfCard = (item.card.skill === 'meaning' || item.card.skill === 'sense') && !r.asFill
    if (fighting) await strikeBoss(bossOk)
    const comeback = missed.current.has(item.card.wordId)
    // 다른 뜻 카드는 묻는 뜻이 달라서 하이라이트에 넣지 않는다
    if (labOn('finale') && item.card.skill !== 'sense') plays.current.push({ id: item.card.wordId, lemma: item.word.lemma, ko: item.word.ko, ok: r.correct, combo: combo.current, comeback, mem })
    // 보스를 상대한 마지막 장이면 보스 쪽 연출만
    const last = isLast && r.correct && !fighting
    if (r.correct) {
      const streakNow = combo.current
      const cheerOn = () => hype({ t: 'correct', w: item.word.lemma, level: item.word.level, combo: streakNow, fast: r.ms > 0 && r.ms < (selfCard ? 1500 : 3000), hard: r.grade === Rating.Hard, bet, comeback, mem, last })
      if (last) lastCheer(cheerOn)
      else if (!fighting) cheerOn()
      missed.current.delete(item.card.wordId)
    } else {
      if (!fighting) hype({ t: 'wrong', w: item.word.lemma, run: wrongRun.current, bet, mem })
      missed.current.add(item.card.wordId)
    }
    // 뜻 카드는 이미 답을 보고 채점했으니, 알릴 게 없으면 바로 다음으로
    // (단어 채우기에서 뜻을 알았는지 골랐으면 답은 이미 봤으니 마찬가지)
    if (answer.split) setFeedback(out.leech || out.unlockedNow || betMiss ? { item, result: r, leech: out.leech, unlocked: out.unlockedNow, paused: out.pausedSkills, betMiss } : null)
    else if ((item.card.skill !== 'meaning' && item.card.skill !== 'sense') || r.asFill || out.leech || out.unlockedNow || betMiss) {
      setFeedback({ item, result: r, leech: out.leech, unlocked: out.unlockedNow, paused: out.pausedSkills, betMiss, again: sameMiss(item, r) })
    }
    setUndo({ snap, at: Date.now(), item, correct: r.correct, requeuedCardId: out.againAt ? item.card.id : undefined, combo: prevCombo, wrongRun: prevWrongRun, missed: comeback, bets: betSnap, bet, boss: fighting, played: labOn('finale') && item.card.skill !== 'sense' })
    // 다른 품사 한 번 묻기: 뜻 카드를 「알았음」 이상으로 맞혀 단단해졌을 때만 (찾다가 실패해도 답은 이미 저장했으니 넘어간다)
    // 「마지막 한 장」이라고 알린 카드 뒤에는 묻지 않는다 (12/24 QA: 축포 뒤에 물음이 하나 더 나왔다)
    if (posAskOn.current && !fighting && !last && item.card.skill === 'meaning' && !item.recall && r.correct && r.grade >= Rating.Good && posAsks.current < (posAskDeep.current ? DEEP_ASK_PER_SESSION : POS_ASK_PER_SESSION)) {
      const found = await findPosAsk(item.card.wordId, out.card, new Date(), posAskDeep.current).catch(() => null)
      if (found) {
        posAsks.current++
        setPosAsk(found)
      }
    }
    setCurrent(null)
    } catch (e) {
      // Z1: 저장 공간 부족 · DB 닫힘 등으로 쓰기가 실패하면 화면에 알린다 (카드는 그대로 남는다)
      console.warn('답 저장 실패', e)
      cheer('답을 저장하지 못했어요. 저장 공간을 확인해 주세요.')
    } finally {
      busy.current = false
    }
  }

  /** 다른 품사 물음에 답함 (채점은 뜻 카드와 같다: 알았음 이상이면 아는 것) */
  async function onPosAnswer(r: CardResult) {
    if (!posAsk || busy.current) return
    busy.current = true
    try {
      const { word, ask } = posAsk
      const ok = r.correct && r.grade >= Rating.Good
      // 쌍을 맞히면 그 단어 뜻 카드의 첫 답으로 남는다: 다른 답과 같은 것을 같이 적는다 (보여 준 예문, 화면 꼴, 접거나 폈나)
      const log = ask.kind === 'twin' ? { ex: exampleKey(ask.word, 0), win: winNow() === 'wide' ? ('w' as const) : ('n' as const), ...(r.turned ? { turned: true } : {}) } : undefined
      const { snap } = await answerPosAsk(word, ask, { ok, grade: r.grade, ms: r.ms, sess: sessId.current, log })
      posAnswered.current++
      // 아는 단어로 뺀 줄이 이번 판 새 단어로 줄 서 있었으면 뺀다 (되돌리면 다시 세우게 적어 둔다)
      const dropped = snap ? (queue ?? []).filter((x) => x.kind === 'intro' && x.word.id === snap.wordId) : []
      if (snap) remember(snap)
      if (dropped.length) {
        stats.current.total -= dropped.length
        setQueue((q) => (q ?? []).filter((x) => !dropped.includes(x)))
      }
      setUndo((u) => u && { ...u, asked: true, ...(snap ? { also: [...(u.also ?? []), snap], dropped } : {}) })
      cheer(posAskLine(ask, ok))
    } catch (e) {
      console.warn('다른 품사 물음 저장 실패', e)
      cheer('답을 저장하지 못했어요. 저장 공간을 확인해 주세요.')
    } finally {
      setPosAsk(null)
      busy.current = false
    }
  }

  /** 방금 한 답을 취소하고 그 카드를 다시 보여 준다 */
  async function undoLast() {
    if (finishing.current) return
    // 「뜻은 알았나요?」를 묻는 중이면 아직 기록 전이다 → 앞 카드의 답이 아니라 이 카드를 다시 세운다 (12/14 S2: 앞 카드가 되돌려지고 이 카드는 판에서 사라졌다)
    if (feedback?.askSplit && !busy.current) {
      // 되돌린 답의 철자는 「아까도 똑같이 썼어요」에 쓰지 않는다 (12/24 QA F4)
      unTyped(feedback.item.word.id)
      setCurrent(feedback.item)
      setFeedback(null)
      return
    }
    if (!undo || busy.current) return
    busy.current = true
    clearHype() // 되돌린 답의 칭찬이 남지 않게
    // 마지막 답이었으면 기다리던 끝내기를 멈춘다 (UX14). 되돌리기가 실패하면 다시 건다
    const hadFinish = cancelFinish()
    // DB 쓰기가 한 번 실패해도 잠금이 풀려 답 · 되돌리기 · 나가기가 죽지 않게 (12/14 S10)
    try {
    const u = undo
    // 이 답 뒤에 다른 품사를 물었으면(답했든 아직 보는 중이든) 그 물음도 없던 일로: 이번 판 횟수와 오늘 몫을 돌려놓는다
    if (posAsk || u.asked) posAsks.current = Math.max(0, posAsks.current - 1)
    setPosAsk(null)
    await restoreSnapshot(u.snap)
    if (u.asked) {
      await uncountPosAsk()
      posAnswered.current = Math.max(0, posAnswered.current - 1)
    }
    for (const s of u.also ?? []) {
      await restoreSnapshot(s)
      if (sessionSnaps.current.get(s.wordId) === s) sessionSnaps.current.delete(s.wordId)
    }
    if (u.dropped?.length) {
      const back = u.dropped
      stats.current.total += back.length
      // 마지막 「떠올리기」 표시 앞에 세운다. 표시가 이미 지나갔으면 새로 붙인다 (12/24 QA: 맨 뒤에 붙여 표시 뒤로 가면,
      // 그 단어를 「외울게요」 해도 떠올리기가 오지 않고 「1 남음」인 채로 판이 끝났다)
      setQueue((q) => {
        const list = q ?? []
        const at = list.map((x) => x.kind).lastIndexOf('recall')
        return at < 0 ? [...list, ...back, { kind: 'recall' }] : [...list.slice(0, at), ...back, ...list.slice(at)]
      })
    }
    unTyped(u.snap.wordId) // 12/24 QA F4·X4
    combo.current = u.combo ?? 0
    if (u.wrongRun !== undefined) wrongRun.current = u.wrongRun
    // 이번 판에 틀린 단어 표시도 답하기 전으로
    if (u.missed !== undefined) {
      if (u.missed) missed.current.add(u.snap.wordId)
      else missed.current.delete(u.snap.wordId)
    }
    if (u.bets) await restoreBets(u.bets)
    if (u.played) plays.current.pop()
    clearTimeout(feverT.current)
    clearTimeout(feverOff.current)
    setFever(false)
    if (u.boss && bossRef.current) {
      const f = bossRef.current
      await restoreBoss(f.snap)
      f.state = f.snap.boss ?? f.state
      bossOut.current = null
      setBossFx(null)
      setBossOn(f.word.id)
    }
    if (sessionSnaps.current.get(u.snap.wordId) === u.snap) sessionSnaps.current.delete(u.snap.wordId)
    const st = stats.current
    if (u.item.kind === 'review') {
      const undone = u.item
      // 판 끝 「한 번 더」에 넣어 둔 것도 뺀다 (12/10 S1)
      practiceLater.current = practiceLater.current.filter((x) => x.card.id !== undone.card.id)
      await streakWork.current
      await unrecordAnswer(!!u.correct, u.at)
      await undoRepair()
      st.cards--
      if (u.correct) st.correct--
      if (u.bet) {
        if (u.correct) st.betWon--
        else st.betLost--
        setBetId(u.item.card.id)
      }
    } else {
      st.intros--
      if (!u.newWord) st.known--
      pendingRecall.current = pendingRecall.current.filter((x) => x.card.wordId !== u.snap.wordId)
      lastKind.current = 'intro'
      if (u.newWord) {
        await unrecordNewWord(u.at)
        st.newWords--
        st.total--
      }
    }
    setQueue((q) => {
      // 판 끝 「한 번 더」 사본은 세지 않는 카드라, 되돌린 카드의 사본은 수를 건드리지 않고 뺀다 (12/22)
      const undoneId = u.item.kind === 'review' ? u.item.card.id : null
      const isPractice = (x: QueueItem | null) => x?.kind === 'review' && !!x.practice && x.card.id === undoneId
      let next = (q ?? []).filter((x) => !isPractice(x))
      // 이 답 때문에 끼워 넣은 카드(새 단어 재시험·1분 뒤 재시험)를 뺀다
      if (u.item.kind === 'intro') next = next.filter((x) => !(x.kind === 'review' && x.card.wordId === u.snap.wordId))
      let dropped = false
      if (u.requeuedCardId) {
        const i = next.map((x) => (x.kind === 'review' ? x.card.id : '')).lastIndexOf(u.requeuedCardId)
        if (i >= 0) {
          next.splice(i, 1)
          // 미뤄 둔 종류면 진행 막대 효과가 이미 뺐다 (12/24 QA Z2)
          if (!(u.item.kind === 'review' && heldBy(quiz, u.item.card.skill, soundOff))) st.total--
          dropped = true
        }
      }
      // 지금 보던 카드가 바로 그 다시 낼 사본이면 버린다 (12/10 Q2: 남은 카드가 한 장일 때 되돌린 「몰랐음」이 사본으로 되살아나던 것)
      const curIsCopy = !dropped && !!u.requeuedCardId && current?.kind === 'review' && !current.practice && current.card.id === u.requeuedCardId
      if (curIsCopy) st.total--
      // 지금 보던 카드는 다시 앞으로. 되돌린 소개 단어의 떠올리기 카드를 보던 중이면 버린다 (12/24 QA F1: 위에서 뺀 카드가
      // 여기서 되살아나 같은 뜻 카드를 두 번 묻거나, 「알아요」로 바꾼 뒤 옛 카드로 채점해 새 확인 카드를 덮어썼다)
      const ownRecall = u.item.kind === 'intro' && current?.kind === 'review' && current.card.wordId === u.snap.wordId
      if (current && !curIsCopy && !isPractice(current) && !ownRecall) next.unshift(current)
      // 바퀴의 마지막 소개를 되돌렸는데 떠올리기 표시가 이미 지나갔으면 다시 끼운다 (Duet L4: 다시 「외울게요」 해도
      // pendingRecall 에만 들어가고 떠올리기가 안 와서, 그 단어를 이번 판에 떠올리지 않고 「N 남음」이 끝까지 남았다).
      // 이미 섞어 낸 이번 바퀴 단어들도 다시 모은다 (12/22)
      if (u.item.kind === 'intro') {
        const r = rewindRecall(next)
        next = r.queue
        if (r.back.length) pendingRecall.current = [...pendingRecall.current.filter((x) => !r.back.some((b) => b.card.id === x.card.id)), ...r.back]
      }
      return next
    })
    setFeedback(null)
    // 「방금 본 10개, 기억나요?」 같은 안내가 떠 있었으면 닫는다 (12/22: 되돌린 카드를 안내가 가렸다). 안내는 그 차례가 오면 다시 뜬다
    if (stage) {
      // 보스 등장 안내에서 되돌리면 등장도 없던 일로 한다: 앞 카드를 다시 푼 뒤 안내부터 다시 나온다 (12/24 QA: 안내는 닫히는데
      // 만났다는 표시가 남아, 되돌린 카드 다음에 안내 없이 보스 문제가 바로 나와 「오늘은 피하기」를 고를 수 없었다)
      if (stage.boss && bossRef.current) {
        const f = bossRef.current
        const extra = f.extra
        f.met = false
        setBossOn(null)
        if (extra) setQueue((q) => (q ?? []).filter((x) => x !== extra))
      }
      setStage(null)
      setPack(null)
      if (u.item.kind === 'review') lastKind.current = 'review'
    }
    // 그사이 소리를 끄거나 「카드만」으로 바꿔 지금 미뤄 둔 종류면 목록 맨 앞에 두기만 한다 (12/24 QA J6: 소리 없이 듣기 카드를 풀게 했다)
    const item = u.item
    if (item.kind === 'review' && heldBy(quiz, item.card.skill, soundOff)) {
      // 답할 때는 세던 카드라 미뤄 두면 전체 수에서 뺀다 (12/24 QA Z2: 막대가 한 칸 모자란 채 끝났다)
      if (!item.practice) st.total--
      setQueue((q: QueueItem[] | null) => [item, ...(q ?? [])])
    } else setCurrent(item)
    setUndo(null)
    } catch (e) {
      if (hadFinish) armFinish()
      throw e
    } finally {
      busy.current = false
    }
  }

  /** 이 판의 마지막 한 장 (도파민 모드 「방송 마무리」): 뒤에 남은 것도, 판 끝에 한 번 더 볼 것도, 아직 안 나온 보스도 없다.
   *  틀린 게 있던 판은 「한 번 더」의 마지막 문제가 마지막 한 장이다 */
  const isLast =
    labOn('finale') &&
    current?.kind === 'review' &&
    stats.current.cards + 1 >= FINALE_MIN &&
    !(queue ?? []).some((q) => !(q.kind === 'review' && heldBy(quiz, q.card.skill, soundOff))) &&
    !practiceLater.current.some((q) => !heldBy(quiz, q.card.skill, soundOff)) &&
    !pendingRecall.current.length &&
    (!bossRef.current?.extra || bossRef.current.met)
  /** 카드 위 한 줄: 보스전이면 체력, 마지막 한 장이면 알림, 아니면 몇 번째 복습인지 */
  const tallyOf = (q: ReviewItem) => (bossRef.current && bossOn === q.card.wordId ? <BossBar hp={bossRef.current.state.hp} graded={!q.practice} /> : isLast ? <LastCardBar /> : <ReviewTally card={q.card} word={q.word} practice={q.practice} />)

  const progress = stats.current.total ? (stats.current.cards + stats.current.intros) / stats.current.total : 0

  if (done)
    return (
      <>
        {labOn('hype') && <HypeChat outro={{ t: 'done' }} />}
        {/* 주접 채팅이 켜져 있으면 끝 인사는 채팅이 보낸다 — 둘 다 보내면 밈이 두 번 떴다 (12/14 S7) */}
        {labOn('meme') && <MemePop outro={labOn('hype') ? undefined : { t: 'done' }} />}
        <Done s={done} onExit={onExit} onDecisions={onDecisions} onMistakes={onMistakes} onAgain={onAgain} onGo={onGo} />
        {coachId && (
          <Coach
            steps={COACH[coachId as CoachId]}
            onDone={() => {
              setDoneCoached(true)
              closeCoach()
            }}
          />
        )}
      </>
    )
  if (empty) {
    // 미뤄 둔 빈칸·듣기만 남았으면 그렇다고 알리고 바로 풀 수 있게 (12/10 P4: 홈은 「복습 N」인데 들어오면 「모두 퇴근」이던 것)
    const heldQ = (queue ?? []).filter((q): q is ReviewItem => q.kind === 'review' && heldBy(quiz, q.card.skill, soundOff))
    const byCard = quiz === 'card'
    const resume = () => {
      setEmpty(false)
      if (byCard) changeQuiz('auto')
      else void toggleSound()
    }
    return (
      <div className="flex min-h-full flex-col">
        {/* 빈 화면에도 제목 줄과 뒤로 (12/27): 다른 화면과 같은 자리에서 나갈 수 있게 */}
        <TopBar title={quick ? '1분 퀴즈' : '오늘 학습'} onBack={onExit} />
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
          {/* 12/12: 클로드·화분이 그림 (복습할 게 아직 없으면 빈 달력, 밤 9시~새벽 5시면 차 마시며 쉬기). 12/25: 미뤄 둔 카드가 있으면 벤치에서 기다리는 그림, 쉬기와 끝 그림은 번갈아 */}
          <SceneArt name={heldQ.length ? 'waiting' : quick ? 'nolog' : new Date().getHours() >= 21 || new Date().getHours() < 5 ? SCENE_REST : SCENE_DONE} />
          <h2 className="text-xl font-bold">{heldQ.length ? '지금 풀 카드는 다 했어요' : quick ? '복습할 카드가 아직 없어요' : '오늘 카드는 모두 퇴근했어요'}</h2>
          <p className="text-body leading-relaxed text-muted-foreground">
            {lines(
              heldQ.length
                ? `${byCard ? '빈칸, 듣기' : '듣기'} ${heldQ.length}장은 ${byCard ? '「카드만」이라' : '소리를 꺼서'} 다음 공부로 미뤄 뒀어요.`
                : quick
                  ? palText('새 단어를 배우면 여기에 쌓여요. 키위는 그동안 낮잠 자는 중이에요.')
                  : '오늘 몫은 다 했어요. 내일 또 만나요!',
            )}
          </p>
        </div>
        <div className="action-bar flex flex-col gap-2">
          {heldQ.length > 0 && (
            <Button size="lg" variant="outline" className="w-full" onClick={resume}>
              {byCard ? '빈칸, 듣기도 풀기' : '소리 켜고 듣기도 풀기'}
            </Button>
          )}
          {quick && onStudy && !heldQ.length && (
            <Button size="lg" className="w-full" onClick={onStudy}>
              새 단어 배우기
            </Button>
          )}
          <Button size="lg" variant={quick && onStudy && !heldQ.length ? 'outline' : 'default'} className="w-full" onClick={onExit}>
            홈으로
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div data-hype-root className="flex min-h-full flex-col">
      {!stage && <StudyBuddy pos={buddyPos} show={buddyShow} react={buddy} />}
      {labOn('hype') && <HypeChat />}
      {labOn('meme') && <MemePop />}
      <TopBar
        onBack={() => exitRef.current()}
        title={posAsk && !feedback && !stage ? (posAsk.ask.kind === 'sense' && posAsk.ask.same ? '다른 뜻' : '다른 품사') : titleOf(current ?? feedback?.item)}
        right={
          // 간격은 px: 글자 150% 에서 「되돌리기」가 뜨면 6px 넘쳐 화면이 옆으로 밀렸다 (12/23)
          <div className="flex items-center gap-[4px] pr-[8px]">
            {/* 문제 모양 칩 (12/9): 누르면 자동 · 카드만 · 빈칸으로 */}
            <div className="relative">
              <button
                ref={quizChip}
                className={cn('tap-44 flex h-8 items-center gap-0.5 rounded-full border px-[10px] text-cap font-semibold', quiz !== 'auto' ? 'border-primary text-primary' : 'text-muted-foreground')}
                onClick={(e) => {
                  setQuizMenuTop(e.currentTarget.getBoundingClientRect().bottom + 8)
                  setQuizOpen((o) => !o)
                }}
                aria-expanded={quizOpen}
                aria-label={`문제 모양: ${QUIZ_MODES.find((x) => x.key === quiz)?.label}`}
              >
                {QUIZ_MODES.find((x) => x.key === quiz)?.short}
                <ChevronDown className="size-3.5" aria-hidden />
              </button>
              {/* 12/13 버그: 칩 오른쪽 끝에 맞춘 메뉴가 화면 왼쪽 밖으로 잘리고, 위 막대(z 20) 안에 갇혀 떠 있는 친구(z 30) 아래로 깔렸다
                  → body 로 옮겨(포털) 화면 오른쪽 16px 여백에 붙이고, 좁은 화면에선 양쪽 16px 안으로 줄인다 */}
              {quizOpen &&
                createPortal(
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setQuizOpen(false)} aria-hidden />
                  <div role="menu" aria-label="문제 모양" className="fixed right-[calc(var(--gutter-r)+16px)] z-50 flex w-72 max-w-[calc(var(--free)-2rem)] flex-col gap-1 rounded-lg border bg-card p-2 shadow-lg" style={{ top: quizMenuTop }}>
                    <span className="px-2 pt-1 text-cap font-semibold text-muted-foreground">문제 모양, 다음 공부도 이대로</span>
                    {QUIZ_MODES.map((m) => (
                      <button
                        key={m.key}
                        role="menuitemradio"
                        aria-checked={quiz === m.key}
                        onClick={() => changeQuiz(m.key)}
                        className={cn('flex flex-col items-start gap-0.5 rounded-md px-2 py-2 text-left', quiz === m.key ? 'bg-secondary text-secondary-foreground' : 'active:bg-muted')}
                      >
                        <span className="text-sm font-semibold">{m.label}</span>
                        <span className="text-cap leading-4 text-muted-foreground">{m.desc}</span>
                      </button>
                    ))}
                    {/* 카드 나올 때 발음 듣기 (12/11): 윗줄은 가운데 친구와 겹쳐서 이 메뉴 안에 */}
                    <AutoSpeakMenuItem />
                  </div>
                </>,
                document.body,
              )}
            </div>
            {/* 글자를 150% 로 키우면 그림 단추도 72px 이 되어 360 폭에서 윗줄이 화면 밖으로 나가고 제목이 사라졌다 → 폭은 48px 까지 (12/23) */}
            <Button variant="ghost" size="icon" className="max-w-[48px]" onClick={toggleSound} aria-label={soundOff ? '소리 켜기' : '소리 끄기'} aria-pressed={soundOff}>
              {soundOff ? <VolumeX className="text-muted-foreground" /> : <Volume2 />}
            </Button>
            {undo && (
              <Button variant="ghost" size={buddyPos === 'top' ? 'icon' : 'sm'} className={buddyPos === 'top' ? 'max-w-[48px]' : undefined} onClick={undoLast} aria-label="방금 한 답 되돌리기">
                {/* 위 가운데 친구와 겹치지 않게 그땐 아이콘만 */}
                <Undo2 className="size-4" /> {buddyPos !== 'top' && '되돌리기'}
              </Button>
            )}
            <span className="text-sm whitespace-nowrap tabular-nums text-muted-foreground">{queue ? queue.filter((x) => x.kind !== 'recall' && !(x.kind === 'review' && heldBy(quiz, x.card.skill, soundOff))).length + pendingRecall.current.length + (current ? 1 : 0) : ''} 남음</span>
          </div>
        }
      />
      {/* 위 가운데 친구는 위 막대 바로 아래, 진행 막대 위에 선다 (12/13: 막대 안에 있을 땐 문제 모양 칩·소리 단추를 덮었다) */}
      {/* 글을 쓰는 동안엔 친구가 입력칸 끝으로 옮겨 가니 자리도 줄인다 */}
      {!stage && buddyPos === 'top' && buddyShow === 'always' && <div aria-hidden className="h-[56px] shrink-0 [body:has(:is(input:not([type=range]),textarea):focus)_&]:h-2" />}
      <div className="px-4">
        {/* 실험실 「진행 막대 미리 칠하기」: 몸풀기 두 칸 + 5장마다 마디 */}
        {labOn('progress') ? <LabProgress done={stats.current.cards + stats.current.intros} total={stats.current.total} /> : <Progress label="이번 판 진행" value={progress} />}
      </div>
      {!queue &&
        (loadFailed ? (
          <p role="alert" className="p-8 text-center text-body text-danger">{lines('카드를 불러오지 못했어요. 공부한 기록은 그대로 있어요. 나갔다가 다시 들어와 주세요.')}</p>
        ) : (
          <p className="p-8 text-center text-muted-foreground">불러오는 중…</p>
        ))}
      {queue && !queue.some((x) => !(x.kind === 'review' && heldBy(quiz, x.card.skill, soundOff))) && !current && !feedback && !stage && !fever && !bossFx && !posAsk && <p className="p-8 text-center text-muted-foreground">점수 계산 중…</p>}
      {stage?.boss && bossRef.current && (
        <BossIntro
          fight={bossRef.current}
          onStart={() => setStage(null)}
          onSkip={() => {
            // 피하면 이 단어의 오늘 복습은 여느 카드처럼, 따로 낸 문제는 뺀다
            const extra = bossRef.current?.extra
            if (bossRef.current) void skipBoss(bossRef.current)
            setBossOn(null)
            setQueue((q) => (q ?? []).filter((x) => x !== extra))
            setStage(null)
          }}
        />
      )}
      {stage && !stage.boss &&
        (pack ? (
          <PackOpen
            words={pack.words}
            rarity={pack.rarity}
            onDone={() => {
              setPack(null)
              setStage(null)
            }}
          />
        ) : (
          <StageView stage={stage} onStart={() => setStage(null)} />
        ))}
      {!stage && feedback && (
        <FeedbackView
          key={`${feedback.item.card.id}-${feedback.askSplit ? 1 : 0}`}
          f={feedback}
          showDiff={spellDiff}
          onNext={() => setFeedback(null)}
          onSplit={(meaning) => void onAnswer(feedback.item, { ...feedback.result, split: meaning ? 'meaning' : 'none' })}
        />
      )}
      {!stage && !feedback && posAsk && (
        <CardPause.Provider value={cardCovered}>
          <PosAskView key={posAsk.ask.key} word={posAsk.word} ask={posAsk.ask} rate={rate} mode={mode} onDone={(r) => void onPosAnswer(r)} />
        </CardPause.Provider>
      )}
      {!stage && !feedback && current?.kind === 'intro' && !rarityRef.current[current.word.id] && (
        <IntroCard key={current.word.id} word={current.word} rate={rate} mode={mode} onLearn={() => onIntro(current.word, false)} onKnown={() => onIntro(current.word, true)} />
      )}
      {/* 실험실 「하루 팩 열기」: 팩에서 나온 카드는 뒷면부터, 눌러서 뒤집으면 새 단어 카드 */}
      {!stage && !feedback && current?.kind === 'intro' && !!rarityRef.current[current.word.id] &&
        (flipped !== current.word.id && current.word.level ? (
          // 수준 맞히기 (12/19): 맞히면 그 카드가 반짝이·황금으로 (수준 없는 단어는 바로 새 단어 카드)
          <PackLevelGuess
            key={`guess-${current.word.id}`}
            word={current.word}
            index={roundIds.current.indexOf(current.word.id) + 1}
            count={roundIds.current.length}
            onDone={(rr) => {
              rarityRef.current[current.word.id] = rr
              setFlipped(current.word.id)
              if (rr !== 'plain') {
                void saveRarity({ [current.word.id]: rr })
                hype({ t: 'rare', rarity: rr })
              }
            }}
          />
        ) : (
          <div className="lab-flip-in flex flex-1 flex-col">
            <RarityLine rarity={rarityRef.current[current.word.id]} />
            <IntroCard key={current.word.id} word={current.word} rate={rate} mode={mode} onLearn={() => onIntro(current.word, false)} onKnown={() => onIntro(current.word, true)} />
          </div>
        ))}
      {!stage && !feedback && current?.kind === 'review' && !labOn('bet') && tallyOf(current)}
      {!stage && !feedback && current?.kind === 'review' && !labOn('bet') && <CardPause.Provider value={cardCovered}><ReviewCard item={current} rate={rate} mode={mode} hint={hint} quiz={quiz} strictEasy={strictEasy} pictureQuiz={pictureQuiz} onDone={(r) => onAnswer(current, r)} /></CardPause.Provider>}
      {/* 실험실 「확신 걸기」: 카드를 건드리기 전에만 걸 수 있다 (누르거나 쓰기 시작하면 잠금) */}
      {!stage && !feedback && current?.kind === 'review' && labOn('bet') && (
        <>
          <div className="flex flex-wrap items-center gap-x-2 pr-4">
            <div className="min-w-0 flex-1 basis-48">
              {tallyOf(current)}
            </div>
            {!current.practice && <BetChip on={betId === current.card.id} locked={lockedId === current.card.id} onToggle={() => setBetId(betId === current.card.id ? null : current.card.id)} />}
          </div>
          <div className="flex flex-1 flex-col" onPointerDownCapture={() => setLockedId(current.card.id)} onKeyDownCapture={() => setLockedId(current.card.id)}>
            <CardPause.Provider value={cardCovered}><ReviewCard item={current} rate={rate} mode={mode} hint={hint} quiz={quiz} strictEasy={strictEasy} pictureQuiz={pictureQuiz} onDone={(r) => onAnswer(current, r)} /></CardPause.Provider>
          </div>
        </>
      )}
      {fever && <FinaleBurst />}
      {bossFx && <BossResult key={bossFx.id} fx={bossFx} onDone={() => setBossFx(null)} />}
      {flash && !bossFx && (
        // 열쇠 앞에 이름을 붙인다: 같은 순간에 뜬 정답 표시와 띠가 같은 시각을 열쇠로 써서 겹쳤다 (12/22)
        <div key={`flash-${flash.id}`} aria-hidden className="flash-pop pointer-events-none fixed top-1/3 left-[calc(50%+var(--shift))] z-30 -translate-x-1/2">
          <div className={flash.ok ? 'flex size-16 items-center justify-center rounded-full bg-success text-background shadow-lg' : 'flex size-16 items-center justify-center rounded-full bg-danger text-background shadow-lg'}>
            {flash.ok ? <Check className="size-9" strokeWidth={3} /> : <X className="size-9" strokeWidth={3} />}
          </div>
        </div>
      )}
      {/* 순간 효과 (12/25): 정답 표시와 같은 자리에 따로 둔다. 표시 안에 넣으면 표시가 사라질 때(0.7초) 같이 잘린다 */}
      {flash && !bossFx && (
        <div key={`fx-${flash.id}`} className="pointer-events-none fixed top-1/3 left-[calc(50%+var(--shift))] z-30 size-16 -translate-x-1/2">
          <MomentFx kind={flash.fx} id={flash.id} n={flash.n} />
        </div>
      )}
      {toast && (
        <div key={`toast-${toast.id}`} role="status" className="toast-pop pointer-events-none fixed top-20 left-[calc(50%+var(--shift))] z-30 w-max max-w-[calc(var(--free)-32px)] -translate-x-1/2 rounded-md bg-warning px-4 py-2 text-center text-sm font-bold break-keep text-balance text-background shadow-lg">
          {toast.text}
        </div>
      )}
      {coachId && <Coach steps={COACH[coachId as CoachId]} onDone={closeCoach} />}
      {/* 품사가 둘 이상인 단어의 뜻 카드를 처음 만난 자리에서 한 번 (12/23, tourScripts.ts tour-pos) */}
      <TourCoach
        id="tour-pos"
        when={!coachId && !stage && !feedback && !posAsk && !askExit && !quizOpen && current?.kind === 'review' && current.card.skill === 'meaning' && !(quiz === 'fill' && hasQuizSentence(current.word)) && !!posFront(current.word, siblingPosOf(current.word))}
      />
      {askExit && (
        <ExitSheet
          cards={stats.current.cards}
          intros={stats.current.intros}
          onSave={exitSaving}
          onDiscard={exitDiscarding}
          onStay={() => {
            setAskExit(false)
            // 다음 그림 전이라 ref 가 아직 true 다. 그대로 두면 armFinish 가 다시 미루고 끝나지 않는다 (12/24 QA Z1)
            askExitRef.current = false
            if (finishPaused.current) {
              finishPaused.current = false
              armFinish()
            }
          }}
        />
      )}
    </div>
  )
}

/** 단계 안내: 새 단어 훑기 / 떠올리기 시작 */
function StageView({ stage, onStart }: { stage: Stage; onStart: () => void }) {
  const on = useBeat()
  return (
    <div className="relative flex flex-1 flex-col overflow-x-clip">
      {/* 단계가 넘어갈 때 빛이 한 번 훑고 지나간다 (12/25) */}
      <MomentFx kind="stage" />
      <div className="pt-top flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
        <Emoji name={stage.emoji} className="size-24 motion-safe:animate-[pop_600ms_ease-out]" />
        {/* 그림 다음에 제목, 그다음에 설명 (12/27) */}
        <Rise on={on} at={140}>
          <h2 className="text-2xl font-bold">{stage.title}</h2>
        </Rise>
        <Rise on={on} at={240}>
          <p className="text-body leading-relaxed text-muted-foreground">{lines(stage.sub)}</p>
        </Rise>
      </div>
      <div className="action-bar">
        <Button size="lg" className="w-full" onClick={onStart} autoFocus>
          시작
        </Button>
      </div>
    </div>
  )
}

/** 중간에 나갈 때: 저장하고 나가기 / 저장하지 않고 나가기 / 계속하기 */
function ExitSheet({ cards, intros, onSave, onDiscard, onStay }: { cards: number; intros: number; onSave: () => void; onDiscard: () => void; onStay: () => void }) {
  const [confirm, setConfirm] = useState(false)
  return (
    <Sheet label="학습을 멈출까요?" onClose={onStay} className="sheet-in flex w-full max-w-[440px] flex-col gap-2 rounded-t-sheet border-t bg-card px-4 pt-5 pb-sheet">
        <h2 className="text-lg font-bold">벌써 가요? 여기서 멈출까요?</h2>
        <p className="mb-2 text-sm text-muted-foreground">
          이번에 카드 {cards}장, 새 단어 {intros}개를 봤어요.
          <br />
          {confirm ? '저장하지 않으면 이번에 답하고 고른 게 모두 없던 일이 돼요.' : '저장하면 다음에 남은 것부터 이어서 해요.'}
        </p>
        {!confirm ? (
          <>
            <Button size="lg" onClick={onSave}>
              저장하고 나가기
            </Button>
            <Button size="lg" variant="outline" className="text-danger" onClick={() => setConfirm(true)}>
              저장하지 않고 나가기
            </Button>
            <Button size="lg" variant="ghost" onClick={onStay}>
              계속하기
            </Button>
          </>
        ) : (
          <>
            <Button size="lg" className="bg-danger text-background" onClick={onDiscard}>
              이번 학습 취소하고 나가기
            </Button>
            <Button size="lg" variant="ghost" onClick={() => setConfirm(false)}>
              돌아가기
            </Button>
          </>
        )}
    </Sheet>
  )
}

/** 카드 위 한 줄: 몇 번째 복습인지(선 아이콘), 이 단어를 몇 번 틀렸는지 (별 5개까지, 넘으면 숫자) */
function ReviewTally({ card, word, practice = false }: { card: CardRow; word: Word; practice?: boolean }) {
  const [wrong, setWrong] = useState<number | null>(null)
  useEffect(() => {
    void db.logs
      .where('wordId')
      .equals(card.wordId)
      .filter((l) => !l.correct)
      .count()
      .then(setWrong)
  }, [card.id, card.wordId])
  const nth = card.fsrs.reps + 1
  // 판 끝 「한 번 더」(12/10 S1)는 채점하는 카드처럼 보이지 않게 (통합 세션 화면 확인 ⑦)
  if (practice)
    return (
      <div className="flex items-center gap-1 px-5 pt-1 pb-2 text-meta whitespace-nowrap text-muted-foreground">
        <Repeat2 className="size-4" aria-hidden />
        한 번 더, 채점 없음
      </div>
    )
  return (
    // 한 줄로만 (12/22): 옆에 「확신 걸기」가 있고 글자를 키워도 「6번째 / 복습」으로 갈리지 않게. 자리가 좁으면 별을 ★×4 로 줄인다
    // flex-1 basis-48 은 옆에 「확신 걸기」가 있는 줄에서만 준다: 여기 두면 세로 배치에서 높이 192px 이 되어 카드를 아래로 밀었다 (12/23)
    <div className="@container w-full">
      <div className="flex items-center gap-3 px-5 pt-1 pb-2 text-meta whitespace-nowrap text-muted-foreground">
        <span className="flex shrink-0 items-center gap-1">
          <Repeat2 className="size-4" aria-hidden />
          {/* 왜 아는 단어를 묻는지 보이게 (12/22) */}
          {card.skill === 'meaning' && word.status === 'known' && (nth === 1 || card.grad) ? '아는 단어 확인' : nth === 1 ? '첫 복습' : `${nth}번째 복습`}
        </span>
        {!!wrong && (
          <span className={cn('flex shrink-0 items-center gap-0.5', wrong >= 3 ? 'font-bold text-danger' : 'text-warning')} aria-label={`이 단어 틀린 횟수 ${wrong}번`}>
            {wrong <= 5 && (
              <span className={cn('flex gap-0.5', wrong > 2 && '@max-[15.5rem]:hidden')}>
                {Array.from({ length: wrong }, (_, i) => (
                  <Star key={i} className="size-3.5 fill-current" aria-hidden />
                ))}
              </span>
            )}
            {wrong > 2 && (
              <span className={cn('flex items-center gap-0.5', wrong <= 5 && '@min-[15.5rem]:hidden')}>
                <Star className="size-3.5 fill-current" aria-hidden />
                <span className="tabular-nums">×{wrong}</span>
              </span>
            )}
            <span className="ml-1">틀림</span>
          </span>
        )}
      </div>
    </div>
  )
}

function ReviewCard({ item, rate, mode, hint, quiz, strictEasy = false, pictureQuiz = false, onDone }: { item: Extract<QueueItem, { kind: 'review' }>; rate: number; mode: Settings['inputStyle']; hint: Settings['clozeHint']; quiz: QuizMode; strictEasy?: boolean; pictureQuiz?: boolean; onDone: (r: CardResult) => void }) {
  // 그림으로 묻기 (12/11): 그림이 또렷한 단어의 빈칸 문장 카드만 (srs/picture.ts)
  const picture = pictureCue(item.word, item.card, { pictureQuiz })
  // 「바로 앎」을 조일 때 뜻 카드 채점에 넘기는 것 (첫 두 번은 빨라도 Good)
  const strict = strictEasy ? { reps: item.card.fsrs.reps } : undefined
  const key = `${item.card.id}-${item.card.fsrs.reps}`
  // 복습할 때마다 다른 예문 (복습 횟수로 돌아감)
  const ex = item.card.fsrs.reps
  // 빈칸 문장 카드는 내도 되는 다른 품사 뜻의 예문도 돌려 낸다 (12/23, srs/pos.ts). 첫 단계(철자 고르기)와 뜻 카드의 빈칸은 대표 뜻만
  const senses = item.card.skill === 'spelling' ? fillSenses(item.word, siblingPosOf(item.word)) : []
  switch (item.card.skill) {
    case 'meaning':
      // 단어 채우기: 예문이 있으면 DET 처럼 빈칸에 쓰기 (없으면 카드)
      if (quiz === 'fill' && hasQuizSentence(item.word))
        return <SpellingCard key={key} word={item.word} onDone={(r) => onDone({ ...r, asFill: true, fmt: 'fill', ex: quizExampleKey(item.word, ex) })} exampleIndex={ex} hint={hint} />
      return <MeaningCard key={key} word={item.word} rate={rate} mode={mode} onDone={(r) => onDone({ ...r, fmt: 'card', ex: exampleKey(item.word, ex) })} exampleIndex={ex} strict={strict} />
    case 'spelling':
      // 철자 카드 첫 단계는 맞는 철자 고르기, 한 번 맞힐 때까지. 그다음부터 직접 쓰기 (srs/session.ts askByChoice)
      if (askByChoice(item.card))
        return <SpellChoiceCard key={key} word={item.word} onDone={(r) => onDone({ ...r, fmt: 'choice', ex: quizExampleKey(item.word, ex) })} exampleIndex={ex} hint={hint} picture={picture} />
      return <SpellingCard key={key} word={item.word} onDone={(r) => onDone({ ...r, fmt: 'type', ex: quizExampleKey(item.word, ex, senses) })} exampleIndex={ex} hint={hint} picture={picture} senses={senses} />
    case 'listening':
      return <ListeningCard key={key} word={item.word} rate={rate} onDone={(r) => onDone({ ...r, fmt: 'listen' })} />
    case 'sense':
      return <MeaningCard key={key} word={item.word} rate={rate} mode={mode} onDone={(r) => onDone({ ...r, fmt: 'card', ex: exampleKey(item.word, ex, (item.card.sense ?? 0) + 1) })} sense={item.card.sense ?? 0} exampleIndex={ex} strict={strict} />
  }
}

function FeedbackView({ f, onNext, onSplit, showDiff = true }: { f: Feedback; onNext: () => void; onSplit?: (meaningKnown: boolean) => void; showDiff?: boolean }) {
  useStartAtTop()
  const { item, result } = f
  const [mnemonic, setMnemonic] = useState(item.word.mnemonic ?? '')
  // 줄에 든 단어는 판을 시작할 때의 것이라, 이번 판에 적은 문장은 지금 저장된 것을 읽는다. 고쳤을 때만 저장한다
  // (12/28: 문장을 적고 되돌린 뒤 다시 틀리면 빈 칸이 떠서, 「다음」을 누르면 적은 문장이 지워졌다)
  const memoTouched = useRef(false)
  useEffect(() => {
    void db.words.get(item.word.id).then((w) => !memoTouched.current && setMnemonic(w?.mnemonic ?? ''))
  }, [item.word.id])
  const isSelf = (item.card.skill === 'meaning' || item.card.skill === 'sense') && !result.asFill

  // 맞힌 입력형 카드는 잠깐 보여 주고 넘어간다 (다른 예문이 있으면 읽을 수 있게 멈춘다)
  useEffect(() => {
    if (!isSelf && result.correct && !f.leech && !f.unlocked && item.word.examples.length <= 1) {
      const t = setTimeout(onNext, 900)
      return () => clearTimeout(t)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // 단어 채우기에서 틀림: 오타 수준(정답과 1~2글자 차이)이면 「철자만 틀렸어요」를 먼저 권한다
  const answerWord = result.answer ?? item.word.lemma
  const typoLike = !!result.typed && typoDistance(result.typed, answerWord) <= Math.max(1, Math.floor(answerWord.length / 4))
  const split = f.askSplit && onSplit
  // 철자 실수가 아니라 다른 말을 쓴 것이면 글자를 견주지 않고 무엇인지 알려 준다 (12/27)
  const wrong = !result.correct && result.typed ? wrongKind(item.word, result.typed, answerWord) : null

  useEffect(() => {
    // 연상 문장을 쓰고 자판의 완료(Enter)를 누르면 저장하고 넘어간다 (12/14 S3: 저장 없이 넘어갔다). 한글 조합 중 Enter 는 무시
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.isComposing) return
      // 초점이 있는 단추는 그 단추만 눌린다 (12/28: 「뜻도 몰랐어요」에 Enter 를 눌렀는데 「철자만 틀림」으로 적혔다)
      if ((e.target as HTMLElement | null)?.closest?.('button, a, [role="button"]')) return
      if (split) split(typoLike)
      else if (f.leech) void saveMnemonic()
      else onNext()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const [asked, setAsked] = useState('')
  async function ask() {
    // 빈칸으로 냈던 바로 그 문장 (퀴즈 전용 문장·대표 뜻 예문을 번갈아 쓰는 규칙 그대로, 12/9)
    // 쓰기 단계의 빈칸 문장 카드는 다른 품사 뜻의 예문일 수 있다 (ReviewCard 와 같은 규칙으로 고른다)
    const typing = item.card.skill === 'spelling' && result.fmt === 'type'
    const ex = quizExampleAt(item.word, item.card.fsrs.reps, typing ? fillSenses(item.word, siblingPosOf(item.word)) : [])
    const how = await askClaude(buildQuestion(item.word, { sentence: item.card.skill === 'spelling' || result.asFill ? ex?.en : undefined, correct: result.correct }))
    setAsked(how === 'copied' ? '질문을 복사했어요. Claude 앱에 붙여 넣어 보내세요.' : '')
  }

  async function saveMnemonic() {
    if (memoTouched.current) await db.words.update(item.word.id, { mnemonic: mnemonic.trim() || undefined })
    onNext()
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-5 px-4 pt-4">
        {f.betMiss && (
          <div className={cn('flex flex-col gap-1 rounded-lg border-2 border-warning bg-warning/10 px-4 py-3', fineMotion() && 'fx-bet-miss')}>
            <span className="text-lg font-bold">😳 확신했는데 틀렸어요</span>
            <span className="text-meta leading-5 text-muted-foreground">{lines('확신하고 틀린 답은 오히려 더 잘 고쳐져요. 정답을 한 번 더 크게 소리 내 읽어 봐요.')}</span>
          </div>
        )}
        {!isSelf && (
          <div
            className={
              result.correct
                ? 'flex items-center gap-2 rounded-md bg-success-soft px-3 py-2 font-semibold text-success'
                : 'flex items-center gap-2 rounded-md bg-danger-soft px-3 py-2 font-semibold text-danger'
            }
          >
            {result.correct ? <Check className="size-5" /> : <X className="size-5" />}
            <span>
              {result.split === 'meaning'
                ? lines('뜻은 맞은 걸로 쳤어요. 철자는 빈칸 카드로 따로 연습해요.')
                : result.correct
                  ? '정답!'
                  : f.askSplit
                    ? lines('아깝다! 뜻은 알았나요?')
                    : f.bossHeld
                      ? lines('아깝다! 보스가 버텼어요. 정답을 보고 내일 다시 붙어요.')
                    : item.practice
                      ? lines('아깝다! 연습이라 채점에는 안 들어가요.')
                      : lines('아깝다! 조금 뒤에 다시 나와요.')}
            </span>
          </div>
        )}
        <h2 lang="en" className={cn('font-word font-bold', f.betMiss ? 'text-5xl text-warning' : 'text-4xl')} style={fitWord(result.answer ?? item.word.lemma, f.betMiss ? 48 : 36, f.betMiss ? 60 : 48)}>{result.answer ?? item.word.lemma}</h2>
        {f.betMiss && <p className="-mt-3 text-xl font-semibold">{item.card.skill === 'sense' && item.card.sense !== undefined ? item.word.moreSenses?.[item.card.sense]?.ko : item.word.ko}</p>}
        {/* 틀린 철자 보기 (말해보카 오답 팁): 내가 쓴 단어에서 정답과 다른 글자를 주황으로 */}
        {!result.correct && result.typed && showDiff && (
          <p className="-mt-3 flex flex-wrap items-baseline gap-x-2 rounded-md bg-muted px-3 py-2 text-body">
            <span lang="en" className="font-word text-lg">
              {wrong && wrong !== 'form'
                ? result.typed
                : markTyped(result.typed, answerWord).map((c, i) => (
                    <span key={i} className={c.ok ? '' : 'font-bold text-warning underline decoration-2 underline-offset-4'}>
                      {c.ch}
                    </span>
                  ))}
            </span>
            <span className="text-muted-foreground">{lines(wrong ? WRONG_NOTE[wrong] : spellAdvice(result.typed, answerWord))}</span>
            {f.again && <span className="w-full text-meta font-semibold text-warning">{wrong ? '아까도 똑같이 썼어요.' : '아까도 똑같이 썼어요. 위 정답과 한 글자씩 견줘 봐요.'}</span>}
          </p>
        )}
        {!result.correct && !result.typed && !isSelf && <p className="-mt-3 text-meta text-muted-foreground">아무것도 쓰지 않았어요</p>}
        {split && (
          <p className="-mt-2 text-meta leading-5 text-muted-foreground">
            {typoLike ? lines('철자만 살짝 틀린 것 같아요. 뜻을 알았다면 뜻은 맞은 걸로 칠게요.') : lines('뜻을 알았다면 뜻은 맞은 걸로 치고, 철자만 따로 연습해요.')}
          </p>
        )}
        {/* 「뜻은 알았나요?」도 스스로 채점하는 화면이라 뜻을 그림보다 먼저 (12/24 QA F5, 12/23 answerFirst 와 같게) */}
        <WordDetail word={item.word} exampleIndex={item.card.fsrs.reps} allExamples answerFirst={!!split} />
        {f.unlocked && (
          <p className="rounded-md bg-secondary px-3 py-2 text-sm text-secondary-foreground">
            {lines('새 카드 해금! 뜻을 익혀서 이 단어의 빈칸 문장, 듣기 카드가 열렸어요.')}
          </p>
        )}
        {/* 왜 틀렸는지 그 자리에서: 이 단어·문장을 담은 질문을 Claude 로 (앱 안 AI·티켓 없음) */}
        <button className="tap-44 flex items-center gap-1.5 self-start text-meta font-semibold text-muted-foreground" onClick={() => void ask()}>
          <MessageCircleQuestion className="size-4" /> Claude에게 묻기
        </button>
        {asked && <p className="-mt-3 text-meta text-success">{lines(asked)}</p>}
        {f.leech && (
          <div className="flex flex-col gap-2 rounded-md border border-warning/40 p-3">
            <p className="text-sm font-semibold text-warning">{lines('자꾸 도망가는 단어예요. 나만의 연상 문장으로 붙잡아 두면 다음에 같이 보여 줘요.')}</p>
            {f.paused && <p className="text-meta text-muted-foreground">{lines('뜻이 다시 자리 잡을 때까지(4일쯤) 이 단어의 빈칸, 듣기 카드는 쉬어요.')}</p>}
            <Input
              value={mnemonic}
              onChange={(e) => {
                memoTouched.current = true
                setMnemonic(e.target.value)
              }}
              aria-label="나만의 연상 문장" placeholder="예: abandon - 어! 밴(van)을 버리고 도망" />
          </div>
        )}
      </div>
      <div className="action-bar">
        {split ? (
          // 뜻이 먼저: 뜻을 알았으면 뜻 카드는 맞은 걸로 치고, 철자는 철자 카드에서 따로 연습한다
          <div className="flex flex-col gap-2">
            <Button size="lg" variant={typoLike ? 'default' : 'outline'} onClick={() => split(true)}>
              뜻은 알았고 철자만 틀렸어요
            </Button>
            <Button size="lg" variant={typoLike ? 'outline' : 'default'} onClick={() => split(false)}>
              뜻도 몰랐어요
            </Button>
          </div>
        ) : (
          <Button size="lg" className="w-full" onClick={f.leech ? saveMnemonic : onNext}>
            다음
          </Button>
        )}
      </div>
    </div>
  )
}

/** beat 는 견주기 화면(/dev/beat.html)이 예전 판과 새 판을 골라 보려고 준다. 앱에서는 설정을 따른다 */
function Done({ s, onExit, onDecisions, onMistakes, onAgain, onGo, beat }: { s: Summary; onExit: () => void; onDecisions?: () => void; onMistakes?: () => void; onAgain: (plan: NextPlan) => void; onGo?: (to: LightGo) => void; beat?: boolean }) {
  const [nextOpen, setNextOpen] = useState(false)
  const acc = s.cards ? Math.round((s.correct / s.cards) * 100) : 0
  // 끝 화면에는 윗줄이 없어서 화면 이름이 「뜻 카드」로 남고 초점도 사라졌다 (12/23)
  const h1 = useRef<HTMLHeadingElement>(null)
  useScreenTitle('학습 끝', h1)
  // 오늘 첫 판을 끝냈으면 친구들이 바로 축하 몸짓을 시작한다 (12/25). 무대가 뜬 뒤에 바뀐 값만 반응으로 받는다
  const [hooray, setHooray] = useState<{ pool: 'goal'; id: number }>()
  // 차례 (12/27): 불꽃이 눌렸다 솟아 내려앉는 순간(hit)에 숫자가 바뀌고 조각과 꽃가루가 터진다. 그 뒤로 글, 통계, 나머지가 차례로 올라온다.
  // 예전에는 꽃가루, 고리, 숫자, 통계가 모두 같은 때 나왔다. 설정 「움직임 그림」이 단순하게면 예전 그대로다
  const auto = useBeat()
  const on = beat ?? auto
  const T = cues([['hero', 120], ['hit', HERO_HIT], ['line', 220], ['stats', 200], ['rest', 320]] as const)
  const hit = useCue(T.hit, on)
  useEffect(() => {
    if (!s.firstToday) return
    const t = setTimeout(() => setHooray({ pool: 'goal', id: Date.now() }), on ? T.hit + 80 : 450)
    return () => clearTimeout(t)
  }, [s.firstToday]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex min-h-full flex-col">
      <h1 ref={h1} tabIndex={-1} className="sr-only">
        학습 끝
      </h1>
      {hit && <Confetti burst={s.rank.before && s.rank.after.tier.from > s.rank.before.tier.from ? 180 : 110} />}
      <div className="pt-top flex flex-1 flex-col items-center justify-center gap-6 px-6 pb-6 text-center">
        <div className="relative">
          {/* 오늘 첫 판을 끝냈으면 불꽃 둘레로 고리와 빛살이 퍼진다 (12/25). 자리는 px 로 잡는다: 글자를 키워도 화면 밖으로 넘치지 않게 (효과는 지름 282px 까지 퍼진다) */}
          {s.firstToday && hit && (
            <div className="pointer-events-none absolute top-1/2 left-1/2 size-[300px] -translate-x-1/2 -translate-y-1/2">
              <MomentFx kind="goal" />
            </div>
          )}
          {/* 오늘 첫 판이면 식은 불이 눌린 장면에서 켜진 불로 바뀐다 */}
          <Hero on={on} at={T.hero} was={s.firstToday ? <Emoji name="fire" className="size-24" /> : undefined} className={cn('flex size-32 items-center justify-center rounded-full bg-warning/12', !on && 'motion-safe:animate-[pop_600ms_ease-out]')}>
            <Emoji name="fire" className="size-24" />
          </Hero>
          <Burst on={on && s.firstToday} at={T.hit} />
          <Embers on={on && s.firstToday} at={T.hit + 260} />
        </div>
        {/* 오늘 첫 판이면 목표를 채운 몸짓(결승 테이프, 박 터뜨리기, 폭죽)을 한다 */}
        <KiwiStage count={2} mood="joy" pool={s.firstToday ? 'goal' : 'gladhop'} react={hooray} height={84} className="-my-2 w-full max-w-72" />
        <div>
          <p className="text-5xl font-bold tabular-nums">
            <Swap on={on} at={T.hit} from={s.firstToday ? `${Math.max(0, s.streak - 1)}일` : undefined} to={`${s.streak}일`} />
          </p>
          <Rise on={on} at={T.line}>
            <p className="mt-1 text-muted-foreground">{s.firstToday ? (s.streak <= 1 ? (s.best <= 1 ? '오늘부터 1일!' : '오늘부터 다시 1일!') : '연속 학습 이어 가기 성공!') : lines('한 판 더 했어요. 오늘 기록에 더했어요!')}</p>
          </Rise>
          {s.record && (
            <Rise on={on} at={T.line + 160} kind="pop">
              <p className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-warning">
                <Emoji name="trophy" className="size-6" /> 최고 기록 경신!
              </p>
            </Rise>
          )}
          {/* 12/25: 최고 기록을 넘은 날에는 벽에 새 눈금을 그리는 그림, 처음 공부한 날에는 첫 카드를 든 그림 */}
          {(s.record || (s.firstToday && s.streak <= 1 && s.best <= 1)) && (
            <Rise on={on} at={T.line + 240}>
              <SceneArt name={s.record ? 'record' : 'firstword'} className="mx-auto mt-4 max-w-40" />
            </Rise>
          )}
        </div>
        <div className="grid w-full grid-cols-3 gap-3">
          <Stat label="푼 카드" value={s.cards} on={on} at={T.stats} />
          <Stat label="정답률" value={acc} unit="%" on={on} at={T.stats + 80} />
          <Stat label="새 단어" value={s.newWords} on={on} at={T.stats + 160} />
        </div>
        {s.show && (
          <Rise on={on} at={T.rest} className="w-full">
            <HighlightPanel h={s.show.h} boss={s.show.boss} />
          </Rise>
        )}
        {s.bets && (
          <div className={cn('flex w-full flex-col gap-1 rounded-lg border border-warning/40 bg-warning/5 px-4 py-3 text-left', on && 'bt-rise')} style={on ? ({ '--at': T.rest + 90 } as CSSProperties) : undefined}>
            <span className="text-body font-bold">
              🎯 확신 적중 <Count on={on} at={T.rest + 260} to={s.bets.won} />/{s.bets.won + s.bets.lost}, 보너스 +<Count on={on} at={T.rest + 420} to={s.bets.won} />
            </span>
            {s.bets.acc && (
              <span className="text-meta text-muted-foreground">
                최근 {s.bets.acc.n}번 확신했을 때 정답률 {Math.round((s.bets.acc.ok / s.bets.acc.n) * 100)}%
                {s.bets.acc.ok / s.bets.acc.n >= 0.9 ? ', 확신이 잘 맞아요' : s.bets.acc.ok / s.bets.acc.n < 0.7 ? ', 확신을 조금 아껴 봐요' : ''}
              </span>
            )}
          </div>
        )}
        <Rise on={on} at={T.rest + 180} className="flex w-full flex-col items-center">
          {s.rank.after.measured ? <ScoreReveal before={s.rank.before} after={s.rank.after} kind="study" compact /> : <RankDelta before={s.rank.before} after={s.rank.after} />}
        </Rise>
      </div>
      {/* 단추는 처음부터 누를 수 있다. 축하가 닿는 순간까지만 흐리다 */}
      <div className="action-bar">
       <div className={cn('flex flex-col gap-2', on && 'bt-dim')} style={on ? ({ '--at': T.hit + 120 } as CSSProperties) : undefined}>
        {/* 오답노트 (12/10): 이번 판에 틀린 게 있으면 오늘 틀린 단어로 */}
        {onMistakes && s.cards > s.correct && (
          <Button size="lg" variant="outline" className="w-full" onClick={onMistakes}>
            오늘 틀린 단어 보기
          </Button>
        )}
        {onDecisions && s.intros > 0 && (
          <Button size="lg" variant="outline" className="w-full" onClick={onDecisions}>
            오늘 고른 단어 보기, 고치기
          </Button>
        )}
        {/* 다음 판 고르기: 「홈으로」와 같은 크기로 나란히. 큰 글자면 두 줄로 */}
        <div className="flex flex-wrap gap-2">
          {!!s.next?.choices.length && (
            <Button size="lg" variant="outline" className="flex-1 basis-[9.5rem]" data-coach="next-open" onClick={() => setNextOpen(true)}>
              다음 판 고르기
            </Button>
          )}
          <Button size="lg" className="flex-1 basis-[9.5rem]" onClick={onExit}>
            홈으로
          </Button>
        </div>
       </div>
      </div>
      {nextOpen && s.next && <NextSheet {...s.next} onPlan={onAgain} onGo={(to) => onGo?.(to)} onHome={onExit} onClose={() => setNextOpen(false)} />}
    </div>
  )
}

function Stat({ label, value, unit = '', on, at }: { label: string; value: number; unit?: string; on: boolean; at: number }) {
  return (
    <Rise on={on} at={at} className="rounded-lg border bg-card py-3">
      <p className="text-xl font-bold tabular-nums">
        <Count on={on} at={at + 120} to={value} format={(n) => `${n}${unit}`} />
      </p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </Rise>
  )
}

export type { CardRow, Summary as StudySummary }
export { Done as StudyDone }
