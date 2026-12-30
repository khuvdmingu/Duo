import { keepModel, learnerModel } from '@/srs/model'
import { SCENE_BACK, SceneArt } from '@/components/SceneArt'
import { DEFAULT_CHARACTER, palText, partyList } from '@/components/clawd'
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Burst, Fresh, useBeat, useWas } from '@/components/beat/Beat'
import { useScreenTitle } from '@/components/TopBar'
import { NAV_SPACE } from '@/components/NavBar'
import { useScrollMemory } from '@/lib/scrollMemory'
import { pressable } from '@/lib/press'
import { Bell, ChevronRight, Download, Settings as SettingsIcon, ShieldAlert } from 'lucide-react'
import { Emoji } from '@/components/Emoji'
import { lines } from '@/components/Lines'
import { cheer, msToNextQuote, quoteNow } from '@/data/quotes'
import { RankCard } from '@/features/rank/RankScreen'
import { StartSheet } from '@/features/study/StartSheet'
import { quizModeOf, saveQuizMode } from '@/srs/quizMode'
import { KiwiStage } from '@/components/KiwiStage'
import { stageWeather, type StageWeather } from '@/lib/weather'
import { CloudRain, Plane, Snowflake, Wind } from 'lucide-react'
import { slotAt, slotOfTime, slotsLeftToday } from '@/lib/slots'
import { computeRank, type Rank } from '@/srs/rank'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { getKV, setKV } from '@/db/db'
import { DEFAULT_SETTINGS, type PlacementResult, type Settings } from '@/data/types'
import { fly } from '@/components/beat/flight'
import { cn, daysUntil, startOfDayOffset, startOfToday } from '@/lib/utils'
import { computeGoal, dailyNewTarget, LAST_STRETCH_DAYS, type GoalProgress } from '@/srs/progress'
import { bulkWatch, reopenBulkLevel, screenable, unscreenedGoal, type BulkWatch } from '@/features/check/yesno'
import { checkCardSec, dueCounts, getSettings, introducedToday, MAX_REVIEWS, newWordBudget, restEasyChecks, reviewCap } from '@/srs/session'
import { reviewMinutes, studyPace, type Pace } from '@/srs/pace'
import { forecastFits, lastGoalForecast, shownPct, type GoalForecast } from '@/srs/forecast'
import { isSnoozed } from '@/srs/snooze'
import { AWAY_DAYS, addDays, awayDays, dayKey, getDays, keepTravelDay, keptDay, streakOf, type DayMap } from '@/srs/streak'
import { feelSfx } from '@/lib/feelSfx'
import { labOn } from '@/fun/lab'
import { settleStreakPlus, type StreakPlusState } from '@/fun/streakPlus'
import { StreakPlusPanel } from '@/fun/StreakPlusPanel'
import { HEAD_START } from '@/fun/LabProgress'
import { dexSummary } from '@/fun/dex'
import { ClawdActor, Coach, useCoach } from '@/fun/Coach'
import { COACH } from '@/fun/coachScripts'
import { TourCoach } from '@/features/tour/TourCoach'
import { goalHead } from './goalText'
import { reached } from '@/srs/forecastScale'
import { homeSteps, homeTour, type FeatureGo } from '@/features/tour/tourScripts'
import { rememberReminderInputs, scheduleSlotReminders } from '@/native/reminder'
import { updateWidget, widgetDday } from '@/native/widget'
import { pullWidgetAnswers } from '@/srs/widgetAnswers'
import { quizAlt, shortKo } from '@/native/widgetQuiz'
import { trendOf } from '@/features/check/scoreFx'
import { SOURCE_LABEL, getListenPrefs, getPhase, phaseLeft, plannedCount, prepareForWidget, syncFromPlayer, syncFromWidget, type ListenSource } from '@/features/listen/listenPlan'
import { headsetOn, packManifest, packStatus, packSupported } from '@/native/audioPack'
import { loadPlant, plantLine, type PlantView } from '@/srs/plant'
import { bgmConfigure } from '@/lib/bgm'
import { exampleAt, POS_KO } from '@/features/study/WordDetail'
import { meansSame } from '@/data/sameMeaning'
import { plainExample } from '@/data/load'
import { checkForUpdate, type UpdateInfo } from '@/native/update'
import { UpdateLink } from '@/components/UpdateLink'
import { exportBackup } from '@/backup/backup'
import { allWords, db } from '@/db/db'
import { AttendanceSheet, UpdatesSheet, checkAttendance, hasUnseenChanges, type Attendance } from './HomeSheets'
import { nextReading, readingProgress } from '@/features/reading/ReadingScreen'
import { READINGS, type Reading } from '@/data/readings'
import { freshState, type ComposeState } from '@/features/compose/skill'
import { composeMinutes, composeReady } from '@/features/compose/round'
import { DAILY_ROUNDS as COMPOSE_DAILY } from '@/features/compose/tuning'
import { TodayHeader } from '@/features/today/TodayHeader'
import { RadioHomeCard } from '@/features/radio/RadioHomeCard'
import { radioState } from '@/features/radio/radioPlayer'

export type Screen = 'home' | 'study' | 'placement' | 'screening' | 'add' | 'settings' | 'stats' | 'words' | 'decisions' | 'rank' | 'listen' | 'reading' | 'guide' | 'confuse' | 'confuse-meaning' | 'translate' | 'dex' | 'lab' | 'mistakes' | 'mistakes-today' | 'compose' | 'radio' | 'sound' | 'speak' | 'practice' | 'hear' | 'records' | 'tour' | 'widgets' | 'riddle'

interface HomeData {
  s: Settings
  goal: GoalProgress
  due: number
  /** 하루 상한으로 자르기 전 밀린 복습 (과부하 판단용) */
  dueAll: number
  /** dueAll 에서 물어서 생긴 「다른 뜻」 카드를 뺀 수 (새 단어 권장 수 계산용, 12/31) */
  dueCore: number
  /** 「카드만」·소리 끔으로 미뤄 둔 빈칸·듣기 (복습 수에 안 셈, 12/10 P4) */
  held: number
  /** 목표 단어 중 아직 안 거른 수(하나씩 거르기에 나올 것)와 거르는 데 드는 분 (3차 A1) */
  goalScreen: { n: number; min: number }
  /** 오늘 복습 중 「알아요」 확인 카드 수와 한 장 초 (새 단어 예산에서 거르기 속도로, 3차 A2) */
  dueChecks: number
  checkSec: number
  /** 공부 속도·하루 공부 시간 (srs/pace.ts) */
  pace: Pace
  /** 마지막으로 계산한 목표 예상 (통계 → 어휘력, srs/forecast.ts) */
  forecast: GoalForecast | null
  newToday: number
  newTarget: number
  tooMuch: boolean
  days: DayMap
  best: number
  lastPlacement: PlacementResult | null
  /** 마지막 내보내기 뒤 지난 날 (기록이 쌓였을 때만) */
  backupDays: number | null
  /** 고른 단어 수 (알아요 / 외울게요) */
  picked: { known: number; learn: number }
  /** 아직 거르지 않은 목표 단어 · 내가 넣은 단어 */
  unscreened: number
  mine: number
  /** 문장 만들기 (12/11): 오늘 한 판 수 · 지금 단 · 한 판 어림(분) */
  compose: { today: number; lv: number; min: number; /** 만들 만큼 배웠나 */ ready: boolean }
  /** 밀린 복습 (복습일이 오늘 이전) */
  overdue: number
  /** 오늘 더 배울 새 단어 */
  newLeft: number
  /** 빠른 거르기로 한꺼번에 뺀 수준 중 확인 통과율이 낮은 것 */
  watch: BulkWatch[]
  /** 지금 시간대에 보통 푸는 카드 수 (내 패턴, 3판 이상일 때) */
  slotFit: { label: string; cards: number } | null
  rank: Rank
  /** 오늘 읽을 지문과 읽은 수 */
  reading: { next: Reading; read: number }
  /** 실험실 「연속 기록 다시 짜기」를 켰을 때: 되살리기·이번 주 걸기·쉬는 날 카드 */
  sp: StreakPlusState | null
  /** 실험실 「단어 카드 도감」: 모은 카드·바랜 카드 수 */
  dex: { total: number; faded: number } | null
  /** 도파민 모드를 아직 하나도 안 켰고 안내를 닫지 않았다 → 홈에 한 번 알린다 */
  labNudge: boolean
}

/** 「오늘」 칸의 시험 줄 (12/14 U2): 날짜를 지우면 「D-NaN」, 지나면 「D--3」이 나왔다 */
function examText(date?: string): string {
  const left = date ? daysUntil(date) : NaN
  if (!Number.isFinite(left)) return '시험 날짜를 정해 주세요'
  return left >= 0 ? `시험까지 D-${left}` : '시험 날짜가 지났어요'
}

/**
 * 마지막으로 그린 홈 자료 (12/14): 다른 화면에서 돌아올 때 「불러오는 중…」 대신 방금 전 숫자로 바로 그리고,
 * 새로 계산한 값이 오면 바꾼다. 앱을 처음 켰을 때만 「불러오는 중…」이 보인다
 */
let lastHome: HomeData | null = null

