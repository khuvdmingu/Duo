import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NavBar, type Tab } from '@/components/NavBar'
import { HearHub, PracticeHub, RecordsHub } from '@/features/hub/Tabs'
import { scrollTop } from '@/lib/scrollMemory'
import { SceneArt } from '@/components/SceneArt'
import { ensureOxford, ensureSeed } from '@/data/load'
import { autoBackupIfDue, requestPersistentStorage } from '@/backup/backup'
import { runDataMigrations } from '@/db/migrate'
import { AddWord } from '@/features/add/AddWord'
import { CheckScreen } from '@/features/check/CheckScreen'
import { Home, type Screen } from '@/features/home/Home'
import { SettingsScreen, type Sec } from '@/features/settings/SettingsScreen'
import { TourScreen } from '@/features/tour/TourScreen'
import { WidgetsScreen } from '@/features/tour/WidgetsScreen'
import { tabOf, type FeatureGo } from '@/features/tour/tourScripts'
import { GuideScreen } from '@/features/guide/GuideScreen'
import { StatsScreen } from '@/features/stats/StatsScreen'
import { WordsScreen } from '@/features/words/WordsScreen'
import { DecisionsScreen } from '@/features/words/DecisionsScreen'
import { RankScreen } from '@/features/rank/RankScreen'
import { Study } from '@/features/study/Study'
import { ListenScreen } from '@/features/listen/ListenScreen'
import { playerState } from '@/native/listenPlayer'
import { ReadingScreen } from '@/features/reading/ReadingScreen'
import { ConfuseScreen } from '@/features/study/ConfuseScreen'
import { MistakesScreen } from '@/features/mistakes/MistakesScreen'
import { TranslateScreen } from '@/features/translate/TranslateScreen'
import { ComposeScreen } from '@/features/compose/ComposeScreen'
import { RiddleScreen } from '@/fun/RiddleScreen'
import { DexScreen } from '@/fun/DexScreen'
import { labOn } from '@/fun/lab'
import { RadioScreen } from '@/features/radio/RadioScreen'
import { setRadioStart } from '@/features/radio/radioStore'
import { SoundScreen } from '@/features/sound/SoundScreen'
import { SpeakScreen } from '@/features/speak/SpeakScreen'
import type { SoundStart } from '@/features/sound/data'
import { onScreenChange, watchCalm } from '@/lib/webUpdate'
import { radioState } from '@/features/radio/radioPlayer'
import { setFirstDates } from '@/srs/goalStart'
import { getSettings } from '@/srs/session'
import { dayKey } from '@/srs/streak'
import { shouldRecount } from '@/lib/freshDay'
import { applyAudioSettings } from '@/lib/audioSettings'
import { applyTextScale } from '@/lib/textScale'
import { applyFont, setFontScreen } from '@/lib/appFont'
import { bgmInit, setBgmResumeGate } from '@/lib/bgm'
import { loadMyMusic } from '@/lib/myMusic'
import { syncFromWidget } from '@/features/listen/listenPlan'
import { ask } from '@/lib/ask'
import { clearDraft, findDraft, resumeDraft, type DraftScreen } from '@/lib/draft'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'

// 배경음악: 첫 누름부터 틀고, 앱을 내리면 멈춘다 (한 번만)
bgmInit()
void loadMyMusic()
// 앱이 다시 앞으로 오면 위젯에서 바꾼 배경음악·빠르기를 먼저 맞추고 나서 음악을 다시 튼다 (12/8: 위젯에서 꺼도 앱 음악이 계속 나오던 문제)
setBgmResumeGate(syncFromWidget)
import { takeWidgetScreen } from '@/native/widget'

/** 답을 화면에만 들고 있어 나가면 사라지는 화면 (Duet X3) */
const UNSAVED_SCREENS = new Set<Screen>(['placement', 'screening', 'compose', 'translate', 'add', 'confuse', 'confuse-meaning', 'sound', 'speak'])

