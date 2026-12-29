import { useCallback, useEffect, useRef, useState } from 'react'
import { speaker } from '@/speech/tts'
import { voiceText } from '@/speech/voiceFix'
import { SCENE_DONE, SceneArt } from '@/components/SceneArt'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { TimerBar, TopBar } from '@/components/TopBar'
import { Emoji } from '@/components/Emoji'
import { Eye } from 'lucide-react'
import { LeaveSheet, useBackGuard } from '@/components/LeaveSheet'
import { PosTag } from '@/features/study/WordDetail'
import { StudyBuddy, type BuddyPos, type BuddyReact, type BuddyShow } from '@/components/StudyBuddy'
import { MeaningCheck, type MeaningCheckResult } from './MeaningCheck'
import type { FilterBatch, Word } from '@/data/types'
import { computeRank, type Rank } from '@/srs/rank'
import { invalidateModel } from '@/srs/model'
import { RankDelta } from '@/features/rank/RankScreen'
import { ScoreReveal, ScoreStats } from './ScoreReveal'
import { sessionOf } from './scoreFx'
import { SwipeCard, type InputStyle } from '@/components/SwipeCard'
import { LEVELS, type PlacementResult } from '@/data/types'
import { getSettings, introduceWord, pendingChecks, restoreSnapshot, takeSnapshot, type UndoSnapshot } from '@/srs/session'
import { screenCheckDaysOf } from '@/srs/graduate'
import {
  TIME_LIMIT_MS,
  applyFastBulk,
  fastAllowed,
  listBatches,
  revertBatch,
  type FastSource,
  buildFastScreening,
  fastMore,
  pickRiskyForCheck,
  screenableByLevel,
  autoScreenBatch,
  recordScreenPace,
  buildPlacement,
  buildScreening,
  screeningProgress,
  scorePlacement,
  revertLow,
  type ScreeningResult,
  type YesNoAnswer,
  type YesNoItem,
} from './yesno'
import { fitWord } from '@/lib/fitWord'
import { lines } from '@/components/Lines'
import { KiwiStage } from '@/components/KiwiStage'
import { FAST_MAX_MISS, FAST_MORE, FAST_SAMPLE, fastScreenLevels, placementFastLevels, scoreEstimate, withoutGoal } from '@/srs/scoreLevel'
import type { Level } from '@/data/types'
import { db, getKV, setKV } from '@/db/db'
import { NumberField } from '@/components/ui/number'
import { beatOn } from '@/components/beat/cue'
import { cn, plainDots } from '@/lib/utils'
import { AutoSpeakToggle, SpeakOnShow } from '@/components/AutoSpeak'
import { useFoldMoving, usePageHidden } from '@/lib/fold'
import { resumed, useDraft } from '@/lib/draft'
import { ask } from '@/lib/ask'
import { SaveQueue } from '@/lib/saveQueue'

/** 어휘량 재기 이어 하기 (12/24): 단어는 id 만 적고 이어 할 때 단어장에서 다시 읽는다 */
interface PlacementDraft {
  items: (Omit<YesNoItem, 'word'> & { id?: string })[]
  i: number
  answers: { yes: boolean; ms: number }[]
  /** 뜻 확인 단계였으면 물을 단어 (이 단계는 처음부터 다시) */
  check?: string[]
}

type Mode = 'placement' | 'screening'
/** 거르기에서 맞았다고 한 단어는 일주일 뒤부터 뜻 카드로 한 번 더 확인 (뒤집어 보고 스스로 채점했으니). 대기가 많으면 28일까지 흩는다 (3차 A2, graduate.ts checkDaysOf) */
const SCREEN_CHECK_DAYS = 7

/** 시작 전 안내 (12/7: 캐릭터·아이콘으로 단계마다 자세히) */
interface IntroStep {
  emoji: string
  title: string
  desc: string
}
const COPY: Record<Mode, { title: string; say: string; lead: string; steps: IntroStep[] }> = {
  placement: {
    title: '어휘량 재기',
    say: '얼마나 아는지 재 볼까요?',
    lead: '내가 영어 단어를 몇 개쯤 아는지 재요.\n결과는 「내 어휘 위치」 점수에 바로 반영돼요.',
    steps: [
      { emoji: 'high-voltage', title: '5초 안에 골라요', desc: '단어가 하나씩 5초 동안 나와요.\n뜻을 아는 진짜 영어 단어면 「안다」를 눌러요.' },
      { emoji: 'eyes', title: '가짜 단어가 섞여 있어요', desc: '없는 단어를 안다고 하면\n그만큼 점수를 깎아서 계산해요.\n헷갈리면 「모름, 가짜」가 나아요.' },
      { emoji: 'chart-increasing', title: '새 단어 100개쯤마다', desc: '새 단어를 100개쯤 배울 때마다(늦어도 한 달에 한 번)\n다시 재면 어휘가 얼마나 늘었는지 보여요.\n일주일 안에 또 재는 건 권하지 않아요.' },
    ],
  },
  screening: {
    title: '아는 단어 거르기',
    say: '아는 건 빼고, 모르는 것만 남겨요!',
    lead: 'Oxford 5천 단어를 한 번씩 훑어서\n이미 아는 단어와 먼저 외울 단어로 나눠요.',
    steps: [
      { emoji: 'eyes', title: '단어를 보고 뜻을 떠올려요', desc: '머릿속으로 먼저 떠올려 봐요.\n시간 제한은 없어요.' },
      { emoji: 'card-index-dividers', title: '뒤집어서 맞춰 봐요', desc: '「뜻 보기」나 카드를 눌러 뒤집어요.\n아예 모르겠으면 바로 「모름」.' },
      { emoji: 'check-mark-button', title: '맞았어요 → 아는 단어', desc: '학습에서 빼고, 7~10일 뒤(많으면 4주 안에)\n뜻 카드로 한 번 더 확인해요.' },
      { emoji: 'bullseye', title: '틀렸어요, 모름 → 먼저 외울 단어', desc: '다음 거르기엔 안 나오고,\n새 단어를 배울 때 이 단어부터 나와요.' },
      { emoji: 'memo', title: '누를 때마다 저장돼요', desc: '중간에 나가도 고른 건 남아요.\n결과는 「내 어휘 위치」에도 반영돼요.' },
    ],
  },
}