export function Home({ go, onFeature, onStudy, startReq = 0, onStartHandled }: { go: (s: Screen) => void; /** 기능 하나로 바로 가기 (App.tsx openFeature) */ onFeature: (to: FeatureGo, tab?: 'home') => void; onStudy: (newCount: number) => void; startReq?: number; onStartHandled?: () => void }) {
  const [d, setD] = useState<HomeData | null>(lastHome)
  useEffect(() => {
    if (d) lastHome = d
  }, [d])
  const [update, setUpdate] = useState<UpdateInfo | null>(null)
  const [backupMsg, setBackupMsg] = useState('')
  // 못 내보냈으면(저장 공간 부족 등) 아무 말 없이 지나가지 않는다 (12/22)
  const [backupFail, setBackupFail] = useState(false)
  const backupBusy = useRef(false)
  const [starting, setStarting] = useState(false)
  // 떠 있는 메뉴 가운데 「학습」 단추 (12/19): 숫자가 오르면 시작 창을 연다 (홈을 다 그린 뒤)
  useEffect(() => {
    if (!startReq || !d) return
    setStarting(true)
    onStartHandled?.()
  }, [startReq, !!d]) // eslint-disable-line react-hooks/exhaustive-deps
  // 오늘 탭: 돌아오면 아까 보던 자리로 (12/19 S4), 화면 읽기는 「오늘」 제목으로 (A3·A6)
  useScrollMemory('home', !!d)
  const h1 = useRef<HTMLHeadingElement>(null)
  useScreenTitle(d ? '오늘' : undefined, h1)
  const [showKo, setShowKo] = useState(false)
  // 「몇 년 전 오늘」에서 단어를 담으면 복습과 새 단어 수를 다시 센다 (12/23)
  const [recount, setRecount] = useState(0)
  const [att, setAtt] = useState<Attendance | null>(null)
  const [news, setNews] = useState(false)
  const chip = useRef<HTMLSpanElement>(null)
  // 못 본 소식의 종은 앱을 켠 뒤 한 번만 흔들린다
  const fine = useBeat()
  const bellRing = useWas('home.bell', 1) === undefined && fine
  const [unseen, setUnseen] = useState(false)
  // 무대 날씨: 고른 도시의 지금 날씨 · 날마다 무작위 · 끄기 (설정)
  const [sw, setSw] = useState<StageWeather | null>(null)
  const [packAsk, setPackAsk] = useState(false)
  /** 받을 크기. 음성이 늘 때마다 바뀌니 지금 묶음에서 읽는다 (「약 200MB」라고 적어 두었는데 설정에는 459MB 였다, 12/22) */
  const [packMb, setPackMb] = useState(0)
  const [plant, setPlant] = useState<PlantView | null>(null)
  // 도파민 모드 「연속 기록 다시 짜기」를 켠 뒤 처음 홈에 오면 클라드가 알려 준다 (출석 도장이 먼저)
  const [streakCoach, closeStreakCoach] = useCoach('streak', !!d?.sp && !att)
  // 무대 위 캐릭터 대사: 6초마다 다음 말, 무대를 누르면 바로 다음 말
  const [sayAt, setSayAt] = useState(0)
  // 홈에 올 때마다 맨 위 한마디(「키위도 졸린데 딱 10분만」 같은)를 다르게
  const [openSeed] = useState(() => Math.floor(Math.random() * 1_000_000))
  useEffect(() => {
    const t = setInterval(() => setSayAt((n) => n + 1), 6000)
    return () => clearInterval(t)
  }, [])
  // 한 줄(명언)이 1시간마다 바뀌니, 앱을 켜 둔 채여도 정시에 다시 그린다
  const [, setHourTick] = useState(0)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const arm = () => {
      t = setTimeout(() => {
        setHourTick((n) => n + 1)
        arm()
      }, msToNextQuote())
    }
    arm()
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    ;(async () => {
      const s = await getSettings()
      // 비행기로 건너뛴 날, 실험실: 지난 걸기 정리·빠진 날 막기를 먼저 (아래 getDays 가 바뀐 기록을 읽게)
      await keepTravelDay()
      const sp = labOn('streak', s) ? await settleStreakPlus() : null
      const dex = labOn('dex', s) ? await dexSummary() : null
      const labNudge = !Object.values(s.lab ?? {}).some(Boolean) && !(await getKV<boolean>('labNudgeDismissed', false))
      // 위젯 단어 카드에서 「몰랐어」 고른 단어는 오늘 복습 앞으로 (아래 복습 수에 들어가게 먼저)
      await pullWidgetAnswers()
      // 너무 쉬운 「아는 단어」 확인 카드는 복습 수를 세기 전에 미룬다 (12/22)
      await restEasyChecks()
      const [goal, dc, newToday, nt, days, best, placements, pace, forecast] = await Promise.all([
        computeGoal(s),
        headsetOn().then((hs) => dueCounts(Date.now(), hs)),
        introducedToday(),
        dailyNewTarget(s),
        getDays(),
        getKV<number>('bestStreak', 0),
        getKV<PlacementResult[]>('placements', []),
        studyPace(),
        lastGoalForecast(),
      ])
      const dueAll = dc.due
      // 새 단어 권장 수에서는 물어서 생긴 「다른 뜻」 카드를 뺀다 (12/31, 학습 화면의 계산과 같게)
      const dueCore = dc.due - dc.deep
      const due = Math.min(MAX_REVIEWS, dueAll)
      const lastExport = await getKV<number>('lastExportAt', 0)
      const logCount = await db.logs.count()
      const backupDays = logCount >= 30 ? Math.floor((Date.now() - (lastExport || 0)) / 86_400_000) : null
      const picked = { known: 0, learn: 0 }
      let unscreened = 0
      let mine = 0
      let toLearn = 0
      // 단어 전체는 한 번만 읽어 아래 계산들이 같이 쓴다 (12/14, db.ts allWords)
      const all = await allWords()
      for (const w of all) {
        const k = w.decision?.kind ?? (w.status === 'known' ? 'known' : w.status === 'learning' && w.introducedAt ? 'learn' : null)
        if (k) picked[k]++
        // 5천 개 1차 분류: 아직 거르지 않은 단어 (목표 수준과 상관없이)
        if (screenable(w)) unscreened++
        if (w.screened?.ok === false && w.status === 'new') toLearn++
        if (w.source === 'user') mine++
      }
      const rank = await computeRank()
      const ug = await unscreenedGoal(s)
      const goalScreen = { n: ug.length, min: Math.round((ug.length * Math.min(30, Math.max(2, (await getKV<number>('screenPace', 0)) / 1000 || 5))) / 60) }
      // 지금 낼 수 있는 것만 밀린 복습으로 센다 (12/28: 소리를 끄면 못 내는 듣기 카드까지 세어, 다 하고도 「밀린 복습 140장」이라고 했다)
      const overdue = dc.overdue
      // 「복습만」이거나 낼 새 단어가 없으면 남은 새 단어는 0 (12/28)
      const fresh = s.reviewMode === 'reviewOnly' ? 0 : (await allWords()).filter((w) => w.status === 'new' && w.ko).length
      const newLeft = Math.min(fresh, Math.max(0, nt.value - newToday))
      const model = s.adaptive !== false ? await learnerModel(s) : null
      const sk = slotAt()?.key ?? 'other'
      const st = model?.slots.find((x) => x.key === sk)
      const slotFit = st && st.sessions >= 3 && st.medianCards > 0 ? { label: st.label, cards: st.medianCards } : null
      const rd = await readingProgress()
      const reading = { next: nextReading(rd), read: Object.keys(rd).length }
      // 「괜찮아요」로 넘긴 수준은 확인이 8개 더 쌓일 때까지 다시 묻지 않는다
      const dismissed = await getKV<Record<string, number>>('bulkWatchDismiss', {})
      const watched = await bulkWatch()
      // 넘긴 때보다 확인 수가 줄었으면(단어를 옮기거나 되돌림) 지금 수부터 다시 8개를 센다 (12/28)
      const old = watched.filter((x) => (dismissed[x.level] ?? 0) > x.checked)
      if (old.length) {
        for (const x of old) dismissed[x.level] = x.checked
        await setKV('bulkWatchDismiss', dismissed)
      }
      const watch = watched.filter((x) => x.checked >= (dismissed[x.level] ?? 0) + 8)
      const cs = { ...freshState(), ...(await getKV<Partial<ComposeState>>('composeState', {})) } as ComposeState
      const compose = { today: cs.day?.d === dayKey() ? cs.day.n : 0, lv: cs.lv, min: composeMinutes(cs), ready: await composeReady() }
      setD({ s, goal, goalScreen, due, dueAll, dueCore, held: dc.held, dueChecks: dc.checks, checkSec: await checkCardSec(), pace, forecast, newToday, newTarget: nt.value, newLeft, tooMuch: nt.tooMuch, days, best, lastPlacement: placements.at(-1) ?? null, backupDays, picked, unscreened, mine, compose, overdue, slotFit, rank, reading, watch, sp, dex, labNudge })
      // 하루 처음이면 출석 도장, 새 업데이트 소식이 있으면 종에 점
      void checkAttendance(days).then((a) => a && setAtt(a))
      void hasUnseenChanges().then(setUnseen)
      void stageWeather(s).then(setSw)
      // 화분이: 공부 기록으로 다시 계산 (무대도 이 값을 그린다)
      void loadPlant().then(setPlant)
      // 발음 음성을 아직 안 받았으면 한 번 권한다 (앱에는 음성 파일이 없다, 12/7).
      // 「자연스러운 발음」을 끈 사람에게는 받을 칸이 없으니 권하지 않는다 (12/24 QA T4)
      if (packSupported() && s.naturalVoice !== false)
        void packStatus().then(async (ps) => {
          if (ps && Object.keys(ps.kinds).length === 0 && !(await getKV<boolean>('audioPackAskDismiss', false))) {
            setPackAsk(true)
            void packManifest().then((m) => m && setPackMb(Math.round(m.packs.reduce((n, p) => n + p.bytes, 0) / 1e7) * 10))
          }
        })

      // 홈 화면 위젯(안드로이드 앱)에 오늘 숫자와 「오늘의 단어」를 넘긴다
      const all2 = await allWords()
      const learning = all2.filter((w) => w.status === 'learning' && !isSnoozed(w, Date.now())).sort((a, b) => (b.introducedAt ?? 0) - (a.introducedAt ?? 0))
      const pool = learning.length ? learning : all2.filter((w) => w.status === 'new' && w.ko).sort((a, b) => (a.priority < b.priority ? -1 : a.priority > b.priority ? 1 : 0))
      // 듣기 위젯 (12/7): 듣던 판의 남은 단어·시간, 없으면 한 판 길이와 단어 수. 위젯에서 바꾼 빠르기·배경음악도 먼저 맞춘다
      // 화면을 끈 채 들은 자리도 반영하고, 서비스가 멈춰 있으면 꺼 두었던 앱 배경음악을 되돌린다
      const pst = await syncFromPlayer()
      // 라디오가 트는 중이면 배경음악을 되돌리지 않는다 (12/14 R3)
      if (pst && !pst.playing && !radioState().playing) bgmConfigure({ muted: !!s.muted })
      await syncFromWidget()
      const lp = await getListenPrefs()
      const lph = await getPhase()
      const lleft = await phaseLeft(lph, lp)
      const lsrc: ListenSource = lleft && lph ? lph.src : 'recent'
      const lraw = await getKV<Partial<Settings>>('settings', {})
      // 위젯 「뜻 고르기」 오답: 같은 품사 단어에서 (12/9)
      const top10 = pool.slice(0, 10)
      const topPos = new Set(top10.map((w) => w.pos))
      const cands = all2.filter((w) => topPos.has(w.pos) && w.ko)
      const candOf = new Map(cands.map((w) => [w.id, w]))
      const trend = trendOf(await getKV<{ day: string; words: number }[]>('rankHistory', []), rank.toNext)
      void updateWidget({
        streak: streakOf(days),
        streakDay: Object.keys(days).filter((k) => keptDay(days[k])).sort().at(-1) ?? '',
        due,
        newLeft,
        cheer: palText(cheer({ allDone: due === 0 && newLeft === 0, cardsToday: days[dayKey()]?.cards ?? 0, streak: streakOf(days), slot: slotAt()?.key ?? null }).text),
        rank: rank.measured ? `${rank.tier.name} ${rank.cefr}${rank.top !== null ? `, 상위 ${rank.top}%` : ''}` : '',
        rankKey: rank.measured ? rank.tier.key : '',
        rankName: rank.tier.name,
        rankCefr: rank.cefr,
        rankTop: rank.topExact,
        rankNext: rank.next?.name ?? '',
        rankToNext: rank.toNext,
        rankIn: Math.round(rank.inTier * 100),
        rankPerDay: trend && trend.perDay !== 0 ? trend.perDay : null,
        ...widgetDday(s),
        dailyNew: nt.value,
        day: dayKey(),
        words: top10.map((w) => ({
          id: w.id,
          lemma: w.lemma,
          pos: POS_KO[w.pos] ?? w.pos,
          ko: w.ko,
          level: w.level ?? undefined,
          short: shortKo(w.ko),
          alt: quizAlt({ id: w.id, pos: w.pos, level: w.level ?? undefined, ko: w.ko }, cands.map((x) => ({ id: x.id, pos: x.pos, level: x.level ?? undefined, ko: x.ko })), dayKey(), (id) => meansSame(w, candOf.get(id)!)),
          // 보여 주는 뜻(대표 뜻)의 예문만 (12/27: 첫 예문이 다른 뜻인 단어가 89개)
          ...((x) => (x ? { ex: plainExample(x.en), exKo: x.ko ?? '' } : {}))(exampleAt(w)),
        })),
        progress: (() => {
          const t = days[dayKey()]
          const plannedAll = (t?.cards ?? 0) + due + newLeft * 2
          return t?.done ? 100 : plannedAll ? Math.round(((t?.cards ?? 0) / plannedAll) * 100) : 0
        })(),
        doneToday: !!days[dayKey()]?.done,
        best: Math.max(best, streakOf(days)),
        character: s.character ?? DEFAULT_CHARACTER,
        listenCount: Math.min(learning.length, 30),
        listenLeft: lleft?.left ?? 0,
        listenMin: lleft?.min ?? 0,
        listenMinutes: lp.minutes,
        listenPlanned: lleft ? lleft.total : await plannedCount(lsrc, lp),
        listenSrc: SOURCE_LABEL[lsrc],
        listenSpeed: lp.speed,
        listenSpeedAt: lp.speedAt,
        bgmOn: (lraw.bgm ?? 'auto') !== 'off',
        bgmAt: lraw.bgmAt ?? 0,
        readingTitle: reading.next?.hook,
        readingSub: `재미있는 지문, ${reading.read}/${READINGS.length} 읽음`,
        overdue,
      })
      void checkForUpdate().then(setUpdate)
      // 위젯 ▶ 가 앱을 열지 않고 바로 읽도록 다음 듣기 판을 미리 넘겨 둔다 (12/12). 홈이 다 뜬 뒤 천천히
      window.setTimeout(() => void prepareForWidget(), 4000)
      // 다음에 켤 때 바로 뜨게 실력 계산을 지금 기록에 맞춰 남긴다 (srs/model.ts)
      window.setTimeout(() => void keepModel(s).catch(() => {}), 6000)
      if (s.reminderOn) {
        // 오늘 공부한 시간대는 알림을 건너뛴다
        const studied = new Set((await db.logs.where('at').between(startOfToday(), startOfDayOffset(1), true, false).toArray()).map((l) => slotOfTime(l.at)).filter(Boolean) as string[])
        // 알림 문구는 진도·패턴에 따라 (native/notifyCopy.ts)
        const ctx = {
          overdue,
          streak: streakOf(days),
          doneToday: !!days[dayKey()]?.done,
          keptToday: keptDay(days[dayKey()]),
          unscreened,
          toLearn,
          toNext: rank.next ? rank.toNext : null,
          nextTier: rank.next?.name ?? null,
          examDays: s.examDate ? daysUntil(s.examDate) : null,
        }
        // 설정 화면에서 시각을 바꿀 때 같은 재료로 다시 잡도록 남겨 둔다 (12/20 D2)
        void rememberReminderInputs(due, ctx).catch(() => {})
        // 처음 켠 사람에게는 인사도 하기 전에 알림 허락 창이 떴다 → 한 번이라도 공부한 뒤에 묻는다 (12/22)
        void scheduleSlotReminders({ weekendTime: s.reminderTime, due, studiedSlots: studied, ctx, ask: logCount > 0 }).catch(() => {})
      }
    })()
  }, [recount])

  // 오래 쉬다 돌아옴 (12/25): 나흘 넘게 쉬다 열면 홈 친구들이 한 번 반긴다 (하루에 한 번). 움직임 줄이기면 무대가 가만히 있고, 소리 끄기면 소리도 없다
  const [welcome, setWelcome] = useState<{ pool: 'back'; id: number; at: number }>()
  const away = d ? awayDays(d.days) : 0
  const sayAtRef = useRef(sayAt)
  sayAtRef.current = sayAt
  useEffect(() => {
    if (away < AWAY_DAYS) return
    const t = setTimeout(() => {
      try {
        if (localStorage.getItem(BACK_KEY) === dayKey()) return
        localStorage.setItem(BACK_KEY, dayKey())
      } catch {
        // 저장소를 못 쓰면 이번 한 번만 반긴다
      }
      setWelcome({ pool: 'back', id: Date.now(), at: sayAtRef.current })
      feelSfx.cue('back')
    }, 900)
    return () => clearTimeout(t)
  }, [away])

  if (!d) return <p className="p-8 text-center text-muted-foreground">불러오는 중…</p>

  const today = d.days[dayKey()]
  const doneToday = !!today?.done
  // 한 장이라도 풀어 본 적이 있나. 없으면 「복습 끝」이나 「배운 단어로」라고 하지 않는다 (12/22)
  const began = Object.keys(d.days).length > 0
  const tour = homeTour(began)
  const streak = streakOf(d.days)
  const newLeft = d.newLeft
  const planned = (today?.cards ?? 0) + d.due + newLeft * 2
  // 실험실 「진행 막대 미리 칠하기」: 오늘 링도 몸풀기 두 칸을 칠한 채 시작
  const head = labOn('progress', d.s) ? HEAD_START : 0
  const todayRatio = doneToday ? 1 : planned ? ((today?.cards ?? 0) + head) / (planned + head) : 0
  const goalRatio = d.goal.target ? d.goal.known / d.goal.target : 0
  // 예전에 비워 저장한 목표 날짜('')면 기본 날짜로 (12/20 D30: 「NaN월 NaN일까지」)
  const goalMonth = new Date((Number.isFinite(daysUntil(d.s.goalDate)) ? d.s.goalDate : DEFAULT_SETTINGS.goalDate) + 'T00:00:00')
  const gh = goalHead({ month: goalMonth.getMonth() + 1, day: goalMonth.getDate(), daysLeft: d.goal.daysLeft, ratio: d.s.goalRatio, known: d.goal.known, target: d.goal.target })
  const quote = quoteNow()
  const c = cheer({ allDone: d.due === 0 && newLeft === 0, cardsToday: today?.cards ?? 0, streak, slot: slotAt()?.key ?? null, seed: openSeed })
  // 오늘 남은 새 단어를 남은 시간대(출근길·점심·퇴근길)에 고르게 나눈다
  // 오늘 복습에 드는 시간이 하루 공부 시간을 넘으면 권하는 새 단어를 줄인다 (12/9 C1, 학습 시작 때와 같은 셈 newWordBudget)
  const suggested = Math.min(newLeft, Math.ceil(newWordBudget(d.newTarget, d.dueCore, d.newToday, d.pace, { n: d.dueChecks, sec: d.checkSec }) / slotsLeftToday()))
  const dayIndex = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000)
  // 공부할수록 친구가 는다: 처음 1 → 오늘 공부를 시작하면 2 → 오늘 몫을 끝내면 3
  // 홈 친구: 설정 「홈 친구」에서 고른 친구 모두 (12/8)
  const party = partyList(d.s)
  const kiwiCount = party.length
  void dayIndex
  const hourNow = new Date().getHours()
  const night = hourNow >= 22 || hourNow < 6
  const weather = sw?.weather ?? 'clear'
  const dateLabel = new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' }).replace(' ', '\u00a0') // 「12월 23일」은 붙여 두고 줄이 모자라면 요일만 다음 줄로

  return (
    <div className={cn('flex min-h-full flex-col', NAV_SPACE)}>
      <h1 ref={h1} tabIndex={-1} className="sr-only">
        오늘
      </h1>
      <header className="top-bar pt-safe flex min-h-14 items-center justify-between gap-[6px] px-[16px]">
        {/* 날짜 바로 아래 날씨 칩 (12/7 사용자: 무대 위에서 여기로) */}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5 py-1.5">
          {/* 큰 글자, 좁은 화면에서 「28/일」로 끊기지 않게 화면 폭보다 커지지 않는다 (12/28 Duet V2) */}
          <span className="max-w-full text-body leading-tight font-semibold break-keep text-muted-foreground" style={{ fontSize: 'min(var(--text-body), 4.6vw)' }}>{dateLabel}</span>
          {!!sw?.label && (
            <span className="flex max-w-full items-center gap-1 truncate rounded-full bg-card/70 px-2 py-0.5 text-cap text-muted-foreground">
              {weather === 'rain' ? <CloudRain className="size-3 shrink-0" /> : weather === 'snow' ? <Snowflake className="size-3 shrink-0" /> : <Wind className="size-3 shrink-0" />}
              {sw.label}
            </span>
          )}
        </div>
        <div className="-mr-[10px] flex shrink-0 items-center gap-[2px]">
          <span ref={chip} className="flex items-center gap-1 rounded-full bg-warning/15 py-1 pr-3 pl-2 text-sm font-bold text-warning">
            <Emoji name="fire" className="size-5" /> {streak}
          </span>
          <Button variant="ghost" size="icon" aria-label={unseen ? '업데이트 소식 (새 소식 있음)' : '업데이트 소식'} className="relative" data-coach="home-news" onClick={() => setNews(true)}>
            <Bell className={cn(unseen && bellRing && 'bt-bell')} style={{ '--at': 1200 } as CSSProperties} />
            {unseen && <span className="absolute top-2 right-2 size-2 rounded-full bg-danger ring-2 ring-background" />}
          </Button>
          <Button variant="ghost" size="icon" aria-label="설정" onClick={() => go('settings')}>
            <SettingsIcon />
          </Button>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-3 px-4 pb-4">
        <div className="flex flex-col">
          {/* 홈 맨 위: 응원과 명언, 또는 오늘의 역사 (12/21, 설정 「홈 맨 위」) */}
          <div data-coach="home-top" className="flex flex-col">
          <TodayHeader
            top={d.s.homeTop ?? 'quote'}
            seed={openSeed}
            rate={d.s.speechRate}
            onWords={() => setRecount((n) => n + 1)}
            fallback={
              /* 카드 어디를 눌러도 명언 해석이 펼쳐진다 */
              <figure className="relative cursor-pointer px-2 pt-2 text-center" {...pressable(() => setShowKo((v) => !v))} aria-expanded={showKo}>
                <p className="text-xl leading-7 font-bold">{c.text}</p>
                {/* 명언은 영어로, 누르면 해석 */}
                <div className="mt-2 block">
                  <blockquote lang="en" className="font-word text-note leading-5 text-foreground/85">“{quote.en}”</blockquote>
                  {showKo ? (
                    <figcaption className="mt-1 text-cap leading-4 text-muted-foreground">{quote.ko}</figcaption>
                  ) : (
                    <span className="mt-1 block text-cap leading-4 text-muted-foreground">눌러서 해석 보기</span>
                  )}
                </div>
              </figure>
            }
          />
          </div>
          {/* 키위 무대: 오늘 몫을 다 했으면 셋이 축하, 아니면 대개 하나 (사흘에 한 번은 셋이 나들이). 누르면 폴짝 */}
          {/* 밤(22시~6시)엔 누워 자고, 날씨(고른 도시의 지금 날씨 또는 날마다 무작위)에 반응한다 */}
          <div className="relative -mt-1" onPointerDown={() => setSayAt((n) => n + 1)}>
            {/* 캐릭터 대사: 말풍선 없이 머리 위에 따라다님. 상황·시간대·날씨 응원과 쓴소리를 돌아가며 */}
            <KiwiStage
              count={kiwiCount}
              mood={night ? 'doze' : c.kiwi}
              pool={night ? 'doze' : undefined}
              weather={weather}
              height={96}
              tree
              chatty
              react={welcome}
              say={(() => {
                // 반기는 몸짓을 하는 동안엔 반가운 말부터 (밀린 복습 쓴소리가 먼저 나오지 않게). 다음 말로 넘어가면(6초마다, 또는 눌러서) 평소 말로
                if (welcome && sayAt === welcome.at) {
                  const hi = palText(BACK_LINES[welcome.id % BACK_LINES.length])
                  return kiwiCount < 2 ? hi : Array.from({ length: kiwiCount }, (_, i) => (i === 0 ? hi : null))
                }
                const talk = stageLines({ due: d.due, overdue: d.overdue, newLeft, streak, missedYesterday: !d.days[dayKey(addDays(new Date(), -1))]?.cards, studiedToday: !!today?.cards, done: doneToday, night, hour: hourNow, weather, slot: slotAt()?.key ?? null })
                // 혼자면 한 줄씩, 친구가 있으면 차례로 주고받는다 (한 번에 한 명만 말함)
                if (kiwiCount < 2) return palText(talk[sayAt % talk.length])
                const convo = friendTalk({ done: doneToday, overdue: d.overdue, streak, n: kiwiCount, night })
                const lines = convo[Math.floor(sayAt / kiwiCount) % convo.length]
                const who = sayAt % kiwiCount
                return Array.from({ length: kiwiCount }, (_, i) => (i === who ? palText(lines[i % lines.length]) : null))
              })()}
            />
            {/* 화분이: 지금 단계와 다음 단계까지 (되찾기·목마름도 여기서 알린다) */}
            {party.includes('plant') && plant && (
              <p className={cn('px-1 text-center text-cap leading-4', plant.comeback || plant.replantLeft ? 'font-semibold text-primary' : plant.health !== 'ok' ? 'text-warning' : 'text-muted-foreground')}>
                🌱 {plantLine(plant)}
              </p>
            )}
          </div>
        </div>
        {/* 라디오(12/13): 이어 들을 회차가 있으면 맨 위에. 누르면 그 자리부터 바로 */}
        <RadioHomeCard variant="top" onOpen={() => go('radio')} />
        {update && (
          <UpdateLink
            update={update}
            icon={<Download className="size-5 shrink-0" />}
            className="flex w-full items-center gap-3 rounded-lg border border-primary/50 bg-secondary px-4 py-3 text-sm text-secondary-foreground"
          >
            <span className="flex-1">{lines(`새 버전(${update.tag})이 나왔어요. 눌러서 받아 덮어 설치하면 기록은 그대로예요.`)}</span>
          </UpdateLink>
        )}
        {d.backupDays !== null && d.backupDays >= 14 && !backupMsg && (
          <button
            onClick={() => {
              // 두 번 눌러 파일과 공유 창이 둘 뜨지 않게 (12/24 QA V9)
              if (backupBusy.current) return
              backupBusy.current = true
              setBackupFail(false)
              void exportBackup()
                .then((n) => setBackupMsg(`내보냈어요: ${n}`))
                .catch(() => setBackupFail(true))
                .finally(() => {
                  backupBusy.current = false
                })
            }}
            className="flex items-center gap-3 rounded-lg border border-warning/50 px-4 py-3 text-left text-sm"
          >
            <ShieldAlert className="size-5 shrink-0 text-warning" />
            <span className="flex-1">
              {d.backupDays > 3650 ? '아직 학습 기록을 내보낸 적이 없어요.' : `학습 기록을 내보낸 지 ${d.backupDays}일 지났어요.`}
              <br />눌러서 구글 드라이브 등에 보관해 두세요.
              {backupFail && (
                <span role="alert" className="block text-danger">
                  내보내지 못했어요. 폰의 남은 저장 공간을 확인하고 다시 눌러 주세요.
                </span>
              )}
            </span>
          </button>
        )}
        {backupMsg && <p className="text-sm text-success">{backupMsg}</p>}
        {/* 오늘 */}
        <Card>
          {/* 글자를 키우면(설정 「글자 크기」) 글 기둥이 좁아져 한두 글자씩 끊기지 않게, 좁으면 오른쪽 단추가 아래 줄로 (12/19) */}
          <CardContent className="flex flex-wrap items-center gap-4 pt-4">
            <Ring value={todayRatio} done={doneToday} into={chip} />
            {/* min-w-0 flex-1: 복습이 100장을 넘어도 오른쪽 단추가 카드 밖으로 밀리지 않게 (12/14 U4) */}
            <div className="flex min-w-[7rem] flex-1 flex-col gap-1">
              <p className="text-sm text-muted-foreground">오늘</p>
              {/* 좁은 폰에서 「새 / 단어 50」으로 갈리지 않게 「·」에서만 줄이 바뀐다 */}
              <p className="text-body">
                <span className="whitespace-nowrap">
                  복습 <b className="tabular-nums">{d.due}</b>
                </span>
                {d.due > 0 && <span className="whitespace-nowrap text-muted-foreground"> (약 {reviewMinutes(d.due, d.pace)}분)</span>}
                {', '}
                <span className="whitespace-nowrap">
                  새 단어 <b className="tabular-nums">{newLeft}</b>
                </span>
              </p>
              {d.held > 0 && <p className="text-meta text-muted-foreground">미뤄 둔 {quizModeOf(d.s) === 'card' ? '빈칸, 듣기' : '듣기'} {d.held}장</p>}
              <p className="text-sm text-muted-foreground">{doneToday ? (d.due > 0 ? <><span className="whitespace-nowrap">오늘 몫은 했어요</span>, <span className="whitespace-nowrap">밀린 복습 {d.due}장 남음</span></> : newLeft > 0 ? <><span className="whitespace-nowrap">오늘 몫은 했어요</span>, <span className="whitespace-nowrap">더 해도 좋아요</span></> : '오늘 목표를 채웠어요') : <span className="whitespace-nowrap">{examText(d.s.examDate)}</span>}</p>
            </div>
            {/* 복습 퀴즈만 바로 (새 단어 없이). 오른손 엄지 쪽 */}
            <button
              onClick={() => onStudy(0)}
              disabled={d.due === 0}
              className="ml-auto flex shrink-0 flex-col items-center gap-0.5 rounded-xl border px-3 py-2 text-cap font-semibold active:scale-[0.97] disabled:opacity-40"
              aria-label={d.due ? `복습 퀴즈 ${d.due}장 바로 하기` : '오늘 복습할 카드가 없어요'}
            >
              <Emoji name="brain" className="size-7" />
              {d.due || !began ? `복습 ${d.due}` : '복습 끝'}
            </button>
          </CardContent>
        </Card>

        {/* 내 어휘 위치: 설정 「홈에 내 어휘 위치 보이기」로만 켜고 끈다 (12/7, 홈에선 조작하지 않음).
            꺼도 공부·거르기 끝 화면에선 점수 변화가 보인다 */}
        {/* 빠른 거르기 감시: 한꺼번에 뺀 수준의 확인 통과율이 85% 아래면 다시 하나씩 거르자고 묻는다 */}
        {packAsk && (
          <div className="flex flex-col gap-2 rounded-lg border border-primary/40 bg-primary/5 px-4 py-3 text-note">
            <span className="font-semibold">🎧 발음 음성을 받아 두세요</span>
            <span className="text-meta leading-5 text-muted-foreground">
              {lines(`앱을 가볍게 하려고 발음 파일은 따로 받아요. 와이파이에서 한 번 받아 두면${packMb ? `(약 ${packMb}MB)` : ''} 인터넷이 없어도 들려요. 받기 전에는 인터넷으로 그때그때 들려줘요.`)}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                onClick={async () => {
                  await setKV('audioPackAskDismiss', true)
                  setPackAsk(false)
                }}
              >
                나중에
              </Button>
              <Button onClick={() => onFeature('settings-voice')}>설정에서 받기</Button>
            </div>
          </div>
        )}
        {d.watch.map((x) => (
          <div key={x.level} className="flex flex-col gap-2 rounded-lg border border-warning/50 bg-warning/5 px-4 py-3 text-note">
            <span className="font-semibold">⚠️ {x.level} 다시 걸러 볼까요?</span>
            <span className="text-meta leading-5 text-muted-foreground">
              점수로 한꺼번에 뺀 {x.level} 단어를 확인해 보니 {x.checked}개 중 {x.ok}개만 맞았어요 ({Math.round((x.ok / x.checked) * 100)}%). 아직 확인 안 한 {x.left.toLocaleString()}개를 거르기 전으로 되돌리고 하나씩 걸러요.
            </span>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                onClick={async () => {
                  await setKV('bulkWatchDismiss', { ...(await getKV<Record<string, number>>('bulkWatchDismiss', {})), [x.level]: x.checked })
                  setD((v) => (v ? { ...v, watch: v.watch.filter((y) => y.level !== x.level) } : v))
                }}
              >
                괜찮아요
              </Button>
              <Button
                onClick={async () => {
                  await reopenBulkLevel(x.level)
                  go('screening')
                }}
              >
                다시 거르기로
              </Button>
            </div>
          </div>
        ))}
        {!d.s.hideRank && <RankCard rank={d.rank} onOpen={() => go('rank')} onMeasure={() => go('placement')} />}

        {/* 도파민 모드 안내 (한 번): 클라드가 손짓 → 설정의 도파민 모드로 바로 */}
        {d.labNudge && (
          <div className="flex flex-col gap-3 rounded-2xl border-2 border-warning/50 bg-warning/5 px-4 py-3">
            <div className="flex items-end gap-3">
              <ClawdActor move="wave" px={4} className="shrink-0" />
              <span className="flex flex-col gap-1 pb-1">
                <span className="text-body font-bold">⚡ 도파민 모드가 생겼어요</span>
                <span className="text-meta leading-5 break-keep text-muted-foreground">카드 팩 찢기, 확신 걸기, 단어 도감… 공부를 게임처럼! 제가 하나씩 알려 줄게요.</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                onClick={async () => {
                  await setKV('labNudgeDismissed', true)
                  setD((v) => (v ? { ...v, labNudge: false } : v))
                }}
              >
                나중에
              </Button>
              <Button onClick={() => go('lab')}>구경하기</Button>
            </div>
          </div>
        )}

        {/* 연속 학습 + 목표 (누르면 목표 일수 바꾸기). 끊겨도 꾸짖지 않는다 */}
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>
              연속 학습 <Fresh k="home.streak" value={streak} format={(n) => `${n}일`} />
            </CardTitle>
            <span className="text-sm text-muted-foreground">최고 {Math.max(d.best, streak)}일</span>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <StreakGoal
              streak={streak}
              goal={d.s.streakGoal ?? 30}
              hadStreak={d.best > 0}
              away={away}
              onChange={(g) => {
                setD((v) => (v ? { ...v, s: { ...v.s, streakGoal: g } } : v))
                // 저장된 설정을 다시 읽어 이 칸만 바꾼다 (12/20 D22: 낡은 전체 설정을 덮어써 다른 화면에서 바꾼 값이 되돌아가던 것)
                void getKV<Partial<Settings>>('settings', {}).then((cur) => setKV('settings', { ...cur, streakGoal: g }))
              }}
            />
            {d.sp && <StreakPlusPanel sp={d.sp} streak={streak} idle={d.due === 0 && newLeft === 0 && d.best > 0} onQuick={() => onFeature('quick', 'home')} onChange={(sp) => setD({ ...d, sp })} />}
            <StreakGrid days={d.days} plus={!!d.sp} />
          </CardContent>
        </Card>

        {/* 단기 목표 */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Emoji name="bullseye" className="size-6" />
              {gh.title}
            </CardTitle>
            {/* 뜻 덩어리마다 묶는다: 좁은 화면에서 「(전체」와 숫자 사이, 「D-」와 숫자 사이가 갈라지지 않게 (12/27) */}
            <p className="text-sm text-muted-foreground">
              <span className="whitespace-nowrap">
                아는 단어{' '}
                <b className="text-foreground tabular-nums">
                  <Fresh k="home.known" value={d.goal.known} kind="count" />
                </b>
              </span>{' '}
              <span className="whitespace-nowrap">/ 목표 {d.goal.target}개</span>{' '}
              <span className="whitespace-nowrap">
                (전체 {d.goal.total}개){gh.dday && ','}
              </span>
              {gh.dday && (
                <>
                  {' '}
                  <span className="whitespace-nowrap">{gh.dday}</span>
                </>
              )}
            </p>
            {d.goal.known > 0 && (
              <p className="text-meta text-muted-foreground">
                <span className="whitespace-nowrap">
                  원래 알던 단어 <b className="text-foreground tabular-nums">{d.goal.screenedKnown}</b>
                </span>
                {', '}
                <span className="whitespace-nowrap">
                  배워서 익힌 단어 <b className="text-success tabular-nums">{d.goal.learnedKnown}</b>
                </span>
              </p>
            )}
            {/* 12/10 결정 ⑥: 확인 전 「알아요」를 갈라 보인다 */}
            {d.goal.pending > 0 && (
              <p className="text-meta text-muted-foreground">
                확인한 <b className="text-foreground tabular-nums">{d.goal.known - d.goal.pending}</b> + 확인 전 <b className="tabular-nums">{d.goal.pending}</b>{' '}
                {/* 괄호 안은 한 덩어리로 다음 줄에 내려간다: 글자를 키우면 「(확인」에서 줄이 갈렸다 (12/27) */}
                <span className="inline-block">(확인 카드에서 {Math.round(d.goal.pendingPass * 100)}%쯤 통과해요)</span>
              </p>
            )}
            {/* 3차 A1: 이미 아는 목표 단어는 거르기로 빼는 게 새로 배우는 것보다 훨씬 빠르다 — 거르기를 먼저 권한다 */}
            {d.goalScreen.n > 0 && (
              <button
                className="tap-44 self-start text-left text-meta text-primary underline-offset-2 active:underline"
                aria-label={`목표 단어 중 아직 안 거른 ${d.goalScreen.n}개, 거르는 데 약 ${Math.max(1, d.goalScreen.min)}분. 거르기 시작`}
                onClick={() => go('screening')}
              >
                <span className="whitespace-nowrap">
                  목표 단어 중 아직 안 거른 <b className="tabular-nums">{d.goalScreen.n.toLocaleString()}</b>개
                </span>
                {', '}
                <span className="whitespace-nowrap">거르는 데 약 {Math.max(1, d.goalScreen.min)}분 ›</span>
              </button>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Progress label={null} value={goalRatio} className="h-3" grow={200} seen="home.goal" />
            {d.goal.byLevel.map((l) => (
              <div key={l.level} className="flex items-center gap-3 text-sm">
                <span className="w-7 font-semibold">{l.level}</span>
                <Progress label={null} value={l.total ? l.known / l.total : 0} grow={280} seen={`home.goal.${l.level}`} />
                <span className="min-w-16 shrink-0 text-right whitespace-nowrap tabular-nums text-muted-foreground">
                  {l.known}/{l.total}
                </span>
              </div>
            ))}
            <p className={cn('text-sm', d.tooMuch ? 'text-warning' : 'text-muted-foreground')}>
              {gh.over
                ? lines(`새 단어는 하루 ${d.newTarget}개씩 이어 가요. 다음 목표 날짜를 정하면 하루에 몇 개면 되는지 다시 계산해요.`)
                : d.goal.neededPerDay === 0
                ? lines(`목표보다 앞서가는 중이에요! 하루 ${d.newTarget}개씩 여유 있게 가요.`) // 12/24 QA V5: 10개로 박혀 있었다
                : d.s.dailyNewMode === 'auto' && d.goal.daysLeft <= LAST_STRETCH_DAYS
                  ? lines(`목표 날짜가 코앞이에요. 새 단어는 하루 ${d.newTarget}개만 하고 복습에 힘써요.`)
                : d.tooMuch
                  ? lines(`하루 ${d.goal.neededPerDay}개가 필요해요. 상한 60개를 넘으니 「아는 단어 거르기」로 아는 단어부터 빼 볼까요?`)
                  : `목표까지 하루에 새\u00a0단어 ${d.newTarget}개씩`}
            </p>
            {/* 목표 예상 (12/9): 통계 → 어휘력에서 계산한 값이 일주일 안이면 한 줄 */}
            {/* 목표 날짜 · 비율을 바꾼 뒤에는 옛 예상을 안 보여 준다 (12/14 U9b) */}
            {gh.over && (
              <Button variant="outline" size="sm" className="self-start px-4" onClick={() => onFeature('settings-goal')}>
                다음 목표 정하기
              </Button>
            )}
            {!gh.over && d.forecast && Date.now() - d.forecast.at < 7 * 86_400_000 && forecastFits(d.forecast, d.s) && (
              <button onClick={() => go('stats')} className="text-left text-sm text-muted-foreground">
                이대로면 {Number(d.forecast.goalDate.slice(5, 7))}월 {Number(d.forecast.goalDate.slice(8, 10))}일에 약 <b className={cn('tabular-nums', reached(shownPct(d.forecast).now, d.forecast.goalRatio) ? 'text-success' : 'text-warning')}>{Math.round(shownPct(d.forecast).now * 100)}%</b> (자세히 ›)
              </button>
            )}
          </CardContent>
        </Card>

        {/* 연습 입구들은 「연습」 탭으로 옮김 (12/19). 오늘 복습이 끝났고 문장 만들기를 안 했으면 여기서 한 번 권한다 (결정 ①) */}
        {began && d.due === 0 && d.compose.ready && d.compose.today < COMPOSE_DAILY && (
          <button onClick={() => go('compose')} className="flex items-center gap-3 rounded-lg border border-primary/50 bg-primary/5 px-4 py-3 text-left active:scale-[0.99]">
            <Emoji name="memo" className="size-8" />
            <span className="flex flex-1 flex-col">
              <span className="text-body font-semibold">문장 만들기, 약 {d.compose.min}분</span>
              <span className="text-meta text-muted-foreground">오늘 복습 끝! 배운 단어로 영어 문장을 만들어 봐요</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" />
          </button>
        )}
      </div>

      {/* 아래 큰 단추 줄은 떠 있는 메뉴(NavBar) 가운데 「학습」 단추로 옮김 (12/19). 1분 퀴즈는 「연습」 탭, 듣기는 「듣기」 탭 */}
      {/* 출석 도장 시트가 떠 있는 동안은 코치를 미룬다 (12/14 U7: 둘이 같이 떴다) */}
      {streakCoach && !starting && !att && <Coach steps={COACH.streak} onDone={closeStreakCoach} />}
      {/* 홈 안내 (12/22): 처음이면 인사부터, 쓰던 사람은 새로 생긴 자리만. 다른 창이 없을 때 한 번 */}
      <TourCoach id={tour} steps={homeSteps(tour, (d.s.homeTop ?? 'quote') !== 'quote')} when={!starting && !att && !news && !streakCoach} />
      {att && !starting && <AttendanceSheet att={att} streak={streak} onClose={() => setAtt(null)} />}
      {news && (
        <UpdatesSheet
          onGo={onFeature}
          onTour={() => go('tour')}
          onClose={() => {
            setNews(false)
            setUnseen(false)
          }}
        />
      )}
      {starting && (
        <StartSheet
          due={d.due}
          held={d.held}
          countFor={async (q) => {
            const c = await dueCounts(Date.now(), await headsetOn(), q)
            return { due: Math.min(MAX_REVIEWS, c.due), held: c.held }
          }}
          suggested={d.s.reviewMode === 'reviewOnly' ? 0 : d.s.reviewMode === 'reviewFirst' ? Math.min(suggested, Math.max(0, newLeft - d.due)) : suggested}
          capFor={(n) => reviewCap(n, d.s)}
          pace={d.pace}
          roundSize={d.s.roundSize}
          fit={d.slotFit ? { n: Math.max(5, Math.round(d.slotFit.cards / 2)), why: `${d.slotFit.label}엔 보통 ${d.slotFit.cards}장쯤 하고 끝내서 새 단어를 ${Math.max(5, Math.round(d.slotFit.cards / 2))}개로 맞췄어요` } : undefined}
          quiz={quizModeOf(d.s)}
          onClose={() => setStarting(false)}
          onStart={(n, quiz) => {
            setStarting(false)
            // 고른 문제 모양을 먼저 남기고 학습 화면으로 (학습 화면이 설정을 읽는다)
            void saveQuizMode(quiz)
              .catch((e) => console.warn('문제 모양 저장 실패', e)) // 저장 못 해도 학습은 연다 (12/28)
              .then(() => onStudy(n))
          }}
        />
      )}
    </div>
  )
}

const STREAK_GOALS = [7, 14, 30, 66, 100, 200, 365, 500, 1000]

function StreakGoal({ streak, goal, hadStreak, away, onChange }: { streak: number; goal: number; hadStreak: boolean; away: number; onChange: (g: number) => void }) {
  const done = streak >= goal
  // 이미 채운 목표로는 돌아가지 않는다 (12/28: 100일을 넘기면 다음 목표가 없어 7일로 돌아갔다)
  const next = STREAK_GOALS.find((g) => g > Math.max(goal, streak)) ?? STREAK_GOALS.find((g) => g > streak)
  return (
    <div className="flex flex-col gap-3">
      {/* 12/12: 목표를 채운 날엔 단상 위 클로드·화분이. 12/25: 7일 목표면 등불 일곱 개 그림 */}
      {done && <SceneArt name={goal === 7 ? 'week' : 'streak'} className="mb-2 self-center" />}
      {/* 12/25: 연속이 끊긴 뒤 오늘 공부하기 전: 나흘 넘게 쉬었으면 문으로 들어오는 그림, 그보다 짧으면 시든 화분이에 물 주는 그림 */}
      {!done && streak === 0 && hadStreak && <SceneArt name={away >= AWAY_DAYS ? SCENE_BACK : 'missyou'} className="mb-2 max-w-48 self-center" />}
      <div className="flex items-center justify-between text-meta">
        <span className={done ? 'font-semibold text-success' : 'text-muted-foreground'}>
          {done ? lines(`목표 ${goal}일 달성!${next ? ' 다음 목표를 골라 볼까요?' : ''}`) : streak === 0 && hadStreak ? lines('끊겨도 괜찮아요. 오늘 3분이면 다시 1일이에요.') : `목표까지 ${goal - streak}일`}
        </span>
        {next && next !== goal ? (
          <button className="tap-44 rounded-full border px-3 py-1 text-cap font-semibold active:bg-muted" aria-label={`연속 학습 목표 ${goal}일, 누르면 ${next}일로`} onClick={() => onChange(next)}>
            목표 {goal}일
          </button>
        ) : (
          <span className="px-3 py-1 text-cap font-semibold">목표 {goal}일</span>
        )}
      </div>
      <Progress label="연속 학습 목표" value={Math.min(1, streak / goal)} className="h-2" grow={200} seen={`home.streak.${goal}`} />
    </div>
  )
}

/**
 * 홈 무대 캐릭터 대사 (짧게, 이모지로 시작). 할 일 → 쓴소리 → 연속 학습 → 시간대·날씨 → 응원 순서로 모아 돌린다.
 * 쓴소리는 사용자가 원해서 넣음(12/7): 밀린 복습·어제 쉰 날·늦게까지 안 한 날에만, 짧고 장난스럽게.
 */
/** 오래 쉬다 돌아왔을 때 한 번 반긴 날 (하루에 한 번만) */
const BACK_KEY = 'duo.feel.back'
/** 오래 쉬다 돌아왔을 때 친구의 첫마디 */
const BACK_LINES = ['🥹 보고 싶었어요!', '🙌 왔네요, 반가워요!', '🌱 다시 만나서 좋아요', '🤗 기다리고 있었어요']

function stageLines(o: { due: number; overdue: number; newLeft: number; streak: number; missedYesterday: boolean; studiedToday: boolean; done: boolean; night: boolean; hour: number; weather: string; slot: 'morning' | 'lunch' | 'evening' | null }): string[] {
  const out: string[] = []
  if (o.done) out.push('🎉 오늘 몫 끝!', '😎 오늘 정말 수고했어요', '🍵 이제 편하게 쉬어요', '🏅 오늘의 나, 칭찬해요')
  else {
    if (o.due) out.push(`🧠 복습 ${o.due}장 기다려요`, `📬 복습 카드 ${o.due}장 도착했어요`)
    if (o.newLeft) out.push(`🌱 새 단어 ${o.newLeft}개 남았어요`, `🆕 새 단어 ${o.newLeft}개가 손 흔들어요`)
  }
  // 쓴소리
  if (o.overdue) out.push(`😤 밀린 복습 ${o.overdue}장, 다 까먹겠어요`, '📉 미루면 다시 외워야 해요', `🗂️ ${o.overdue}장이 줄 서 있어요`, '🐢 미룬 복습은 이자가 붙어요')
  if (o.missedYesterday && !o.studiedToday) out.push('👀 어제 쉬었죠? 오늘은 꼭!', '🙄 핑계는 시험이 안 받아줘요', '😏 어제 몫까지 오늘 해요', '🫣 하루 쉬면 이틀 까먹어요')
  if (!o.studiedToday && !o.done && o.hour >= 18) out.push('⏰ 오늘 아직 0장이에요', '📱 폰 볼 시간에 한 판!', '🌆 해 졌는데 아직이에요?', '🛋️ 소파보다 단어 먼저!')
  if (!o.done && !o.night) out.push('😑 구경만 하지 말고 눌러요', '🙃 보기만 해선 안 외워져요')
  out.push(o.streak ? `🔥 ${o.streak}일째 연속!` : '💪 오늘부터 다시 시작')
  out.push(o.streak ? `📆 ${o.streak}일 기록, 오늘도 이어요` : '🌤️ 첫 한 장만 넘겨 봐요')
  if (o.night) out.push('🌙 졸리면 1분만', '😴 자기 전 10분이 남아요', '🛌 누워서 한 판만 해요', '🌌 오늘 단어 꿈에서 만나요')
  else if (o.slot === 'morning') out.push('☕ 두 정거장이면 끝나요', '🌅 아침 머리가 제일 잘 외워요')
  else if (o.slot === 'lunch') out.push('🍱 점심 먹고 딱 10분', '😋 소화시킬 겸 한 판 해요')
  else if (o.slot === 'evening') out.push('🚇 퇴근길에 가볍게', '🌇 집 가는 길에 다섯 장')
  if (o.weather === 'rain') out.push('☔ 비 오는 날엔 한 판', '🌧️ 빗소리 들으며 외워요')
  else if (o.weather === 'snow') out.push('⛄ 눈 와요! 따뜻하게 한 판', '❄️ 밖은 추우니 안에서 한 판')
  else if (o.weather === 'wind') out.push('🍃 단어 날아가기 전에!', '💨 바람 불어도 단어는 꽉!')
  out.push('✨ 한 번에 한 단어씩', '📚 오늘도 한 걸음', '👊 발목 잡히지 말자', '🤝 키위랑 같이 한 판 해요', '🧩 오늘 단어가 내일 실력', '🐣 조금씩 해도 쌓여요')
  // 학습 연구 한 줄 (12/7): 볼 때마다 셋씩 섞어 넣는다
  out.push(...[...RESEARCH_LINES].sort(() => Math.random() - 0.5).slice(0, 3))
  return out
}

/**
 * 캐릭터가 들려주는 학습 연구 한 줄. 근거가 탄탄한 것만 (괄호는 출처·이름, 화면엔 안 나옴).
 * 무대 대사는 한 줄이라 짧게 줄였다.
 */
const RESEARCH_LINES = [
  '⏳ 몰아서보다 나눠 외워야 오래가요', // 간격 효과 (Ebbinghaus 1885; Cepeda et al. 2006 메타분석)
  '🧠 다시 읽기보다 떠올리기가 세요', // 인출 연습·시험 효과 (Roediger & Karpicke 2006)
  '😴 자고 나면 단어가 자리 잡아요', // 수면과 기억 굳히기 (Dumay & Gaskell 2007, 새 단어 학습)
  '✍️ 직접 써 보면 더 잘 남아요', // 생성 효과 (Slamecka & Graf 1978)
  '🗣️ 소리 내 읽으면 더 기억해요', // 산출 효과 (MacLeod et al. 2010)
  '🔀 섞어서 풀면 오래 남아요', // 섞어 하기 (Rohrer & Taylor 2007)
  '🖼️ 그림이랑 보면 두 번 저장돼요', // 이중 부호화 (Paivio 1971)
  '🎧 여러 목소리로 들으면 귀가 트여요', // 여러 화자 발음 훈련 HVPT (Logan, Lively & Pisoni 1991)
  '🔁 단어는 10번쯤 만나야 내 것', // 노출 횟수 (Webb 2007, 약 10번)
  '📖 98% 알면 글이 술술 읽혀요', // 읽기 이해와 아는 단어 비율 (Hu & Nation 2000)
  '😳 확신하고 틀린 건 더 잘 고쳐져요', // 과잉 교정 효과 (Butterfield & Metcalfe 2001)
  '🧩 어원 조각 알면 새 단어가 보여요', // 형태 인식과 어휘 (Nagy & Anderson 1984)
  '🔑 소리 연상법이 외우기에 통해요', // 키워드 기억법 (Atkinson & Raugh 1975)
  '🎯 조금 어려운 게 제일 잘 남아요', // 바람직한 어려움 (Bjork 1994)
  '📰 문장 속 단어가 더 오래가요', // 맥락 속 학습 (Webb 2008)
  '⏱️ 하루 10분도 매일이면 이겨요', // 분산 연습 (Cepeda et al. 2006)
]

/** 친구끼리 주고받는 말 (둘이면 두 줄, 셋이면 세 줄을 차례로). 응원·장난·쓴소리 섞어서 */
function friendTalk(o: { done: boolean; overdue: number; streak: number; n: number; night: boolean }): string[][] {
  const out: string[][] = []
  if (o.done) out.push(['🎉 오늘 몫 끝났대!', '🥳 파티다!', '😎 내일도 이렇게만'], ['🍰 다 끝났으니 간식 먹자', '😋 나 케이크!', '🧁 난 컵케이크!'])
  if (o.overdue) out.push(['👀 밀린 복습 봤어?', '😤 오늘 다 치우자', '💪 내가 옆에 있을게'], ['📦 복습이 산처럼 쌓였어', '😅 미룬 사람 누구야?', '🫡 지금 치우면 돼!'])
  if (o.streak >= 2) out.push([`🔥 벌써 ${o.streak}일째래`, '👏 대단하다!', '🙌 끊지 말자'], [`📆 ${o.streak}일 연속이라니`, '😮 진짜 꾸준하다', '🏆 오늘도 이어 가자'])
  if (o.night) out.push(['😴 졸리다…', '🌙 1분만 하고 자자', '💤 꿈에서 복습하자'], ['🥱 하품 나와…', '🛌 딱 한 판만 하자', '🌙 그럼 같이 자자'])
  out.push(
    ['🙋 나 왔어!', '🙌 어서 와, 같이 하자', '✨ 셋이면 금방이야'],
    ['🤔 오늘 몇 개 했어?', '😎 벌써 한 판 했지', '👍 나도 따라갈게'],
    ['💡 이 단어 어려웠지?', '🔁 다시 보면 기억나', '🧠 그게 복습이야'],
    ['🎧 듣기 모드 해 볼래?', '👂 귀로도 외워 보자', '🎵 좋아!'],
    ['📚 한 판만 더?', '⏱️ 1분이면 돼', '🔥 가 보자!'],
    ['😏 오늘 또 미룰 거야?', '🙅 아니, 지금 할 거야', '👏 오, 멋있다!'],
    ['📝 어제 단어 기억나?', '🤔 음… 반쯤?', '🔁 그럼 복습 가자'],
    ['🐌 너 오늘 좀 느리다?', '😤 지금 시작이야!', '🏃 그럼 나도 뛴다'],
    ['🎯 오늘 목표 뭐야?', '📚 오늘 몫 다 하기', '🙌 좋아, 같이 하자'],
    ['🍀 이 단어 시험에 나올걸', '😳 진짜? 외워야지', '✍️ 나도 적어 둘래'],
  )
  return out
}

/** 오늘 진행 링 */
function Ring({ value, done, into }: { value: number; done: boolean; /** 다 채웠을 때 불씨가 날아가 닿을 곳 (윗줄 연속 기록) */ into?: RefObject<HTMLElement | null> }) {
  const r = 30
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  // 공부하고 돌아오면 지난번에 본 자리에서 이어서 찬다 (12/27). 처음 볼 때는 0 에서, 그대로면 가만히
  const beat = useBeat()
  const was = useWas('home.ring', v)
  const [shown, setShown] = useState(beat ? (was ?? 0) : v)
  useEffect(() => {
    const t = setTimeout(() => setShown(v), beat ? 260 : 0)
    return () => clearTimeout(t)
  }, [v, beat])
  // 돌아와 보니 오늘 몫을 막 채웠으면, 고리가 다 찬 순간에 조각이 터지고 고리가 한 번 불룩한다
  const full = beat && was !== undefined && was < 1 && v >= 1
  // 그 조각이 윗줄의 연속 기록으로 날아가고, 닿으면 불이 한 번 불룩한다 (12/28: 고리와 연속 기록이 따로 놀았다)
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!full) return
    let stop = () => {}
    const t = setTimeout(() => {
      const to = into?.current
      if (!box.current || !to) return
      stop = fly(box.current, to, () => {
        feelSfx.cue('land')
        to.animate([{ scale: 1 }, { scale: 1.18, offset: 0.3 }, { scale: 0.97, offset: 0.65 }, { scale: 1 }], { duration: 420, easing: 'ease-out' })
      })
    }, 980)
    return () => {
      clearTimeout(t)
      stop()
    }
  }, [full, into])
  return (
    <span ref={box} className="relative flex shrink-0">
      {full && <Burst on at={860} n={8} dist={52} color="var(--success)" />}
    <svg width="76" height="76" viewBox="0 0 76 76" className={cn('shrink-0', full && 'bt-pulse')} style={full ? ({ '--at': 860 } as CSSProperties) : undefined} aria-label={`오늘 진행 ${Math.round(v * 100)}%`}>
      <circle cx="38" cy="38" r={r} fill="none" stroke="var(--muted)" strokeWidth="8" />
      <circle
        cx="38"
        cy="38"
        r={r}
        fill="none"
        stroke={done ? 'var(--success)' : 'var(--primary)'}
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - shown)}
        transform="rotate(-90 38 38)"
        style={{ transition: 'stroke-dashoffset 600ms ease' }}
      />
      <text x="38" y="43" textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--foreground)">
        {Math.round(shown * 100)}%
      </text>
    </svg>
    </span>
  )
}