/** 앱이 도중에 꺼졌을 때 이어 할 수 있는 연습의 이름 (lib/draft.ts) */
const DRAFT_NAME: Record<DraftScreen, string> = { placement: '어휘량 재기', compose: '문장 만들기', translate: '해석 연습' }

const TAB_SCREENS = new Set<Screen>(['home', 'practice', 'hear', 'records'])

export default function App() {
  const [ready, setReady] = useState(false)
  const [screen, setScreen] = useState<Screen>('home')
  const screenRef = useRef(screen)
  screenRef.current = screen
  // 떠 있는 아래 메뉴 (12/19): 지금 탭. 다른 화면에서 「뒤로」 하면 이 탭 첫 화면으로 돌아온다
  const [tab, setTab] = useState<Tab>('home')
  // 가운데 「학습」 단추: 오늘 탭의 시작 창을 연다 (다른 탭에서 눌러도)
  const [startReq, setStartReq] = useState(0)
  // 홈으로 돌아올 때마다 새로 계산하도록 key 를 바꾼다
  const [homeKey, setHomeKey] = useState(0)
  // 시작 창에서 고른 새 단어 수
  const [newCount, setNewCount] = useState<number | undefined>()
  // 1분 퀴즈: 복습 몇 장만
  const [quick, setQuick] = useState<number | undefined>()
  // 듣기 위젯으로 열면 듣기를 바로 시작
  const [listenAuto, setListenAuto] = useState(false)
  // 라디오 위젯으로 다시 열면 라디오 화면을 새로 그려 그 회차로 (이미 라디오 화면이어도)
  const [radioKey, setRadioKey] = useState(0)
  /** 듣기 화면이 열린 채 위젯 「듣기」를 다시 누르면 새로 그려 바로 읽게 (12/28) */
  const [listenKey, setListenKey] = useState(0)
  // 귀 훈련: 라디오 발음 회차 「이 소리 연습하기」면 그 짝·연음으로 바로 (12/13)
  const [soundStart, setSoundStart] = useState<SoundStart | undefined>()
  // 「뒤로」가 들어온 자리로 가게 (12/14 U1): 통계 → 등급 → 뒤로 = 통계, 설정 기록·정보 → 가이드 → 뒤로 = 그 갈래
  const [rankFrom, setRankFrom] = useState<'stats' | null>(null)
  const [settingsStart, setSettingsStart] = useState<Sec | undefined>()
  // 「앱 둘러보기」, 「위젯 놓기」, 학습 알고리즘 글을 설정에서 열었으면 설정의 그 갈래로, 소식이나 목록에서 열었으면 탭으로 돌아간다
  const [fromSettings, setFromSettings] = useState(false)
  // 하던 연습이 있으면 (12/24): 방금 꺼졌으면(접었다 폄) 바로 그 자리로, 조금 지났으면 묻는다
  const [askResume, setAskResume] = useState<DraftScreen | null>(null)
  const resume = (s: DraftScreen) => {
    resumeDraft(s)
    setAskResume(null)
    setTab('practice')
    setScreen(s)
  }
  useEffect(() => {
    if (!ready) return
    const d = findDraft()
    if (d?.how === 'now') resume(d.screen)
    else if (d) setAskResume(d.screen)
  }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps

  // 위젯 단추로 열었으면 그 화면으로 (학습 시작 · 1분 · 지문 · 듣기)
  useEffect(() => {
    if (!ready) return
    const go = () =>
      void takeWidgetScreen().then(async (s) => {
        if (!s) return
        const target = s.startsWith('radio') ? 'radio' : s === 'quick' ? 'study' : s === 'listen-auto' ? 'listen' : s
        // 답을 화면에만 들고 있는 판(어휘량 재기·거르기·작문·해석·단어 넣기·헷갈리는 단어·소리 연습) 중이면 묻고 간다 (Duet X3: 위젯으로 들어오면 묻지 않고 바꿔 답이 사라졌다)
        const unsaved = screenRef.current !== target && UNSAVED_SCREENS.has(screenRef.current)
        if (unsaved && !(await ask({ title: '위젯에서 고른 화면으로 갈까요?', text: '지금 하던 것은 저장되지 않아요.', yes: '하던 것을 버리고 가기', no: '계속하기', danger: true }))) return
        const cur = screenRef.current
        // 이미 읽는 중이면 끊지 않는다
        if (s === 'listen-auto' && cur === 'listen' && !(await playerState().catch(() => null))?.playing) setListenKey((k) => k + 1)
        if (cur === 'study' && target === 'study') return // 이미 학습 중이면 줄을 그대로 (끝 화면 문구가 1분 퀴즈로 바뀌던 것)
        // 앞에서 위젯으로 연 듣기·소리 연습 표시가 남아 나중에 저절로 틀지 않게 (Duet X4)
        setListenAuto(false)
        setSoundStart(undefined)
        if (s === 'study') {
          setTab('home') // Duet X8: 끝나면 「오늘」로
          setNewCount(undefined)
          setQuick(undefined)
          setScreen('study')
        } else if (s === 'quick') {
          setTab('home') // Duet X8
          setQuick(10)
          setScreen('study')
        } else if (s === 'listen-auto') {
          setListenAuto(true)
          setTab('hear')
          setScreen('listen')
        } else if (s === 'reading' || s === 'listen') {
          setTab(s === 'listen' ? 'hear' : 'practice')
          setScreen(s)
        } else if (s === 'radio') {
          setTab('hear')
          setScreen('radio')
        }
        else if (s.startsWith('radio:') || s.startsWith('radio-open:')) {
          // 라디오 위젯·알림: 그 회차 플레이어로 (radio: 는 바로 틀기, radio-open: 은 그 자리만 보여 주기)
          const open = s.startsWith('radio-open:')
          setTab('hear') // Duet X8: 뒤로 가면 듣기 탭
          setRadioStart(s.slice(open ? 11 : 6), !open)
          setRadioKey((k) => k + 1)
          setScreen('radio')
        }
      })
    go()
    const onVis = () => !document.hidden && go()
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [ready])

  /*
   * 하루 백업은 탭 화면에 있을 때만 (12/28): 기록이 많으면 파일을 만드는 동안 화면이 잠깐 멈추는데, 켜고 15초 뒤면 학습 중이기 쉽다.
   * 다른 화면이면 미뤘다가 탭 화면으로 돌아오거나 앱을 내릴 때 한다. 그사이 학습을 끝내면 그 백업이 오늘 몫이라 건너뛴다
   */
  const backupOwed = useRef(false)
  const dailyBackup = () => {
    if (TAB_SCREENS.has(screenRef.current)) void autoBackupIfDue()
    else backupOwed.current = true
  }
  useEffect(() => {
    if (!backupOwed.current || !TAB_SCREENS.has(screen)) return
    // 탭 화면이 숫자를 다 읽은 뒤에 (홈 읽기와 겹치지 않게). 그사이 다시 다른 화면으로 가면 다음에 돌아올 때 한다
    const t = setTimeout(() => {
      backupOwed.current = false
      void autoBackupIfDue()
    }, 4000)
    return () => clearTimeout(t)
  }, [screen])
  useEffect(() => {
    const onHide = () => {
      if (!document.hidden || !backupOwed.current) return
      backupOwed.current = false
      void autoBackupIfDue()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])

  useEffect(() => {
    // 폰 기록 옮기기(있으면 자동 백업을 먼저 하고)는 화면을 그리기 전에 (src/db/migrate.ts)
    // 단어 자료 넣기가 실패해도(저장 공간 부족 등) 「준비 중…」에 멈추지 않고, 폰에 있는 자료로 연다 (12/14)
    void ensureSeed().then(ensureOxford).catch((e) => console.warn('단어 자료 넣기 실패', e)).then(() => runDataMigrations().catch((e) => console.warn('기록 옮기기 실패', e))).then(() => setFirstDates().catch((e) => console.warn('첫 날짜 정하기 실패', e))).then(() => {
      setReady(true)
      // 발음 음성·소리 끄기 설정을 처음에 적용
      void getSettings().then((s) => {
        applyAudioSettings(s)
        applyTextScale(s.textScale)
        applyFont(s)
      })
      void requestPersistentStorage()
      // 하루 백업은 답 기록을 통째로 읽는다. 홈이 다 뜨고 조금 쉰 다음에 (12/28: 기록이 많으면 이것 때문에 홈이 몇 초 늦게 떴다).
      // 그 전에 앱을 닫아도 학습을 끝낼 때의 백업이 따로 있다
      setTimeout(dailyBackup, 15_000)
    })
  }, [])

  /** 다시 세야 했는데 창이 열려 있어 미룬 것 (12/24 QA V4: 미루면 다음에 오래 내려 둘 때까지 옛 숫자로 남았다).
   *  다른 화면에 다녀오거나 이미 새로 셌으면 갚은 것으로 (Y2: 돌아온 뒤 1분 안에 한 번 더 새로 그렸다) */
  const owedRef = useRef(false)
  useEffect(() => {
    owedRef.current = false
  }, [screen, homeKey])
  // 밤새 켜 둔 앱을 아침에 다시 열면 탭 화면을 새로 센다 (lib/freshDay.ts). 공부하던 중이면 그대로 두고, 나올 때 어차피 다시 센다
  useEffect(() => {
    let day = dayKey()
    let hiddenAt: number | null = null
    /** away = 내려 둔 때 (방금 돌아왔을 때만, 켜 둔 채면 null) */
    const check = (away: number | null) => {
      if (document.hidden) return
      const today = dayKey()
      if (owedRef.current && day === today && TAB_SCREENS.has(screenRef.current) && !document.querySelector('[role="dialog"]')) {
        owedRef.current = false
        setHomeKey((k) => k + 1)
        return
      }
      if (!shouldRecount({ day, today, hiddenAt: away, now: Date.now() })) return
      const turned = day !== today
      day = today
      // 앱이 며칠 살아 있으면 켤 때 하는 하루 백업이 돌지 않는다 (12/27)
      if (turned) dailyBackup()
      if (!TAB_SCREENS.has(screenRef.current)) return
      // 같은 날이면 열어 둔 창(시작 창, 소식)을 닫지 않는다. 날이 바뀌었으면 창 속 숫자도 어제 것이라 같이 새로
      if (turned || !document.querySelector('[role="dialog"]')) {
        owedRef.current = false
        setHomeKey((k) => k + 1)
      } else owedRef.current = true
    }
    const onVis = () => {
      if (document.hidden) {
        hiddenAt = Date.now()
        return
      }
      const away = hiddenAt
      hiddenAt = null
      check(away)
    }
    document.addEventListener('visibilitychange', onVis)
    const t = setInterval(() => check(null), 60_000) // 켜 둔 채 자정을 넘길 때
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      clearInterval(t)
    }
  }, [])

  // 웹판 새 버전: 잃을 것이 없는 때에만 새로 고친다 (12/28 Duet B8)
  useEffect(() => {
    if (!ready) return
    return watchCalm(() => TAB_SCREENS.has(screenRef.current) && !document.querySelector('[role="dialog"]') && !radioState().playing)
  }, [ready])
  useEffect(() => onScreenChange(), [screen])

  // 「뒤로」: 들어온 탭의 첫 화면으로 (오늘 탭이면 홈을 새로 계산)
  const home = () => {
    setRankFrom(null)
    setFromSettings(false)
    setSettingsStart(undefined)
    if (tab === 'home') setHomeKey((k) => k + 1)
    setScreen(tab)
  }
  const goTab = (t: Tab) => {
    setRankFrom(null)
    setFromSettings(false)
    setSettingsStart(undefined)
    if (t === 'home' && screen !== 'home') setHomeKey((k) => k + 1)
    setTab(t)
    setScreen(t)
  }
  /** 기능 하나로 바로 가기 (앱 둘러보기, 업데이트 소식, 홈 안내 카드). 뒤로 가면 그 기능이 있는 탭으로 */
  const openFeature = (to: FeatureGo, t: Tab = tabOf(to)) => {
    setFromSettings(false)
    setTab(t)
    if (to === 'study') {
      goTab('home')
      setStartReq((k) => k + 1)
    } else if (to === 'quick') {
      setQuick(10)
      setScreen('study')
    } else if (to === 'dex') {
      // 도감은 도파민 모드에서 켜야 기록 탭에 나온다. 꺼 두었으면 켜는 곳으로
      void getSettings().then((s) => setScreen(labOn('dex', s) ? 'dex' : 'lab'))
    } else if (to === 'riddle') {
      // 하루 한 단어도 도파민 모드에서 켜야 연습 탭에 나온다
      void getSettings().then((s) => setScreen(labOn('riddle', s) ? 'riddle' : 'lab'))
    } else if (to.startsWith('settings-')) {
      setSettingsStart(to.slice(9) as Sec)
      setScreen('settings')
    } else setScreen(to as Screen)
  }
  /** 낼 것이 없는 연습의 「새 단어 배우기」 (12/28) */
  const toStudy = () => openFeature('study')
  /** 설정 안의 단추로 연 화면 */
  const openFromSettings = (to: 'tour' | 'widgets' | 'guide') => () => {
    setFromSettings(true)
    setScreen(to)
  }
  const backToSettings = (sec: Sec) => () => {
    if (!fromSettings) return home()
    setFromSettings(false)
    setSettingsStart(sec)
    setScreen('settings')
  }
  const isTab = screen === 'home' || screen === 'practice' || screen === 'hear' || screen === 'records'
  // 탭 첫 화면이 아닌 화면은 늘 맨 위부터 (12/19 S4). 탭 첫 화면은 useScrollMemory 가 제자리로
  useLayoutEffect(() => {
    setFontScreen(screen)
    if (!isTab) scrollTop()
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready)
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center text-muted-foreground">
        <SceneArt name="loading" />
        <p>준비 중…</p>
      </div>
    )

  const content = (() => { switch (screen) {
    case 'practice':
      return (
        <PracticeHub
          key={homeKey}
          go={setScreen}
          onQuick={() => {
            setQuick(10)
            setScreen('study')
          }}
          onHome={() => goTab('home')}
        />
      )
    case 'hear':
      return <HearHub key={homeKey} go={setScreen} onHome={() => goTab('home')} />
    case 'records':
      return <RecordsHub key={homeKey} go={setScreen} onHome={() => goTab('home')} />
    case 'study':
      return <Study onExit={home} onDecisions={() => setScreen('decisions')} onMistakes={() => setScreen('mistakes-today')} newCount={newCount} quick={quick} onGo={openFeature} onStudy={toStudy} />
    case 'placement':
      return <CheckScreen key="placement" mode="placement" onExit={home} onScreening={() => setScreen('screening')} />
    case 'screening':
      return <CheckScreen key="screening" mode="screening" onExit={home} onDecisions={() => setScreen('decisions')} onPlacement={() => setScreen('placement')} />
    case 'add':
      return <AddWord onExit={home} />
    case 'settings':
      return <SettingsScreen key={settingsStart ?? 'menu'} onExit={home} onGuide={openFromSettings('guide')} onTour={openFromSettings('tour')} onWidgets={openFromSettings('widgets')} start={settingsStart} />
    case 'tour':
      return (
        <TourScreen
          onExit={backToSettings('about')}
          onReplay={() => goTab('home')}
          onGo={openFeature}
        />
      )
    case 'widgets':
      return <WidgetsScreen onExit={backToSettings('phone')} />
    case 'lab':
      // 홈 「도파민 모드」 안내에서: 설정의 도파민 모드 갈래로 바로
      return <SettingsScreen onExit={home} onGuide={openFromSettings('guide')} onTour={openFromSettings('tour')} onWidgets={openFromSettings('widgets')} start="lab" />
    case 'guide':
      return <GuideScreen onExit={backToSettings('about')} />
    case 'stats':
      return (
        <StatsScreen
          onExit={home}
          onRank={() => {
            setRankFrom('stats')
            setScreen('rank')
          }}
          onMeasure={() => setScreen('placement')}
        />
      )
    case 'words':
      return <WordsScreen onExit={home} />
    case 'decisions':
      return <DecisionsScreen onExit={home} />
    case 'reading':
      return <ReadingScreen onExit={home} />
    case 'confuse':
      return <ConfuseScreen onExit={home} onStudy={toStudy} />
    case 'mistakes':
      return <MistakesScreen onExit={home} />
    case 'mistakes-today':
      return <MistakesScreen key="today" days={1} onExit={home} />
    case 'confuse-meaning':
      return <ConfuseScreen key="meaning" kind="meaning" onExit={home} onStudy={toStudy} />
    case 'translate':
      return <TranslateScreen onExit={home} onStudy={toStudy} />
    case 'compose':
      return <ComposeScreen onExit={home} onStudy={toStudy} />
    case 'listen':
      return (
        <ListenScreen
          onExit={() => {
            setListenAuto(false)
            home()
          }}
          onStudy={() => {
            setListenAuto(false)
            toStudy()
          }}
          key={listenKey}
          autoStart={listenAuto}
        />
      )
    case 'radio':
      return (
        <RadioScreen
          key={radioKey}
          onExit={home}
          onSoundTrain={(st) => {
            setSoundStart(st)
            setScreen('sound')
          }}
        />
      )
    case 'speak':
      return <SpeakScreen onExit={home} />
    case 'sound':
      return (
        <SoundScreen
          start={soundStart}
          onExit={() => {
            // 라디오에서 왔으면 라디오로 돌아간다 (그 회차 플레이어는 radioStore 가 기억)
            const back = soundStart?.from
            setSoundStart(undefined)
            if (back) {
              setRadioStart(back, false)
              setRadioKey((k) => k + 1)
              setScreen('radio')
            } else home()
          }}
        />
      )
    case 'dex':
      // 실험실 「단어 카드 도감」: 바랜 카드 닦기 = 복습 n장
      return (
        <DexScreen
          onExit={home}
          onPolish={(n) => {
            setQuick(n)
            setScreen('study')
          }}
        />
      )
    case 'riddle':
      return <RiddleScreen onExit={home} />
    case 'rank':
      return <RankScreen onExit={rankFrom === 'stats' ? () => setScreen('stats') : home} onMeasure={() => setScreen('placement')} />
    default:
      return (
        <Home
          key={homeKey}
          go={setScreen}
          onFeature={openFeature}
          onStudy={(n) => {
            setNewCount(n)
            setQuick(undefined)
            setScreen('study')
          }}
          startReq={startReq}
          onStartHandled={() => setStartReq(0)}
        />
      )
  } })()

  return (
    <>
      {content}
      {isTab && askResume && (
        <Sheet
          label="하던 연습 이어 하기"
          // 바깥을 누르거나 뒤로 가서 닫으면 남겨 둔 것은 지우지 않는다. 지우는 것은 「그만두기」뿐이다
          // (12/24 QA: 바깥을 잘못 눌러도 풀던 자리가 사라졌다. 남겨 두면 한 시간 안에 앱을 다시 켤 때 또 묻는다)
          onClose={() => setAskResume(null)}
        >
          <h2 className="text-lg font-bold">하던 {DRAFT_NAME[askResume]}, 이어서 할까요?</h2>
          <p className="mb-2 text-sm text-muted-foreground">앱이 도중에 꺼져서 풀던 자리를 남겨 뒀어요.</p>
          <Button size="lg" onClick={() => resume(askResume)}>
            이어서 하기
          </Button>
          <Button
            size="lg"
            variant="ghost"
            onClick={() => {
              clearDraft()
              setAskResume(null)
            }}
          >
            그만두기
          </Button>
        </Sheet>
      )}
      {isTab && (
        <NavBar
          tab={tab}
          onTab={goTab}
          startLabel="오늘 학습 시작"
          onStart={() => {
            if (screen !== 'home') goTab('home')
            setStartReq((k) => k + 1)
          }}
        />
      )}
    </>
  )
}