export function CheckScreen({ mode, onExit, onDecisions, onScreening, onPlacement }: { mode: Mode; onExit: () => void; onDecisions?: () => void; onScreening?: () => void; onPlacement?: () => void }) {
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
  // 나갈 때 읽던 발음을 멈춘다 (12/14 S5: 홈에서도 끝까지 읽었다)
  useEffect(() => () => speaker.stop(), [])
  // 뜻 확인 단계 (안다/모른다가 끝난 뒤)
  const [checkWords, setCheckWords] = useState<Word[] | null>(null)
  const pendingAnswers = useRef<YesNoAnswer[]>([])
  const [back] = useState(() => (mode === 'placement' ? resumed<PlacementDraft>('placement') : null))

  const [inputStyle, setInputStyle] = useState<InputStyle>('swipe')
  // 거르기: 뜻을 뒤집었나
  const [flipped, setFlipped] = useState(false)
  useEffect(() => setFlipped(false), [i])
  const selfGrade = mode === 'screening'
  // 거르기에도 떠 있는 친구 (설정 「학습 친구」): 맞았어요 → 폴짝, 틀렸어요·모름 → 깜짝
  const [buddy, setBuddy] = useState<BuddyReact | undefined>()
  const [buddyPos, setBuddyPos] = useState<BuddyPos>('top')
  const [buddyShow, setBuddyShow] = useState<BuddyShow>('always')

  // 거르기 한 판 개수: 자동(내 속도로 5분쯤) 또는 직접 (12/7). 고른 건 설정에 남긴다
  const [batch, setBatch] = useState<'auto' | number>('auto')
  const [pace, setPace] = useState(0)
  const [customText, setCustomText] = useState('')
  // 시작 화면에 1차 분류 진행 (거르기)
  const [prog, setProg] = useState<{ done: number; left: number; toLearn: number } | null>(null)
  // 빠른 거르기 (시험 점수로 거의 다 알 수준을 표본 확인 → 한꺼번에)
  const [fastOffer, setFastOffer] = useState<{ levels: Level[]; left: number; from: string; src: FastSource } | null>(null)
  // 지금 하는 빠른 거르기의 근거 (끝나면 기록에 남긴다)
  const fastSrc = useRef<FastSource | undefined>(undefined)
  // 빠른 거르기 기록 (거르기 첫 화면에 보여 주고 한 건씩 되돌린다)
  const [batches, setBatches] = useState<FilterBatch[]>([])
  const [fast, setFast] = useState<Level[] | null>(null)
  // 표본을 10개 더 물은 수준 (12/9 C3 · 12/10 결정 ④: 하나 틀리면 10개 더)
  const moreAsked = useRef(new Set<string>())
  const [goal, setGoal] = useState<Level[]>([])
  // 빠른 거르기를 아직 못 쓸 때 (재기 결과·시험 점수가 없음): 어디서 시작하면 되는지 알려 준다
  const [fastHint, setFastHint] = useState(false)
  /** 시작 화면의 카드들을 그려도 되나 (다 읽은 뒤 한 번에) */
  const [headReady, setHeadReady] = useState(false)
  // 중간에 나가기 창 (아래 leave). 창이 떠 있는 동안 어휘량 재기 5초 시계를 멈추려고 여기서 선언한다 (12/10)
  const [askExit, setAskExit] = useState(false)
  // 접고 펴는 동안과 화면이 꺼진 동안 (12/24): 전에는 재다가 접으면 5초가 계속 가서 「모름」이 줄줄이 쌓였다
  const turning = useFoldMoving()
  const pageHidden = usePageHidden()
  const held = turning || pageHidden
  const heldAt = useRef<number | null>(null)
  const countOf = (b: 'auto' | number, p = pace) => (b === 'auto' ? autoScreenBatch(p) : b)
  // 글자마다 다시 뽑을 때 늦게 끝난 앞 요청이 이기지 않게 (12/20 D24: 150 을 치면 「시작 (15개)」가 남던 것)
  const batchSeq = useRef(0)
  /** 시작 단추를 눌렀다: 늦게 끝난 되돌리기가 문제 목록을 바꾸지 않게 (12/28) */
  const startedRef = useRef(false)
  const chooseBatch = async (b: 'auto' | number) => {
    const my = ++batchSeq.current
    setBatch(b)
    const next = await buildScreening(countOf(b))
    if (my !== batchSeq.current) return
    setItems(next)
    await setKV('settings', { ...(await getKV<Record<string, unknown>>('settings', {})), screenBatch: b })
  }

  useEffect(() => {
    let stale = false
    ;(async () => {
      const s = await getSettings()
      void computeRank().then((r) => (rankBefore.current = r))
      const b = s.screenBatch ?? 'auto'
      const p = await getKV<number>('screenPace', 0)
      const list = mode === 'placement' ? (back ? [] : await buildPlacement()) : await buildScreening(countOf(b, p))
      if (stale) return
      if (back) {
        const ids = back.items.map((x) => x.id).filter((x): x is string => !!x)
        const byId = new Map((await db.words.bulkGet(ids)).filter((w): w is Word => !!w).map((w) => [w.id, w]))
        const again: YesNoItem[] = back.items.map(({ id, ...x }) => ({ ...x, ...(id && byId.has(id) ? { word: byId.get(id)! } : {}) }))
        if (stale) return
        const past = back.answers.map((a, k) => ({ item: again[k], ...a }))
        // 이어서 할 때도 고르는 방식과 친구 설정은 내 설정대로 (12/24 QA: 아래까지 가지 않고 돌아가, 이어서 하면 기본값으로 바뀌었다)
        setInputStyle(s.inputStyle)
        setBuddyPos(s.buddyPos ?? 'top')
        setBuddyShow(s.buddyShow ?? 'always')
        setItems(again)
        setAnswers(past)
        setI(back.i)
        setStarted(true)
        // 다 답했는데 저장하지 못한 채 꺼졌던 재기: 저장부터 다시 (12/28)
        if (!back.check && back.i >= again.length) setUnsaved({ all: past, checks: [] })
        if (back.check) {
          pendingAnswers.current = past
          setCheckWords(back.check.map((id) => byId.get(id)).filter((w): w is Word => !!w))
        }
        return
      }
      setBatch(b)
      setPace(p)
      // 시작 화면의 카드들은 다 읽은 뒤 한꺼번에 그린다 (12/28: 하나씩 늦게 끼어들어 「한 판에 몇 개씩」 칩이 누르려는 순간 아래로 밀렸다)
      // 못 읽으면 그 카드만 뺀다
      const progP = mode === 'screening' ? screeningProgress().catch(() => null) : null
      const batchesP = mode === 'screening' ? listBatches().catch(() => null) : null
      // 빠른 거르기 대상: 어휘량 재기 결과가 있으면 그걸로(지금 실력을 직접 잰 것), 없으면 예전 시험 점수로
      const est = mode === 'screening' ? scoreEstimate(s.testScores) : null
      // 끝까지 한 재기만 근거로 (Duet T7: 중간에 저장한 재기는 수준마다 진짜 단어가 몇 개뿐이라, 다시 해 보기를 거듭하면 막아 둔 수준이 열렸다)
      const lastPlacement = mode === 'screening' ? (await getKV<PlacementResult[]>('placements', [])).filter((p) => !p.partial).at(-1) : undefined
      // 「이어서 거르기」 표시는 거르기 화면이 열리면 바로 지운다 (쓰이지 않고 남아 나중에 엉뚱하게 시작되지 않게)
      const autoFast = mode === 'screening' && (await getKV<boolean>('autoFast', false))
      if (autoFast) await setKV('autoFast', false)
      // 목표 수준(B2·C1)은 빠른 거르기에 쓰지 않는다 (12/9 결정 ③)
      const src: { levels: Level[]; source: FastSource } | null = lastPlacement
        ? {
            levels: withoutGoal(placementFastLevels(lastPlacement.levels), s.goalLevels),
            source: { kind: 'placement', label: `어휘량 재기 결과(${new Date(lastPlacement.at).getMonth() + 1}월 ${new Date(lastPlacement.at).getDate()}일)`, at: lastPlacement.at, rates: lastPlacement.levels },
          }
        : est
          ? { levels: withoutGoal(fastScreenLevels(est.words), s.goalLevels), source: { kind: 'scores', label: `${est.from.join(', ')} 점수` } }
          : null
      if (!stale) setGoal(s.goalLevels)
      let offer: { levels: Level[]; left: number; from: string; src: FastSource } | null = null
      if (src) {
        const counts = await screenableByLevel()
        const levels: Level[] = []
        for (const lv of src.levels) if ((counts[lv] ?? 0) > FAST_SAMPLE && (await fastAllowed(lv, src.source))) levels.push(lv)
        if (levels.length) offer = { levels, left: levels.reduce((n, lv) => n + (counts[lv] ?? 0), 0), from: src.source.label, src: src.source }
      }
      const [pg, bs] = await Promise.all([progP, batchesP])
      if (stale) return
      if (pg) setProg(pg)
      if (bs) setBatches(bs)
      if (mode === 'screening' && !src) setFastHint(true)
      setHeadReady(true)
      if (src && offer) {
        {
          const levels = offer.levels
          setFastOffer(offer)
          // 어휘량 재기 끝 화면에서 「이어서 거르기」로 왔으면 바로 시작
          if (autoFast) {
            fastSrc.current = src.source
            setItems(await buildFastScreening(levels))
            setFast(levels)
            setStarted(true)
            return
          }
        }
      }
      if (typeof b === 'number' && ![20, 50, 100, 200].includes(b)) setCustomText(String(b))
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
  const saving = useRef(new SaveQueue())
  const snaps = useRef<UndoSnapshot[]>([])
  // 맞았어요 → 아는 단어로 빼기, 틀렸어요·모름 → 「먼저 외울 단어」로 표시 (새 단어를 배울 때 먼저)
  const pendingRef = useRef<number | null>(null)
  const saveNow = (w: Word, ok: boolean, ms: number) => {
    saving.current.add(async () => {
      snaps.current.push(await takeSnapshot(w.id))
      // 확인은 7~10일 뒤로 흩는다 (12/10 결정 ⑩), 기다리는 확인 카드가 많으면 더 넓게(길어도 28일, 3차 A2)
      if (ok) {
        pendingRef.current ??= await pendingChecks()
        await introduceWord(w, { asKnown: true, checkInDays: screenCheckDaysOf(w.id, pendingRef.current++), via: 'check' })
      }
      await db.words.update(w.id, { screened: { at: Date.now(), ok, ms: Math.round(ms) } })
    })
  }
  const discardSaved = async () => {
    await saving.current.drop()
    for (const s of [...snaps.current].reverse()) await restoreSnapshot(s)
    snaps.current = []
  }

  // 12/10 F6: 저장(빠른 거르기 적용)이 끝나기 전에 다시 부르면 두 번 적용됐다 → 한 번만, 그동안 「저장하는 중」을 띄우고 나가기를 막는다
  const finishing = useRef(false)
  const [applying, setApplying] = useState(false)
  /** 저장에 실패한 답. 있으면 카드 대신 「다시 저장하기」 화면 (12/28: 실패 창을 닫으면 답해도 아무 일이 없는 마지막 카드에 머물렀다) */
  const [unsaved, setUnsaved] = useState<{ all: YesNoAnswer[]; checks: MeaningCheckResult[] } | null>(null)
  /** 다시 저장할 때 결과까지는 저장됐으면 그 결과를 쓴다 (어휘량 기록이 두 줄이 되지 않게) */
  const saved = useRef<PlacementResult | ScreeningResult | null>(null)
  const finish = useCallback(
    async (all: YesNoAnswer[], checks: MeaningCheckResult[] = []) => {
      if (finishing.current) return
      finishing.current = true
      setApplying(true)
      // 저장이 실패해도 「저장하는 중…」에 멈춰 뒤로 가기까지 막히지 않게 (12/14 S10)
      try {
      await saving.current.flush()
      const result = (saved.current ??=
        mode === 'placement'
          ? await scorePlacement(all, checks, { partial: all.length < (items?.length ?? 0) })
          : // 이미 하나씩 저장했으니 개수만 센다
            { known: all.filter((a) => a.yes).length, unknown: all.filter((a) => !a.yes).length, falseAlarm: 0, checkInDays: SCREEN_CHECK_DAYS, ...(fast ? { fast: await applyFastBulk(all, fast, fastSrc.current) } : {}), progress: await screeningProgress(), session: sessionOf(all) })
      if (mode === 'screening') await recordScreenPace(all.map((a) => a.ms))
      invalidateModel() // Duet T1: 방금 결과로 다시 셈
      setRank({ before: rankBefore.current, after: await computeRank() })
      if (mode === 'placement') setPlacement(result as PlacementResult)
      else setScreening(result as ScreeningResult)
      } catch (e) {
        console.warn('거르기, 재기 결과 저장 실패', e)
        finishing.current = false
        setApplying(false)
        // 12/27: 예전엔 아무 말 없이 마지막 카드에 머물렀다
        setUnsaved({ all, checks })
        if (await ask({ title: '결과를 저장하지 못했어요', text: '폰의 저장 공간을 확인해 주세요. 지금까지 고른 것은 이 화면에 남아 있어요.', yes: '다시 저장하기', no: '닫기' })) void finish(all, checks)
      } finally {
        setApplying(false)
      }
    },
    [mode, fast, items],
  )

  const answer = useCallback(
    (yes: boolean) => {
      if (!items || i >= items.length) return
      const next = [...answers, { item: items[i], yes, ms: performance.now() - shownAt.current }]
      setAnswers(next)
      if (selfGrade && items[i].word) saveNow(items[i].word!, yes, next[next.length - 1].ms)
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
      if (i + 1 >= items.length && selfGrade && fast) {
        // 빠른 거르기: 하나 틀린 수준은 10개를 더 묻고 이어 간다 (30개 중 29개여야 통과, 12/10 결정 ④).
        // 12/12: 통과 못 한 수준도 흔한 절반이 깨끗하면 그 절반만 더 물어 본다 (yesno.ts fastMore). 같은 물음을 두 번 내지 않게 표시해 둔다
        const plans = fast
          .map((lv) => ({ lv, more: fastMore(next, lv), key: '' }))
          .map((x) => ({ ...x, key: `${x.lv}:${x.more?.band ?? ''}:${next.filter((a) => a.item.word?.level === x.lv).length}` }))
          .filter((x) => x.more && !moreAsked.current.has(x.key))
        if (plans.length) {
          plans.forEach((x) => moreAsked.current.add(x.key))
          const asked = new Set(items.map((x) => x.word?.id).filter((x): x is string => !!x))
          void Promise.all(plans.map((x) => buildFastScreening([x.lv], x.more!.n, asked, x.more!.band))).then((lists) => {
            const more = lists.flat()
            if (!more.length) return void finish(next)
            setItems([...items, ...more])
            setBuddy({ pool: 'cheer', id: Date.now(), text: `🔎 ${plans.map((x) => `${x.lv}${x.more!.band ? ' 흔한 단어만' : ''} ${x.more!.n}개`).join(', ')} 더 볼게요` })
          })
          setI(i + 1)
          return
        }
      }
      if (i + 1 >= items.length) {
        // 안다고 한 단어가 3개 넘으면 10개까지 뜻을 확인하고 끝낸다
        const known = next.filter((a) => a.item.real && a.yes && a.item.word).map((a) => a.item.word!)
        // 거르기는 뒤집어서 이미 확인했으니 4지선다 뜻 확인은 건너뛴다
        // 12/12: 망설였거나 어려운 단어(「본 적만 있는 단어」가 몰리는 곳)에서 더 많이 묻는다
        const pick = selfGrade || known.length < 3 ? [] : pickRiskyForCheck(next, 10)
        if (pick.length >= 3) {
          pendingAnswers.current = next
          setCheckWords(pick)
        } else void finish(next)
      }
      setI(i + 1)
    },
    [answers, finish, i, items, selfGrade, fast],
  )

  // 5초 타이머. 시간이 지나면 「모름」 처리 (DET 도 시간 초과는 오답)
  useEffect(() => {
    // 저장을 기다리는 화면(unsaved)에서는 멈춘다: 안 보이는 단어가 5초마다 「모름」이 됐다 (12/28)
    if (!started || !items || i >= items.length || askExit || unsaved) return
    if (held) {
      heldAt.current ??= performance.now()
      return
    }
    // 거르기는 천천히 떠올려도 된다 (시간 제한 없음). 멈춘 만큼만 빼서 내 속도가 실제보다 빠르게 남지 않게 한다
    if (selfGrade && heldAt.current !== null) shownAt.current += performance.now() - heldAt.current
    else shownAt.current = performance.now()
    heldAt.current = null
    if (selfGrade) return
    // 재기는 그 단어를 5초부터 다시: 접는 사이 단어를 못 봤을 수 있다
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
  }, [started, i, items, askExit, held, unsaved]) // eslint-disable-line react-hooks/exhaustive-deps

  // 재는 도중에 앱이 꺼져도 이어서 하게 적어 둔다. 거르기는 고를 때마다 이미 저장한다
  useDraft('placement', mode === 'placement' && started && items && !placement && !applying && answers.length > 0
    ? ({
        items: items.map(({ word, ...x }) => ({ ...x, ...(word ? { id: word.id } : {}) })),
        i,
        answers: answers.map(({ yes, ms }) => ({ yes, ms })),
        ...(checkWords ? { check: checkWords.map((w) => w.id) } : {}),
      } satisfies PlacementDraft)
    : null, mode === 'placement')

  const copy = COPY[mode]

  // 중간에 나가기: 거르기는 지금까지 고른 것을 저장할지 묻는다 (휴대폰 뒤로 가기도 같이)
  // 12/10: 어휘량 재기도 묻는다 (예전엔 답한 게 말없이 사라졌다). 절반 넘게 답했으면 거기까지로 계산할 수 있다
  const leave = () => {
    if (checkWords || finishing.current) return // 뜻 확인 단계는 그 화면이 묻는다 · 저장하는 중엔 나가지 않는다 (F6)
    if (mode === 'screening' && started && !screening && answers.length > 0) setAskExit(true)
    else if (mode === 'placement' && started && !placement && answers.length > 0) setAskExit(true)
    else onExit()
  }
  useBackGuard(leave)
  const half = items ? Math.ceil(items.length / 2) : 0
  const leaveSheet = askExit && mode === 'placement' ? (
    <LeaveSheet
      summary={`${items?.length ?? 0}개 중 ${answers.length}개에 답했어요.`}
      canSave={answers.length >= half}
      note={answers.length >= half ? '지금까지 답한 것으로 어휘량을 계산해요. 끝까지 하면 더 정확해요.' : `절반(${half}개)은 넘게 답해야 어휘량을 계산할 수 있어요. 지금 나가면 이번 재기는 남지 않아요.`}
      confirmNote="저장하지 않으면 이번 재기에 답한 것이 모두 사라져요."
      onSave={() => {
        setAskExit(false)
        void finish(unsaved?.all ?? answers, unsaved?.checks)
      }}
      onDiscard={onExit}
      onStay={() => setAskExit(false)}
    />
  ) : askExit && (
    <LeaveSheet
      summary={`지금까지 ${answers.length}개를 골랐어요 (맞았어요 ${answers.filter((a) => a.yes).length}개).`}
      onSave={() => {
        setAskExit(false)
        void finish(unsaved?.all ?? answers, unsaved?.checks)
      }}
      autoSaved
      onDiscard={() => void discardSaved().then(onExit)}
      onStay={() => setAskExit(false)}
    />
  )

  if (placement) return <PlacementDone r={placement} rank={rank} onExit={onExit} onScreening={onScreening} />
  if (applying && !screening) return <p className="p-8 text-center text-muted-foreground">{fast ? '거른 단어를 저장하는 중…' : '저장하는 중…'}</p>
  if (checkWords && !screening)
    return (
      <MeaningCheck
        words={checkWords}
        title="뜻 확인"
        onExit={onExit}
        canSavePartial
        before={{
          summary: `어휘량 재기 ${pendingAnswers.current.length}개는 모두 답했어요.`,
          note: '저장하면 지금까지 답한 것으로 어휘량을 계산해요. 뜻 확인을 끝까지 하면 더 정확해요.',
          confirmNote: '저장하지 않으면 이번 재기에 답한 것이 모두 사라져요.',
        }}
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
        <div className="flex flex-1 flex-col gap-4 px-4 pt-2 pb-4">
          {/* 내 캐릭터가 한마디 */}
          <KiwiStage count={1} mood="joy" height={104} say={copy.say} className="-mb-1 w-full" />
          <p className="text-body leading-relaxed font-semibold whitespace-pre-line">{copy.lead}</p>
          {selfGrade && headReady && fastOffer && (
            <div className="flex flex-col gap-2 rounded-lg border border-primary/50 bg-secondary/40 px-4 py-3 text-note">
              <span className="font-semibold">⚡ 수준별로 빠르게 거르기</span>
              <span className="text-meta leading-5 text-muted-foreground">
                {fastOffer.from}로 보면 {fastOffer.levels.join(', ')} 수준은 대부분 알 거예요. 수준마다 {FAST_SAMPLE}개를 확인해서 다 맞으면 나머지 {fastOffer.left.toLocaleString()}개를 한꺼번에 아는 단어로 빼요. 하나 틀리면 {FAST_MORE}개를 더 물어봐요. 통과 못 해도 그 수준의 흔한 단어 절반을 다 맞히면 그 절반은 빼요. 통과 못 한 수준은 다음 어휘량 재기 뒤에 다시 할 수 있어요.
                <br />그중 5개에 하나는 1주~한 달 사이에 뜻 카드로 다시 확인해요. 아주 쉬운 단어는 묻지 않아요.
                {goal.length > 0 && <><br />목표 수준({goal.join(', ')})은 하나씩 걸러요. 단기 목표 숫자를 확인한 단어로만 채우려고요.</>}
              </span>
              <Button
                size="lg"
                onClick={async () => {
                  fastSrc.current = fastOffer.src
                  batchSeq.current++
                  startedRef.current = true
                  setItems(await buildFastScreening(fastOffer.levels))
                  setFast(fastOffer.levels)
                  setStarted(true)
                }}
              >
                빠르게 거르기 ({fastOffer.levels.length * FAST_SAMPLE}개 확인)
              </Button>
            </div>
          )}
          {selfGrade && headReady && batches.length > 0 && <BatchHistory batches={batches} onChange={() => {
            // 되돌리면 남은 수와 이번에 거를 단어도 달라진다 (12/28)
            void listBatches().then(setBatches)
            void screeningProgress().then(setProg)
            // 그 사이에 시작했거나 개수를 바꿨으면 늦게 온 목록을 쓰지 않는다
            const my = ++batchSeq.current
            void buildScreening(countOf(batch)).then((next) => my === batchSeq.current && !startedRef.current && setItems(next))
          }} />}
          {selfGrade && headReady && !fastOffer && fastHint && (
            <div className="flex flex-col gap-2 rounded-lg border border-dashed border-primary/50 px-4 py-3 text-note">
              <span className="font-semibold">⚡ 수준별로 빠르게 거르기</span>
              <span className="text-meta leading-5 text-muted-foreground">
                「어휘량 재기」를 한 번 하면(약 3분), 거의 다 아는 쉬운 수준을 {FAST_SAMPLE}개씩만 확인하고 한꺼번에 거를 수 있어요.
                <br />예전 시험 점수(설정 → 목표, 실력)를 넣어도 돼요.
              </span>
              {onPlacement && (
                <Button size="lg" variant="outline" onClick={onPlacement}>
                  어휘량 재기 먼저 하기
                </Button>
              )}
            </div>
          )}
          {selfGrade && headReady && prog && (
            <div className="flex flex-col gap-2 rounded-lg border bg-card px-4 py-3 text-note">
              <div className="flex items-baseline justify-between">
                <span className="font-semibold">1차 분류 진행</span>
                <span className="tabular-nums text-muted-foreground">
                  {prog.done.toLocaleString()} / {(prog.done + prog.left).toLocaleString()}
                </span>
              </div>
              <Progress label={null} value={prog.done / Math.max(1, prog.done + prog.left)} />
              <span className="text-cap leading-5 text-muted-foreground">
                남은 {prog.left.toLocaleString()}개, 먼저 외울 단어 {prog.toLearn.toLocaleString()}개
                <br />
                기록이 적을 땐 쉬운 수준(A1)부터, 기록이 쌓이면 알 것 같은 목표 단어부터 나와요.
              </span>
            </div>
          )}
          {selfGrade && headReady && (
            <div className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-3">
              <span className="text-sm font-semibold">한 판에 몇 개씩 할까요?</span>
              <div className="flex flex-wrap gap-2">
                {(['auto', 20, 50, 100, 200, 'custom'] as const).map((b) => {
                  const custom = b === 'custom'
                  const on = custom ? typeof batch === 'number' && ![20, 50, 100, 200].includes(batch) || customText !== '' && batch === Number(customText) : batch === b
                  return (
                    <button
                      key={String(b)}
                      onClick={() => {
                        if (custom) setCustomText(customText || String(countOf(batch)))
                        else {
                          setCustomText('')
                          void chooseBatch(b)
                        }
                      }}
                      aria-pressed={on || (custom && customText !== '')}
                      className={cn('min-h-11 rounded-full border px-4 text-sm font-semibold', on || (custom && customText !== '') ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                    >
                      {b === 'auto' ? '자동' : custom ? '직접' : `${b}개`}
                    </button>
                  )
                })}
              </div>
              {customText !== '' && (
                <NumberField
                  label="한 판 개수"
                  unit="개"
                  min={5}
                  max={500}
                  step={5}
                  value={Number(customText)}
                  onChange={(n) => {
                    setCustomText(String(n))
                    void chooseBatch(n)
                  }}
                />
              )}
              <span className="text-xs leading-5 text-muted-foreground">
                {batch === 'auto'
                  ? pace
                    ? `자동: 내 속도(한 장 약 ${Math.round(pace / 1000)}초)로 5분쯤 할 만큼 나와요.`
                    : '자동: 처음엔 50개, 다음부터는 5분쯤 할 만큼 나와요.'
                  : '고른 개수는 다음에도 그대로예요.'}
              </span>
            </div>
          )}
          <ol className="flex flex-col gap-2">
            {copy.steps.map((st, k) => (
              <li key={st.title} className="flex items-start gap-3 rounded-lg bg-muted/50 px-3 py-3">
                <span className="relative shrink-0">
                  <Emoji name={st.emoji} className="size-10" />
                  <span className="absolute -top-1 -left-1 flex size-5 items-center justify-center rounded-full bg-primary text-cap font-bold text-primary-foreground">{k + 1}</span>
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-body font-semibold">{st.title}</span>
                  <span className="text-meta leading-5 whitespace-pre-line text-muted-foreground">{st.desc}</span>
                </span>
              </li>
            ))}
          </ol>
          {items && items.length === 0 && (
            <p className="text-body text-warning">
              {selfGrade && prog && prog.left > 0
                ? lines('지금 하나씩 거를 단어가 없어요. 남은 단어는 내 기록으로 보면 거의 다 알거나(학습할 때 「알아요」로 빠르게) 거의 모르는 단어(새 단어로 바로 배워요)예요.')
                : '거를 단어가 남아 있지 않아요.'}
            </p>
          )}
        </div>
        <div className="action-bar">
          <Button size="lg" className="w-full" disabled={!items?.length} onClick={() => {
            batchSeq.current++
            startedRef.current = true
            setStarted(true)
          }}>
            {items ? `시작 (${items.length}개)` : '준비 중…'}
          </Button>
        </div>
      </div>
    )
  }

  if (unsaved)
    return (
      <div className="flex min-h-full flex-col">
        {leaveSheet}
        <TopBar title={copy.title} onBack={leave} />
        <div className="flex flex-1 flex-col justify-center gap-2 px-4 break-keep">
          <p className="text-lg font-bold">아직 저장하지 못했어요</p>
          <p className="text-body text-muted-foreground">{unsaved.all.length}개에 답한 것이 이 화면에 남아 있어요. 폰의 저장 공간을 비운 다음 다시 저장해 주세요.</p>
        </div>
        <div className="action-bar">
          <Button size="lg" className="w-full" onClick={() => void finish(unsaved.all, unsaved.checks)}>
            다시 저장하기
          </Button>
        </div>
      </div>
    )

  const item = items![Math.min(i, items!.length - 1)]
  if (selfGrade && item.word) {
    const w = item.word
    return (
      <div className="flex min-h-full flex-col">
        <StudyBuddy pos={buddyPos} show={buddyShow} react={buddy} />
        {leaveSheet}
        <TopBar
          title={copy.title}
          onBack={leave}
          right={
            <div className="flex items-center gap-2 pr-3">
              <AutoSpeakToggle />
              <span className="text-sm text-muted-foreground">{Math.min(i + 1, items!.length)} / {items!.length}</span>
            </div>
          }
        />
        {/* 카드 글자와 발음을 같이 (윗줄 「발음」, 12/11) */}
        {/* 열쇠는 아래 카드와 달라야 한다: 둘 다 i 면 React 가 같은 칸으로 헷갈린다 (12/22) */}
        <SpeakOnShow key={`say-${i}`} text={voiceText(w)} />
        {/* 위 가운데 친구는 위 막대 바로 아래, 진행 막대 위에 선다 (StudyBuddy, 12/13) */}
        {buddyPos === 'top' && buddyShow === 'always' && <div aria-hidden className="h-14 shrink-0 [body:has(:is(input:not([type=range]),textarea):focus)_&]:h-2" />}
        <div className="px-4">
          <Progress label={null} value={i / items!.length} />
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
                {/* 새 단어가 뜬 직후(0.3초)의 누름은 무시 (12/14 S1): 「모름」을 두 번 빠르게 누르면 다음 단어가 보지도 않고 모름이 됐다 */}
                <Button size="lg" variant="outline" className="flex-1 px-4" onClick={() => performance.now() - shownAt.current >= 300 && answer(false)}>
                  모름
                </Button>
                <Button size="lg" className="flex-[2] px-4 whitespace-nowrap" onClick={() => setFlipped(true)}>
                  <Eye /> 뜻 보기
                </Button>
              </div>
            )
          }
        >
          <div className="flex flex-1 flex-col items-start justify-center gap-4 p-6">
            <p lang="en" className="font-word text-5xl font-bold tracking-wide" style={fitWord(w.lemma, 48, 96)}>{w.lemma}</p>
            {flipped ? (
              <div className="card-in flex flex-col items-start gap-2">
                <PosTag pos={w.pos} />
                <p className="text-xl leading-8 font-semibold break-keep">{plainDots(w.ko)}</p>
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
      {leaveSheet}
      <TopBar title={copy.title} onBack={leave} right={<span className="pr-3 text-sm text-muted-foreground">{Math.min(i + 1, items!.length)} / {items!.length}</span>} />
      <div className="px-4">
        <Progress label={null} value={i / items!.length} />
      </div>
      <SwipeCard
        key={i}
        mode={inputStyle}
        labels={{ left: '모름, 가짜', right: '안다' }}
        tones={{ left: 'outline', right: 'default' }}
        onSwipe={(dir) => answer(dir === 'right')}
      >
        <div className="flex flex-1 flex-col items-center justify-center gap-8 p-6">
          <p lang="en" className="font-word text-5xl font-bold tracking-wide" style={fitWord(item.text, 48, 96)}>{item.text}</p>
          <div className="w-48">
            <TimerBar total={TIME_LIMIT_MS} left={left} />
          </div>
        </div>
      </SwipeCard>
    </div>
  )
}

/** 빠른 거르기 기록: 언제·근거·수준·확인 결과·뺀 단어 수·상태, 적용 중인 기록은 되돌리기 (db.batches) */
function BatchHistory({ batches, onChange }: { batches: FilterBatch[]; onChange: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState('')
  const applied = batches.filter((b) => b.state === 'applied')
  const day = (t: number) => `${new Date(t).getMonth() + 1}월 ${new Date(t).getDate()}일`
  const WHY = { placement: '어휘량 재기에서 수준이 낮게 나와서', checks: '확인 카드 통과율이 낮아서', manual: '직접 되돌림' } as const
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card px-4 py-3 text-note">
      <button className="flex items-center justify-between text-left font-semibold" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span>
          📋 빠른 거르기 기록 <span className="font-normal text-muted-foreground">(적용 중 {applied.length}건, 뺀 단어 {applied.reduce((n, b) => n + b.words, 0).toLocaleString()}개)</span>
        </span>
        <span className="text-muted-foreground">{open ? '접기' : '보기'}</span>
      </button>
      {open &&
        batches.map((b) => (
          <div key={b.id} className={cn('flex items-start gap-2 border-t pt-2 text-meta leading-5', beatOn() && 'bt-open')}>
            <span className="flex-1">
              <b>{b.level}{b.band ? ' 흔한 절반' : ''}</b>, {day(b.at)}, {b.sourceLabel}
              <br />
              확인 {b.asked}개 중 {b.ok}개 →{' '}
              {b.state === 'applied' ? (
                <span className="text-success">{b.words.toLocaleString()}개 아는 단어로 (적용 중)</span>
              ) : b.state === 'failed' ? (
                <span className="text-muted-foreground">통과 못 해 그대로 둠</span>
              ) : (
                <span className="text-warning">
                  되돌림 {b.revertedAt ? day(b.revertedAt) : ''}, {b.revertReason ? WHY[b.revertReason] : ''} ({(b.revertedWords ?? 0).toLocaleString()}개)
                </span>
              )}
            </span>
            {b.state === 'applied' && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy === b.id}
                onClick={async () => {
                  setBusy(b.id)
                  await revertBatch(b.id, 'manual')
                  setBusy('')
                  onChange()
                }}
              >
                되돌리기
              </Button>
            )}
          </div>
        ))}
    </div>
  )
}

/** 낮게 나온 수준의 빠른 거르기를 되돌릴지 묻기 (12/10 결정 ⑤: 예전엔 저절로 되돌렸다) */
function LowBatches({ r }: { r: PlacementResult }) {
  const [low, setLow] = useState(r.lowBatches ?? [])
  const [done, setDone] = useState<{ level: Level; words: number; rate: number }[]>([])
  if (!low.length && !done.length) return null
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-warning/50 bg-warning/5 px-4 py-3 text-note">
      {low.map((x) => (
        <div key={x.level} className="flex flex-col gap-1.5">
          <span className="text-meta leading-5">
            <b>{x.level}</b> 수준이 이번엔 {Math.round(x.rate * 100)}%로 나왔어요. 전에 한꺼번에 뺀 단어 중 아직 확인 안 한 <b>{x.words.toLocaleString()}개</b>를 다시 거를 단어로 돌릴까요?
          </span>
          <span className="text-cap text-muted-foreground">재기 한 번은 수준마다 12개라 다 아는 수준도 열에 하나꼴로 낮게 나와요. 잘 모르겠으면 그대로 두고 다음 재기를 봐도 돼요.</span>
          <Button
            size="sm"
            variant="outline"
            className="self-start"
            onClick={() =>
              void revertLow(r, [x.level]).then((rv) => {
                setLow((l) => l.filter((y) => y.level !== x.level))
                setDone((d) => [...d, ...rv])
              })
            }
          >
            {x.level} 다시 거르기로
          </Button>
        </div>
      ))}
      {done.map((x) => (
        <span key={x.level} className="text-meta leading-5">
          ↩️ <b>{x.level}</b> {x.words.toLocaleString()}개를 다시 거를 단어로 돌렸어요.
        </span>
      ))}
    </div>
  )
}

function PlacementDone({ r, rank, onExit, onScreening }: { r: PlacementResult; rank: { before: Rank | null; after: Rank } | null; onExit: () => void; onScreening?: () => void }) {
  // 말해보카처럼: 재기가 끝나면 거의 다 아는 수준을 바로 이어서 한 번에 거른다 (수준마다 표본 확인)
  const [fastLv, setFastLv] = useState<{ levels: Level[]; left: number } | null>(null)
  useEffect(() => {
    // 중간에 저장한 재기로는 바로 이어 거르지 않는다 (Duet T7)
    if (r.partial) return
    void (async () => {
      const counts = await screenableByLevel()
      const src: FastSource = { kind: 'placement', label: '어휘량 재기 결과', at: r.at, rates: r.levels }
      const levels: Level[] = []
      // 목표 수준은 빠른 거르기에 쓰지 않는다 (12/9 결정 ③)
      const goal = (await getSettings()).goalLevels
      for (const lv of withoutGoal(placementFastLevels(r.levels), goal)) if ((counts[lv] ?? 0) > FAST_SAMPLE && (await fastAllowed(lv, src))) levels.push(lv)
      if (levels.length) setFastLv({ levels, left: levels.reduce((n, lv) => n + (counts[lv] ?? 0), 0) })
    })()
  }, [r])
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="어휘량 결과" onBack={onExit} />
      <div className="flex flex-1 flex-col gap-4 px-4 pt-2 pb-4">
        {rank?.after.measured && <ScoreReveal before={rank.before} after={rank.after} kind="placement" />}
        <Card>
          <CardContent className="flex flex-col gap-3 pt-4">
            {LEVELS.filter((l) => r.levels[l] !== undefined).map((l) => (
              <div key={l} className="flex items-center gap-3">
                <span className="w-8 text-sm font-semibold">{l}</span>
                <Progress label={null} value={r.levels[l] ?? 0} className="h-3" />
                <span className="w-12 text-right text-sm tabular-nums">{Math.round((r.levels[l] ?? 0) * 100)}%</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <p className="text-body leading-relaxed">
          <b>{r.startLevel}</b> 단어부터 시작해요.
          {r.estimatedWords !== null && <><br />추정 어휘량은 Oxford 5000 기준 약 <b>{r.estimatedWords.toLocaleString()}</b>개예요{r.estimatedRange ? <span className="text-muted-foreground"> (±{r.estimatedRange.toLocaleString()}개, 재기 한 번이라 흔들릴 수 있어요)</span> : null}.</>}
        </p>
        <LowBatches r={r} />
        {r.meaningCheck && (
          <p className="text-sm text-muted-foreground">
            안다고 한 단어 {r.meaningCheck.asked}개 중 뜻까지 맞힌 건 <b className="text-foreground">{r.meaningCheck.correct}개</b>예요.
            <br />
            {r.meaningCheck.risky ? '오래 망설였거나 드문 단어를 더 많이 물었고, 수준마다 그런 답이 많은 만큼 반영해서 계산했어요.' : '그만큼 반영해서 계산했어요.'}
          </p>
        )}
        {r.reverted && r.reverted.length > 0 && (
          <div className="flex flex-col gap-1.5 rounded-lg border border-warning/50 bg-warning/5 px-4 py-3 text-note">
            <span className="font-semibold">↩️ 다시 거르기로 돌려놨어요</span>
            {r.reverted.map((x) => (
              <span key={x.level} className="text-meta leading-5">
                <b>{x.level}</b> 이번 재기 {Math.round(x.rate * 100)}% → 전에 한꺼번에 뺀 단어 중 아직 확인 안 한 <b>{x.words.toLocaleString()}개</b>를 다시 거를 단어로 되돌렸어요.
              </span>
            ))}
            <span className="text-cap text-muted-foreground">확인 카드로 이미 맞힌 단어는 그대로 아는 단어예요. 「아는 단어 거르기」에서 하나씩 다시 걸러요.</span>
          </div>
        )}
        {fastLv && onScreening && (
          <div className="flex flex-col gap-2 rounded-lg border border-primary/50 bg-secondary/40 px-4 py-3 text-note">
            <span className="font-semibold">⚡ 이어서 한 번에 거르기</span>
            <span className="text-meta leading-5 text-muted-foreground">
              {fastLv.levels.join(', ')} 수준은 대부분 알 거예요. 수준마다 {FAST_SAMPLE}개를 확인해서 다 맞으면(하나 틀리면 {FAST_MORE}개 더) 나머지 {fastLv.left.toLocaleString()}개를 아는 단어로 빼요. 통과 못 해도 흔한 단어 절반을 다 맞히면 그 절반은 빼요. 그래야 새 단어가 정말 모르는 단어부터 나와요.
            </span>
            <Button
              size="lg"
              onClick={async () => {
                await setKV('autoFast', true)
                onScreening()
              }}
            >
              이어서 거르기 ({fastLv.levels.length * FAST_SAMPLE}개 확인)
            </Button>
          </div>
        )}
        {rank && (rank.after.measured ? <ScoreStats before={rank.before} after={rank.after} kind="placement" /> : <RankDelta before={rank.before} after={rank.after} />)}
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
      <div className="flex flex-1 flex-col gap-3 px-4 pt-4 pb-4 text-body leading-relaxed">
        {rank?.after.measured ? <ScoreReveal before={rank.before} after={rank.after} kind="screening" /> : <SceneArt name={SCENE_DONE} className="self-center" />}
        <p>
          맞힌 단어 <b>{r.known}</b>개는 아는 단어로 뺐어요.
          <br />
          틀리거나 모른 단어 <b>{r.unknown}</b>개는 「먼저 외울 단어」로 표시했어요. 새 단어를 배울 때 이 단어부터 나와요.
        </p>
        {r.fast && r.fast.length > 0 && (
          <div className="flex flex-col gap-2 rounded-lg border border-success/50 bg-success/5 px-4 py-3 text-note">
            <span className="flex items-center justify-between font-semibold">
              ⚡ 빠른 거르기 결과
              <span className="rounded-full bg-success/15 px-2 py-0.5 text-cap text-success">✓ 저장했어요</span>
            </span>
            {r.fast.map((f) => (
              <span key={f.level} className="flex flex-col text-meta leading-5">
                <span>
                  <b>{f.level}</b> 확인 {f.asked}개 중 {f.ok}개 맞음 ({f.asked ? Math.round((f.ok / f.asked) * 100) : 0}%)
                </span>
                {f.passed ? (
                  <span className="text-success">→ 나머지 {f.bulk.toLocaleString()}개를 아는 단어로 뺐어요. 그중 5개에 하나는 1주~한 달 뒤 뜻 카드로 다시 확인해요.</span>
                ) : f.band ? (
                  <span className="text-success">
                    → 수준 전체는 통과 못 했지만, 흔한 단어 절반은 {f.band.asked}개 중 {f.band.ok}개를 맞혀서 그 절반의 나머지 {f.band.bulk.toLocaleString()}개를 아는 단어로 뺐어요. 그중 5개에 하나는 뜻 카드로 다시 확인해요. 드문 절반은 하나씩 거르기에서 걸러요.
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    → {f.asked - f.ok > FAST_MAX_MISS ? (f.asked > FAST_SAMPLE ? `${f.asked}개 중 ${f.asked - FAST_MAX_MISS}개를 못 넘어서` : `${FAST_MAX_MISS + 1}개 이상 틀려서`) : '더 확인할 단어를 다 못 봐서'} 그대로 두었어요. 하나씩 거르기에서 걸러요.
                  </span>
                )}
              </span>
            ))}
            <span className="text-cap text-muted-foreground">기록은 「아는 단어 거르기」 첫 화면의 「빠른 거르기 기록」에 남고, 거기서 되돌릴 수 있어요. 다음 어휘량 재기에서 그 수준이 낮게 나오면 확인 안 한 단어는 저절로 다시 거를 단어로 돌아가요.</span>
          </div>
        )}
        {r.progress && (
          <div className="flex flex-col gap-2 rounded-lg border bg-card px-4 py-3 text-note">
            <div className="flex items-baseline justify-between">
              <span className="font-semibold">단어 1차 분류</span>
              <span className="tabular-nums text-muted-foreground">
                {r.progress.done.toLocaleString()} / {(r.progress.done + r.progress.left).toLocaleString()}
              </span>
            </div>
            <Progress label={null} value={r.progress.done / Math.max(1, r.progress.done + r.progress.left)} />
            <span className="text-meta text-muted-foreground">
              남은 {r.progress.left.toLocaleString()}개, 먼저 외울 단어 {r.progress.toLearn.toLocaleString()}개
            </span>
          </div>
        )}
        <p className="text-muted-foreground">
          뺀 단어는 {r.checkInDays}~{r.checkInDays + 3}일 뒤 뜻 카드로 한 번 더 확인해요.
        </p>
        {rank && (rank.after.measured ? <ScoreStats before={rank.before} after={rank.after} kind="screening" session={r.session} /> : <RankDelta before={rank.before} after={rank.after} />)}
      </div>
      <div className="action-bar flex flex-col gap-2">
        {onDecisions && r.known > 0 && (
          <Button size="lg" variant="outline" className="w-full" onClick={onDecisions}>
            안다고 한 단어 보기, 고치기
          </Button>
        )}
        <Button size="lg" className="w-full" onClick={onExit}>
          확인
        </Button>
      </div>
    </div>
  )
}