/** 그날까지 이어진 연속 학습 일수 (끝낸 날만) */
function runOn(days: DayMap, d: Date): number {
  let n = 0
  while (keptDay(days[dayKey(d)])) {
    n++
    d = addDays(d, -1)
  }
  return n
}

/** 연속 학습 일수 이정표: 7일마다·30일·50일·100일 → 트로피 */
const isMilestone = (n: number) => n > 0 && (n % 7 === 0 || n === 30 || n === 50 || n === 100)

/**
 * 최근 4주 학습 기록 (일~토). 칸마다 3D 아이콘:
 * 끝낸 날 🔥 · 7일마다(이정표) 🏆 · 조금 한 날 🌱 · 오늘 아직 🎯(흐리게). 안 한 날은 빈칸 (꾸짖지 않음)
 */
function StreakGrid({ days, plus = false }: { days: DayMap; plus?: boolean }) {
  const today = new Date()
  const end = addDays(today, 6 - today.getDay())
  const cells = Array.from({ length: 28 }, (_, i) => addDays(end, i - 27))
  // 공부하고 돌아왔더니 오늘 칸이 새로 이어졌으면 오늘 칸의 불꽃이 튀어나오며 조각이 터진다 (12/27)
  const beat = useBeat()
  const keptNow = keptDay(days[dayKey(today)]) ? 1 : 0
  const keptWas = useWas('home.kept.' + dayKey(today), keptNow)
  const lit = beat && keptWas === 0 && keptNow === 1
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-7 gap-1.5">
        {['일', '월', '화', '수', '목', '금', '토'].map((w) => (
          <span key={w} className="text-center text-cap text-muted-foreground">
            {w}
          </span>
        ))}
        {cells.map((d) => {
          const rec = days[dayKey(d)]
          const future = d > today && dayKey(d) !== dayKey(today)
          const isToday = dayKey(d) === dayKey(today)
          // 실험실(plus): 10장 넘긴 날·되살린 날도 이어진 날 🔥, 다 끝낸 날은 ✓ 표시, 쉬는 날 카드로 막은 날은 ❄
          const kept = keptDay(rec)
          const icon = future
            ? null
            : plus && rec?.frozen && !rec.cards
              ? 'freeze'
              : rec?.travel && !rec.cards
              ? 'plane'
              : kept
              ? isMilestone(runOn(days, d))
                ? 'trophy'
                : 'fire'
              : rec?.cards
                ? 'seedling'
                : isToday
                  ? 'bullseye'
                  : null
          return (
            <span
              key={dayKey(d)}
              role="img"
              aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일, ${future ? '아직' : rec?.done ? '다 끝낸 날' : icon === 'plane' ? '비행기로 건너뛴 날' : kept ? '이어진 날' : rec?.cards ? `${rec.cards}장 한 날` : isToday ? '오늘, 아직 안 함' : '쉰 날'}`}
              className={cn(
                'relative flex h-10 items-center justify-center rounded-md',
                future ? 'bg-transparent' : icon === 'freeze' ? 'bg-sky-500/15' : kept ? 'bg-warning/25' : rec?.cards ? 'bg-warning/10' : 'bg-muted',
                isToday && 'ring-2 ring-foreground/60',
              )}
            >
              {icon === 'freeze' ? (
                <Snowflake className="size-5 text-sky-500" aria-label="쉬는 날 카드" />
              ) : icon === 'plane' ? (
                <Plane className="size-5 text-warning" aria-hidden />
              ) : icon ? (
                <span className={cn('flex', lit && isToday && 'bt-pop')} style={lit && isToday ? ({ '--at': 420 } as CSSProperties) : undefined}>
                  <Emoji name={icon} className={cn('size-6', icon === 'bullseye' && 'opacity-40')} />
                </span>
              ) : (
                !future && <span className="text-cap text-muted-foreground tabular-nums">{d.getDate()}</span>
              )}
              {lit && isToday && <Burst on at={520} n={6} dist={30} ring={false} />}
              {plus && !future && rec?.done && <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-success text-cap font-bold text-background">✓</span>}
              {plus && !future && rec?.repaired && !rec.done && <span className="absolute -top-1 -right-1 text-cap">🔧</span>}
            </span>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-cap text-muted-foreground">
        <span className="flex items-center gap-1">
          <Emoji name="fire" className="size-3.5" /> {plus ? '이어진 날(10장)' : '끝낸 날'}
        </span>
        {plus && (
          <>
            <span className="flex items-center gap-1">
              <span className="flex size-3.5 items-center justify-center rounded-full bg-success text-cap font-bold text-background">✓</span> 다 끝낸 날
            </span>
            <span className="flex items-center gap-1">
              <Snowflake className="size-3.5 text-sky-500" /> 쉬는 날 카드
            </span>
          </>
        )}
        <span className="flex items-center gap-1">
          <Emoji name="trophy" className="size-3.5" /> 7일마다
        </span>
        <span className="flex items-center gap-1">
          <Emoji name="seedling" className="size-3.5" /> 조금 한 날
        </span>
        <span className="flex items-center gap-1">
          <Emoji name="bullseye" className="size-3.5 opacity-60" /> 오늘
        </span>
      </div>
    </div>
  )
}
