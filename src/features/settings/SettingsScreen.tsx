import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { AppWindow, AudioLines, Bell, Download, Headphones, Image as ImageIcon, Info, Trophy, CalendarCheck, CalendarDays, ListMusic, Moon, ChevronRight, CloudSun, Smile, FastForward, Flag, Gauge, Globe, GraduationCap, Hand, Layers, Lightbulb, Mic, Music, PenLine, Percent, Repeat, RotateCcw, ShieldCheck, Sparkles, SpellCheck, Target, Vibrate, Volume2, VolumeX, type LucideIcon, Timer, Type, Tag, ALargeSmall, Languages, LayoutGrid, House, Smartphone, TreePine } from 'lucide-react'
import { lines } from '@/components/Lines'
import { Emoji } from '@/components/Emoji'
import { Button } from '@/components/ui/button'
import { speaker, type VoiceInfo } from '@/speech/tts'
import { Input } from '@/components/ui/input'
import { CheckBox } from '@/components/ui/check'
import { NumberField } from '@/components/ui/number'
import { DateField, MonthField, SelectField, TimeField } from '@/components/ui/picker'
import { Slider } from '@/components/ui/slider'
import { ask } from '@/lib/ask'
import { dayText, parseDay } from '@/lib/calendar'
import { TopBar } from '@/components/TopBar'
import { radioState } from '@/features/radio/radioPlayer'
import { setKV } from '@/db/db'
import { LEVELS, type Level, type Settings } from '@/data/types'
import { beatOn } from '@/components/beat/cue'
import { cn } from '@/lib/utils'
import { SwitchMark } from '@/components/ui/switch'
import { TEXT_SCALES, applyTextScale } from '@/lib/textScale'
import { applyFont, fontOf } from '@/lib/appFont'
import { FontAreas, FontPicker } from './FontPicker'
import { setNavLabels } from '@/lib/navPrefs'
import { setUiLook, useUiLook } from '@/lib/uiLook'
import { getSettings, readSettings } from '@/srs/session'
import { dayKey } from '@/srs/streak'
import { BackupPanel } from './BackupPanel'
import { ResetPanel } from './ResetPanel'
import { PrivateAccessField } from './PrivateAccessField'
import { UpdateLink } from '@/components/UpdateLink'
import { playerState } from '@/native/listenPlayer'
import { accessSupported } from '@/native/privateAccess'
import { AiNotesButton } from '@/features/mistakes/AiNotesSheet'
import { askNotifyPermission, cancelDailyReminder, notifyPermissionState, remindersSupported, rescheduleSlotReminders } from '@/native/reminder'
import { applyAudioSettings } from '@/lib/audioSettings'
import { EVENING_DEFAULT, EVENING_HOURS } from '@/lib/headsetRule'
import { fastScreenLevels, scoreEstimate, withoutGoal, type TestScores } from '@/srs/scoreLevel'
import { GRADES, newWordLevelsText, studyLevelOfGrade } from '@/srs/grades'
import { setAutoSpeak, setSfxVolume, sfx } from '@/lib/sfx'
import { reviewCap } from '@/srs/session'
import { CHARACTERS, CHARACTER_EN, CHARACTER_NAME, PARTY_MAX, cacheCharacter, cacheParty, drawClawd, partyList, type CharKind, type PartyItem } from '@/components/clawd'
import { FRIENDS, type FriendKind } from '@/components/clawdFriends'
import { GROUP_NAME, type FriendGroup } from '@/charkit/friend'
import { drawPlant, plantCells } from '@/components/plant'
import { plantNow } from '@/srs/plant'
import { CITIES } from '@/lib/weather'
import { BGM_TRACKS, bgmAllIds, bgmConfigure, bgmCurrent, bgmNext, bgmNow, bgmPlay, moodAt, onBgmChange } from '@/lib/bgm'
import { addMyMusic, listMyMusic, myMusicReady } from '@/lib/myMusic'
import { MyMusicList } from './MyMusicList'
import { APP_ICONS, APP_ICON_GROUPS, appIconSupported, patchWidget, setAppIcon } from '@/native/widget'
import { PACK_KINDS, PACK_LABEL, downloadPacks, joinPackDownload, leavePackDownload, packManifest, packStatus, packSupported, packTokenRefused, removePacks, type PackKind, type PackManifest } from '@/native/audioPack'
import { Progress } from '@/components/ui/progress'
import { Capacitor } from '@capacitor/core'
import { BUILD, checkForUpdate, isIos, lastCheckFailed, type UpdateInfo } from '@/native/update'
import { CHANGELOG } from '@/data/changelog'
import { KiwiStage } from '@/components/KiwiStage'
import { CLAWD_OUTFIT_NAME, type ClawdOutfit } from '@/components/clawd'
import { CLAWD_SKIN_NAME, type ClawdSkin } from '@/components/clawdLooks'
import { PLANT_FLOWER_NAME, PLANT_POT_NAME, PLANT_SEASON_NAME, type PlantFlower, type PlantLook, type PlantPot } from '@/components/plant'
import { PLANT_DECO_NAME, PLANT_KIND_NAME, POT_GLAZE_NAME, POT_SHAPE_NAME, type PlantDeco, type PlantKind, type PotGlaze, type PotShape } from '@/components/plantMore'
import { autoDeco, autoOutfit, outfitWhy, refreshLooks, seasonOf } from '@/components/looks'
import { ClawdPreview, DecoPreview, LookChip, MovePreview, PlantPreview, TreePreview } from './LookPreview'
import { yearTree } from '@/components/stageTree'
import { TodayThumb } from '@/features/today/TodayFrame'
import type { HomeTop } from '@/features/today/todayData'
import { LAB_ITEMS, setLab } from '@/fun/lab'
import { forgetCoachCache } from '@/fun/Coach'
import { LabSection } from '@/fun/LabSection'
import { MEME_READY, setImageStyle } from '@/lib/imageStyle'
import { QUIZ_MODES, quizModeOf } from '@/srs/quizMode'
import { senseModeOf } from '@/srs/depth'

/** 설명 보기 (말해보카 「도움말 보기」): 끄면 항목 아래 설명을 숨긴다 */
const HelpOn = createContext(true)

/**
 * 설정 메뉴 (12/23): 열세 갈래 · 네 묶음. 12/9 판(아홉 갈래)은 「홈, 캐릭터」만 화면 여섯 장 길이에 단추가 166개였다.
 * - 한 갈래에는 한 가지 일만. 같은 설정을 두 갈래에 두지 않고, 찾을 만한 곳에는 가는 줄(LinkRow)만 둔다
 * - 새 설정은 이름이 맞는 갈래에 넣고, 한 갈래가 화면 두 장을 넘으면 묶음이나 탭으로 나눈다
 * - 폰에서만 되는 것(알림, 위젯, 앱 아이콘)은 phone 에 모은다. 웹에서는 메뉴에 안 보인다
 */
export type Sec = 'goal' | 'daily' | 'quiz' | 'lab' | 'voice' | 'music' | 'sound' | 'view' | 'home' | 'chars' | 'phone' | 'data' | 'about'
const MENU_GROUPS = ['공부', '소리', '꾸미기', '앱'] as const
const SECTIONS: { key: Sec; title: string; icon: LucideIcon; group: (typeof MENU_GROUPS)[number] }[] = [
  { key: 'goal', title: '목표, 실력', icon: Target, group: '공부' },
  { key: 'daily', title: '하루 공부', icon: CalendarCheck, group: '공부' },
  { key: 'quiz', title: '퀴즈, 카드', icon: PenLine, group: '공부' },
  { key: 'lab', title: '도파민 모드', icon: Sparkles, group: '공부' },
  { key: 'voice', title: '발음', icon: Mic, group: '소리' },
  { key: 'music', title: '배경음악', icon: Music, group: '소리' },
  { key: 'sound', title: '효과음, 소리 끄기', icon: Volume2, group: '소리' },
  { key: 'view', title: '글자, 보기', icon: Type, group: '꾸미기' },
  { key: 'home', title: '앱 홈 화면', icon: House, group: '꾸미기' },
  { key: 'chars', title: '캐릭터', icon: Smile, group: '꾸미기' },
  { key: 'phone', title: '알림, 위젯, 앱 아이콘', icon: Smartphone, group: '앱' },
  { key: 'data', title: '학습 기록', icon: ShieldCheck, group: '앱' },
  { key: 'about', title: '도움말, 버전', icon: Info, group: '앱' },
]
/** 폰에서만 되는 갈래를 보여 줄까 (웹에서는 고칠 게 없다) */
const phoneOk = () => remindersSupported() || appIconSupported()

/**
 * 마지막으로 알림에 반영한 설정 (켜짐·시각). 글자 크기처럼 알림과 상관없는 설정을 바꿀 때는 알림을 다시 잡지 않는다
 * (Duet D2·X2: 무엇을 바꾸든 알림을 다 지우고 다시 잡았고, 권한이 없으면 그때마다 권한을 다시 물었다). null 이면 아직 모름 → 다시 잡는다
 */
let reminderKey: string | null = null
const reminderKeyOf = (s: Settings) => `${s.reminderOn ? 1 : 0}|${s.reminderTime}`

/**
 * 바꾸면 바로 저장 (소리·알림도 바로 적용).
 * 바뀐 칸(patch)만 지금 저장된 설정 위에 얹는다 (Duet X6: 화면을 연 뒤 위젯이 바꾼 배경음악, 음악 파일을 넣는 사이 바꾼 설정을
 * 화면이 쥐고 있던 옛 설정 전체로 덮었다)
 */
/** 설정 메뉴에서 보던 자리 (화면이 새로 그려져도 남게) */
const menuYRef = { current: 0 }

async function persist(patch: Partial<Settings>): Promise<Settings> {
  // 읽기만 한다 (getSettings 는 저장된 옛 화면 모양과 이름표를 다시 적용해, 방금 바꾼 모양이 저장하는 사이 잠깐 되돌아갔다)
  const next = { ...(await readSettings()), ...patch }
  await setKV('settings', next)
  setLab(next)
  applyTextScale(next.textScale)
  applyFont(next)
  setNavLabels(next.navLabels === true)
  setUiLook(next.uiLook)
  const listening = !!(await playerState().catch(() => null))?.playing
  applyAudioSettings(next)
  // 라디오가 트는 중이면 배경음악은 계속 꺼 둔다 (12/14 R3: 설정을 저장하면 다시 켜져 겹쳤다)
  // 듣기 모드가 읽는 중일 때도 (12/28: 듣기 서비스도 배경음악을 틀어서 음악 둘이 겹쳤다)
  if (radioState().playing || listening) bgmConfigure({ muted: true })
  void refreshLooks()
  const key = reminderKeyOf(next)
  if (remindersSupported() && key !== reminderKey) {
    reminderKey = key
    // 홈이 남긴 남은 복습 수·진도와 오늘 공부한 시간대로 (12/20 D2: 빈 값으로 잡아 오늘 공부한 시간대 알림이 되살아나던 것)
    if (next.reminderOn) await rescheduleSlotReminders(next.reminderTime).catch(() => false)
    else await cancelDailyReminder().catch(() => {})
  }
  return next
}

export function SettingsScreen({ onExit, onGuide, onTour, onWidgets, start }: { onExit: () => void; onGuide?: () => void; onTour?: () => void; onWidgets?: () => void; start?: Sec }) {
  const [s, setS] = useState<Settings | null>(null)
  // 지금 보이는 화면 모양 (주소의 ?ui= 로 묶어 둔 미리보기에서는 저장한 값과 다를 수 있다)
  const uiLook = useUiLook()
  // start: 홈 도파민 모드 안내에서 바로 들어올 때 (12/8)
  const [sec, setSec] = useState<Sec | null>(start ?? null)
  // 갈래는 맨 위부터, 메뉴로 돌아오면 보던 자리로 (12/23: 메뉴가 한 화면보다 길어졌다)
  // 다른 화면(둘러보기·위젯)에 다녀오면 이 화면이 새로 그려지므로 모듈 변수에 둔다 (12/24 QA T5)
  const menuY = menuYRef
  const go = (x: Sec) => {
    if (!sec) menuY.current = window.scrollY
    setSec(x)
  }
  useLayoutEffect(() => {
    // 중괄호로 감싼다: 새 크롬은 scrollTo 가 Promise 를 돌려줘서, 그대로 두면 React 가 정리 함수로 알고 부르다 멈춘다
    window.scrollTo(0, sec ? 0 : menuY.current)
  }, [sec])
  const saveT = useRef<number | undefined>(undefined)
  const pending = useRef<Partial<Settings> | null>(null)
  const [saveBad, setSaveBad] = useState(false)
  /** 이 화면에서 마지막으로 고른 값들 */
  const picked = useRef<Partial<Settings>>({})
  /** 저장에 실패하면 바꾼 값을 들고 있다가 다음에 바꾸거나 나갈 때 같이 저장한다 (12/28: 말없이 사라졌다) */
  const save = (p: Partial<Settings>) =>
    persist(p).then(
      () => setSaveBad(false),
      (e) => {
        console.warn('설정 저장 실패', e)
        // 그 사이 다시 바꾼 칸은 마지막에 고른 값으로
        const last = Object.fromEntries(Object.keys(p).map((k) => [k, picked.current[k as keyof Settings]]))
        pending.current = { ...last, ...(pending.current ?? {}) }
        setSaveBad(true)
      },
    )
  // A15: 폰에서 이 앱 알림 권한이 없으면 「학습 알림」 아래에 한 줄로 알린다
  const [permOff, setPermOff] = useState(false)
  useEffect(() => {
    if (!remindersSupported()) return
    const check = () => void notifyPermissionState().then((p) => setPermOff(p !== 'granted'))
    check()
    // 폰 설정에서 허용하고 돌아오면 안내를 지운다
    const onVis = () => !document.hidden && check()
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    void getSettings().then((v) => {
      // 들어올 때의 알림 설정을 기준으로 (이것과 같으면 저장해도 알림을 다시 잡지 않는다)
      reminderKey = reminderKeyOf(v)
      setS(v)
    })
    // 앱을 내리면(최근 앱에서 밀어 끄기 전에) 아직 안 쓴 것을 바로 저장 (12/24 QA T3)
    const onHide = () => {
      if (!document.hidden || !pending.current) return
      window.clearTimeout(saveT.current)
      const p = pending.current
      pending.current = null
      void save(p)
    }
    document.addEventListener('visibilitychange', onHide)
    // 나갈 때 아직 안 쓴 게 있으면 마저 저장
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.clearTimeout(saveT.current)
      if (pending.current) void persist(pending.current).catch(() => {})
    }
  }, [])

  // 불러오는 동안 윗줄도 없는 빈 화면이었다 (12/14 U12)
  if (!s)
    return (
      <div className="flex min-h-full flex-col">
        <TopBar title="설정" onBack={onExit} />
        <p className="px-4 pt-6 text-sm text-muted-foreground">불러오는 중…</p>
      </div>
    )

  const update = (patch: Partial<Settings>) => {
    setS((cur) => (cur ? { ...cur, ...patch } : cur))
    picked.current = { ...picked.current, ...patch }
    const all = { ...(pending.current ?? {}), ...patch }
    pending.current = all
    window.clearTimeout(saveT.current)
    saveT.current = window.setTimeout(() => {
      pending.current = null
      void save(all)
    }, 400)
  }
  const leave = () => {
    menuY.current = 0 // 다음에 열 때는 메뉴 맨 위부터 (Y3)
    window.clearTimeout(saveT.current)
    const p = pending.current
    pending.current = null
    // 저장이 실패해도 「뒤로」가 먹히게 (Duet X10)
    if (p) void persist(p).catch(() => {}).finally(onExit)
    else onExit()
  }
  const meta = SECTIONS.find((x) => x.key === sec)
  const toggleLevel = (l: Level) => {
    // 목표 수준은 하나는 남긴다 (12/24 QA T9: 다 끄면 목표 단어가 비고 설명이 「 중 쉬운 수준부터」가 됐다)
    if (s.goalLevels.length === 1 && s.goalLevels.includes(l)) return
    update({ goalLevels: s.goalLevels.includes(l) ? s.goalLevels.filter((x) => x !== l) : [...s.goalLevels, l].sort() as Level[] })
  }

  return (
    <div className="flex min-h-full flex-col">
      <TopBar
        title={meta ? meta.title : '설정'}
        onBack={sec ? () => setSec(null) : leave}
        right={
          <button className="flex min-h-12 items-center gap-2 pr-3 text-meta text-muted-foreground" role="switch" aria-checked={s.showHelp !== false} onClick={() => update({ showHelp: s.showHelp === false })}>
            설명 보기 <Switch on={s.showHelp !== false} />
          </button>
        }
      />
      <HelpOn.Provider value={s.showHelp !== false}>
      <div className="flex flex-1 flex-col gap-6 px-4 pt-2 pb-8">
        {saveBad && (
          <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-meta text-danger">
            {lines('바꾼 설정을 저장하지 못했어요. 폰의 저장 공간을 확인해 주세요. 나갈 때 한 번 더 저장해요.')}
          </p>
        )}
        {!sec && <SettingsMenu s={s} onOpen={go} />}
        {/* 도파민 모드 (실험실): 재미 장치들, 클라드 코치 */}
        {sec === 'lab' && <LabSection s={s} update={update} />}
        {sec === 'goal' && (<>
        <Group title="시험">
          <Field icon={CalendarDays} label="시험 날짜">
            <DateField label="시험 날짜" value={s.examDate} onChange={(examDate) => update({ examDate })} />
          </Field>
          <Field icon={Target} label="목표 점수">
            <NumberField label="목표 점수" unit="점" min={10} max={160} step={5} value={s.targetScore} onChange={(targetScore) => update({ targetScore })} />
          </Field>
        </Group>
        <Group title="목표 단어">
          <Field icon={Layers} label="목표 수준" hint="Oxford 5000에서 고른 수준의 단어가 목표 단어예요.">
            <div className="flex gap-2">
              {LEVELS.map((l) => (
                <button
                  key={l}
                  onClick={() => toggleLevel(l)}
                  aria-pressed={s.goalLevels.includes(l)}
                  className={cn('h-11 flex-1 rounded-md border text-sm font-semibold', s.goalLevels.includes(l) ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                >
                  {l}
                </button>
              ))}
            </div>
          </Field>
          <Field icon={Flag} label="단기 목표 날짜" hint="이날까지 목표 단어를 아래 비율만큼 아는 게 목표예요.">
            <DateField label="단기 목표 날짜" value={s.goalDate} onChange={(goalDate) => update({ goalDate })} />
          </Field>
          <Field icon={Percent} label={`목표 비율 ${Math.round(s.goalRatio * 100)}%`}>
            <Slider aria-label="목표 비율" min={50} max={100} step={5} value={Math.round(s.goalRatio * 100)} onChange={(e) => update({ goalRatio: Number(e.target.value) / 100 })} />
          </Field>
        </Group>
        <Group title="내 실력">
          <Field icon={GraduationCap} label="내 수준" hint="직접 정하면 어휘량 재기 결과 대신 이 수준으로 내 어휘 위치를 계산해요. 새 단어도 이 수준부터 나와요. 「자동」은 어휘량 재기 결과를 따라요.">
            <div className="grid grid-cols-4 gap-2">
              {(['', ...GRADES.map((g) => g.label)] as string[]).map((label) => (
                <button
                  key={label || 'auto'}
                  onClick={() => update({ myGrade: label || undefined })}
                  className={cn('min-h-11 rounded-md border px-1 py-1 text-sm leading-tight font-semibold text-balance', (s.myGrade ?? '') === label ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                >
                  {label || '자동'}
                </button>
              ))}
            </div>
            {s.myGrade && (
              <span className="text-xs text-muted-foreground">
                새 단어는 목표 수준 안에서 {newWordLevelsText(studyLevelOfGrade(s.myGrade) ?? 'B2', s.goalLevels, s.newDifficulty)} 순서로 나와요
              </span>
            )}
          </Field>
          <Field icon={Trophy} label="예전 시험 점수" hint="넣으면 내 실력 모델과 어휘 위치의 출발값이 되고, 「빠른 거르기」로 거의 아는 수준을 한꺼번에 거를 수 있어요. 오래된 점수일수록 덜 믿어요.">
            <ScoreInputs scores={s.testScores ?? {}} goal={s.goalLevels} onChange={(testScores) => update({ testScores })} />
          </Field>
        </Group>
        </>)}
        {sec === 'daily' && (<>
        <Group title="하루 양">
          <Field icon={Sparkles} label="하루 새 단어" hint={s.dailyNewMode === 'auto' ? '목표 날짜에 맞춰 5~60개 사이에서 알아서 정해요. 목표 5일 전부터는 하루 10개만 내요.' : undefined}>
            <div className="flex gap-2">
              {(['auto', 'fixed'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => update({ dailyNewMode: m })}
                  aria-pressed={s.dailyNewMode === m}
                  className={cn('h-11 flex-1 rounded-md border text-sm font-semibold', s.dailyNewMode === m ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                >
                  {m === 'auto' ? '자동' : '직접'}
                </button>
              ))}
            </div>
            {s.dailyNewMode === 'fixed' && (
              <NumberField label="하루 새 단어" unit="개" min={0} max={60} value={s.dailyNew} onChange={(dailyNew) => update({ dailyNew })} />
            )}
          </Field>
          <Field icon={Repeat} label="한 바퀴 새 단어" hint="이만큼 먼저 훑으며 나눠요. 다 훑으면 외울 단어만 섞어서 떠올려요. 많을수록 떠올리기는 어렵지만 오래 남아요.">
            <div className="flex gap-2">
              {([10, 20, 40] as const).map((n) => (
                <button
                  key={n}
                  onClick={() => update({ roundSize: n })}
                  className={cn('h-11 flex-1 rounded-md border text-sm font-semibold', s.roundSize === n ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                >
                  {n}개
                </button>
              ))}
            </div>
          </Field>
          <Field icon={RotateCcw} label="복습 단어 비율" hint={REVIEW_HELP[s.reviewMode ?? 'normal']}>
            <Choices
              value={s.reviewMode ?? 'normal'}
              onChange={(v) => update({ reviewMode: v })}
              options={[
                ['normal', '일반'],
                ['reviewFirst', '복습 위주'],
                ['custom', '직접'],
                ['reviewOnly', '복습만'],
              ]}
            />
            {s.reviewMode === 'custom' && (
              <>
                <Slider min={30} max={90} step={5} value={Math.round((s.reviewRatio ?? 0.6) * 100)} onChange={(e) => update({ reviewRatio: Number(e.target.value) / 100 })} aria-label="복습 비율" />
                <span className="flex justify-between text-xs text-muted-foreground">
                  <span>복습 {Math.round((s.reviewRatio ?? 0.6) * 100)}%</span>
                  <span>새 단어 20개면 복습 최대 {reviewCap(20, s)}장</span>
                </span>
              </>
            )}
          </Field>
        </Group>
        <Group title="새 단어 고르기">
          {s.reviewMode === 'reviewOnly' && <Unused>{'「복습만」을 고른 동안에는 새 단어가 나오지 않아요. 이 묶음과 하루 새 단어 수는 시작 창에서 새 단어를 직접 더할 때만 쓰여요.'}</Unused>}
          <Field icon={Gauge} label="새 단어 난이도" hint="목표 수준 안에서 어떤 단어부터 새로 배울지 정해요. 아래 「내 실력에 맞춰」를 켜 두면 답 기록이 쌓인 뒤로는 알 확률로 다시 줄을 세워서 이 차례가 덜 드러나요.">
            <div className="flex flex-col gap-2">
              {(
                [
                  ['easy', '쉬운 단어를 더 많이', newOrderText(s, 'easy')],
                  ['normal', '적당한 난이도 (권장)', newOrderText(s, 'normal')],
                  ['hard', '어려운 단어를 더 많이', newOrderText(s, 'hard')],
                ] as const
              ).map(([v, label, desc]) => (
                <button
                  key={v}
                  onClick={() => update({ newDifficulty: v })}
                  className={cn('flex flex-col items-start gap-0.5 rounded-md border px-4 py-3 text-left', (s.newDifficulty ?? 'normal') === v ? 'border-primary bg-secondary' : '')}
                >
                  <span className={cn('text-sm font-semibold', (s.newDifficulty ?? 'normal') === v ? 'text-secondary-foreground' : '')}>{label}</span>
                  <span className="text-xs text-muted-foreground">{lines(desc)}</span>
                </button>
              ))}
            </div>
          </Field>
          <Toggle icon={Sparkles} label="내 실력에 맞춰 새 단어 고르기" hint="내 답 기록으로 단어마다 알 확률을 계산해서 조금 어려운 단어부터 내요. 이미 알 것 같은 단어는 뒤로 미루고, 약한 주제는 먼저 내요. 통계 「내 패턴」에서 볼 수 있어요." on={s.adaptive !== false} onChange={(v) => update({ adaptive: v })} />
        </Group>
        </>)}
        {sec === 'quiz' && (<>
        <Group title="카드">
          <Field icon={Hand} label="넘기기 방식" hint="스와이프는 오른쪽이 「알았음」, 왼쪽이 「몰랐음」, 위가 「겨우 떠올림」이에요. 새 단어는 오른쪽이 「알 것 같아요」, 왼쪽이 「모르겠어요」예요. 버튼은 오른쪽 아래에 세로로 놓여요. 「버튼 + 스와이프」는 버튼을 눌러도, 카드를 밀어도 돼요. 슬라이더는 0~100으로 채점해요.">
            <div className="grid grid-cols-2 gap-2">
              {(['swipe', 'buttons', 'both', 'slider'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => update({ inputStyle: m })}
                  className={cn('min-h-11 rounded-md border px-1 py-1 text-sm leading-tight font-semibold text-balance', s.inputStyle === m ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                >
                  {{ swipe: '스와이프', buttons: '버튼', both: '버튼 + 스와이프', slider: '슬라이더' }[m]}
                </button>
              ))}
            </div>
          </Field>
          {/* 그림 스타일 (12/13, lib/imageStyle.ts): 밈 그림은 감정·태도 형용사와 빈 화면·끝 화면 반응 얼굴에만 있고, 없는 곳은 기본 그림 */}
          {MEME_READY && (
            <Field icon={ImageIcon} label="그림 스타일" hint="밈은 감정, 태도 단어와 빈 화면, 끝 화면을 밈 캐릭터의 반응 얼굴로 보여 줘요. 밈 그림이 없는 단어는 기본 그림이 나와요.">
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['base', '기본'],
                    ['meme', '밈'],
                    ['mix', '둘 다 랜덤'],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    onClick={() => {
                      update({ imageStyle: v })
                      setImageStyle(v)
                    }}
                    className={cn('min-h-11 rounded-md border px-1 py-1 text-meta leading-tight font-semibold text-balance', (s.imageStyle ?? 'base') === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </Field>
          )}
        </Group>
        <Group title="문제">
          <Field icon={PenLine} label="문제 모양" hint="공부 시작 창과 학습 화면 위 칩에서도 고를 수 있어요. 마지막으로 고른 게 다음 공부의 기본값이에요.">
            <div className="flex flex-col gap-2">
              {QUIZ_MODES.map(({ key: v, label, desc }) => (
                <button
                  key={v}
                  onClick={() => update({ quizMode: v })}
                  className={cn('flex flex-col items-start gap-0.5 rounded-md border px-4 py-3 text-left', quizModeOf(s) === v ? 'border-primary bg-secondary' : '')}
                >
                  <span className={cn('text-sm font-semibold', quizModeOf(s) === v ? 'text-secondary-foreground' : '')}>{label}</span>
                  <span className="text-xs text-muted-foreground">{desc}</span>
                </button>
              ))}
            </div>
          </Field>
          <Toggle icon={ImageIcon} label="그림으로 묻기" hint="빈칸 문장 카드에서 한글 뜻 대신 그림을 먼저 보여 줘요. 그림만 보고 떠올릴 수 있는 단어에만 나오고, 「한글 뜻 보기」를 누르면 뜻이 나와요. 뜻을 두 번 잇달아 열어 본 단어는 다시 한글 뜻으로 나와요. 카드 수와 복습 날짜는 그대로예요." on={!!s.pictureQuiz} onChange={(v) => update({ pictureQuiz: v })} />
          <Field
            icon={Tag}
            label="나머지 뜻 물어보기"
            hint="한 단어에 뜻이 여러 개여도 처음에는 대표 뜻 하나만 외워요. 목표 진도를 채우면 그때부터 나머지 뜻을 자주 쓰는 것부터 하나씩 물어요. 알면 그걸로 끝이고, 모르면 그 뜻만 묻는 카드가 내일부터 나와요. 드물게 쓰는 뜻은 묻지 않아요. 「지금부터」는 목표를 기다리지 않고 바로 물어요. 「끄기」는 묻지 않고, 물어서 생긴 카드도 쉬어요. 뜻 목록에서 직접 「+ 이 뜻도 외우기」를 누른 뜻은 늘 나와요."
          >
            <Choices
              value={senseModeOf(s)}
              onChange={(v) => update({ senseMode: v, posAsk: v !== 'off' })}
              options={[
                ['goal', '목표 뒤'],
                ['now', '지금부터'],
                ['off', '끄기'],
              ]}
            />
          </Field>
        </Group>
        <Group title="실험 중인 연습">
          <Toggle icon={Mic} label="사진 보고 말하기" hint="연습 탭에 입구가 생겨요. 그림과 사진을 보며 DET 말하기 답 틀을 듣고 따라 말해요. 마이크를 쓰고, 녹음은 저장하지 않아요." on={!!s.speakTrain} onChange={(v) => update({ speakTrain: v })} />
        </Group>
        <Group title="빈칸 쓰기">
          {quizModeOf(s) === 'card' && <Unused>{'문제 모양이 「카드만」인 동안에는 빈칸 카드가 나오지 않아요. 빈칸 문장 힌트, 빈칸 쓰기 시간, 위의 「그림으로 묻기」는 지금 쓰이지 않아요.'}</Unused>}
          <Field icon={Lightbulb} label="빈칸 문장 힌트" hint="「DET 형식」은 시험처럼 앞 글자 절반을 보여 줘요. 「글자 수」는 칸 수만 보여 주고, 「숨김」은 길이도 안 보여 줘서 가장 어려워요.">
            <div className="flex gap-2">
              {(['det', 'length', 'none'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => update({ clozeHint: m })}
                  className={cn('h-11 flex-1 rounded-md border text-sm font-semibold', (s.clozeHint ?? 'det') === m ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                >
                  {{ det: 'DET 형식', length: '글자 수', none: '숨김' }[m]}
                </button>
              ))}
            </div>
          </Field>
          <Field icon={Timer} label="빈칸 쓰기 시간" hint="DET처럼 20초 안에 써요. 천천히 하고 싶거나 손이 느리면 40초로 늘리거나 시간 제한을 꺼요. 꺼도 채점은 같아요.">
            <div className="flex gap-2">
              {(['normal', 'long', 'off'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => update({ spellTime: m })}
                  aria-pressed={(s.spellTime ?? 'normal') === m}
                  className={cn('h-11 flex-1 rounded-md border text-sm font-semibold', (s.spellTime ?? 'normal') === m ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                >
                  {{ normal: '20초 (DET)', long: '40초', off: '제한 없음' }[m]}
                </button>
              ))}
            </div>
          </Field>
          <Toggle icon={SpellCheck} label="틀린 철자 보기" hint="빈칸 문장, 듣고 쓰기에서 틀리면 내가 쓴 단어에서 정답과 다른 글자를 표시하고 무엇을 고칠지 알려 줘요. 예: theraphy, p 뒤의 h를 빼요" on={s.showSpellDiff !== false} onChange={(v) => update({ showSpellDiff: v })} />
        </Group>
        </>)}
        {sec === 'voice' && (<>
        {/* 12/19 사용자 결정(QA S6): 학습 「자동 ▾」 메뉴, 거르기 윗줄에만 있던 켜고 끄기를 설정에도 */}
        <Group title="듣기">
          <Toggle
            icon={AudioLines}
            label="카드 나올 때 발음 듣기"
            hint="복습, 거르기 카드가 나오면 단어 발음을 바로 들려줘요. 철자, 듣기 카드와 어휘량 재기에서는 답이 드러나서 안 나와요. 학습 화면 「자동」 메뉴에서도 바꿀 수 있어요."
            on={s.autoSpeak !== false}
            onChange={(v) => {
              setAutoSpeak(v)
              update({ autoSpeak: v })
            }}
          />
          <Field icon={FastForward} label={`발음 속도 ${s.speechRate.toFixed(1)}배`}>
            <Slider aria-label="발음 속도" min={0.6} max={1.2} step={0.1} value={s.speechRate} onChange={(e) => update({ speechRate: Number(e.target.value) })} />
          </Field>
          <Field icon={Volume2} label={`발음 크기 ${Math.round((s.voiceVolume ?? 1) * 100)}%`}>
            <Slider min={20} max={100} step={10} value={Math.round((s.voiceVolume ?? 1) * 100)} onChange={(e) => update({ voiceVolume: Number(e.target.value) / 100 })} aria-label="발음 크기" />
          </Field>
        </Group>
        <Group title="AI 발음">
          <Toggle icon={Sparkles} label="자연스러운 발음" hint="오픈소스 음성 모델(Kokoro)로 미리 만든, 사람 목소리 같은 미국식 발음이에요. 음성이 없는 단어, 문장이나 영국식을 고르면 아래 폰 음성으로 읽어요." on={s.naturalVoice !== false} onChange={(v) => update({ naturalVoice: v })} />
          {s.naturalVoice !== false && (
            <Field icon={Mic} label="발음 목소리" hint="자연스러운 발음을 어떤 목소리로 들을지 골라요. 번갈아(기본)는 같은 단어도 들을 때마다 여자, 남자 목소리가 바뀌어요. 여러 목소리로 들어야 시험에서 처음 듣는 목소리도 잘 알아들어요. 아직 그 목소리가 없는 글은 다른 목소리로 읽어요.">
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['female', '여자'],
                    ['male', '남자'],
                    ['mix', '번갈아'],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    onClick={() => update({ voiceGender: v })}
                    className={cn('min-h-11 rounded-md border px-1 py-1 text-sm leading-tight font-semibold text-balance', (s.voiceGender ?? 'mix') === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </Field>
          )}
          {s.naturalVoice !== false && packSupported() && (
            <Field icon={Download} label="발음 음성 받아 두기" hint="자연스러운 발음 파일은 앱에 들어 있지 않아요(앱이 가벼워져 업데이트가 빨라요). 한 번 받아 두면 인터넷이 없어도 들려줘요. 받기 전에는 인터넷으로 그때그때 받아 들려줘요.">
              <AudioPackField />
            </Field>
          )}
        </Group>
        <Group title="폰 음성">
          <Field icon={Mic} label="폰 음성 고르기" hint="폰에 있는 영어 음성을 자연스러운 것부터 보여 줘요. 「자동」은 가장 자연스러운 음성을 골라요.">
            <VoicePicker value={s.voiceName} rate={s.speechRate} onChange={(v) => update({ voiceName: v })} />
          </Field>
          <Field icon={Globe} label="폰 음성 억양" hint="「자동」으로 고를 때 이 억양의 음성을 먼저 찾아요. 음성을 직접 골랐으면 그 음성을 써요.">
            <Choices
              value={s.accent ?? 'us'}
              onChange={(v) => update({ accent: v })}
              options={[
                ['us', '미국식'],
                ['gb', '영국식'],
                ['any', '상관없음'],
              ]}
            />
          </Field>
        </Group>
        </>)}
        {sec === 'music' && (<>
        <Field icon={Music} label="틀기 방식" hint="공부할 때 잔잔한 곡을 틀어요(키위 게임용으로 만든 곡). 발음이 나올 땐 소리를 잠깐 줄이고(아래 「음악 크기 고정」을 켜면 안 줄여요), 앱을 내리면 멈춰요. 「소리 끄기」를 누르면 같이 꺼져요.">
          {/* 12/8: 시간대 자동 · 직접 고르기 · 끄기 (예전 「낮 곡」「밤 곡」 설정은 시간대 자동 칸에 불이 들어온다) */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['auto', '시간대 자동'],
                ['pick', '직접 고르기'],
                ['off', '끄기'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                onClick={async () => {
                  // 켜고 끈 때를 남겨 듣기 위젯의 음표 단추와 맞춘다 (12/7)
                  const at = Date.now()
                  const cur = s.bgm ?? 'auto'
                  // 처음 직접 고르기로 바꾸면 지금 켜 둔 곡에서 시작한다
                  const pick = v === 'pick' && !s.bgmPick?.length ? bgmAllIds().filter((id) => !(s.bgmSkip ?? []).includes(id)) : undefined
                  update({ bgm: v, bgmAt: at, ...(cur !== 'off' ? { bgmPrev: cur } : {}), ...(pick ? { bgmPick: pick } : {}) })
                  // 소리를 꺼 두었거나 라디오가 트는 중이면 바로 틀지 않는다 (12/24 QA T2)
                  const listening = !!(await playerState().catch(() => null))?.playing
                  bgmConfigure({ mode: v, volume: s.bgmVolume ?? 0.3, muted: !!s.muted || radioState().playing || listening, ...(pick ? { pick } : {}) })
                  void patchWidget({ bgmOn: v !== 'off', bgmAt: at })
                }}
                className={cn(
                  'min-h-11 rounded-md border px-1 py-1 text-sm leading-tight font-semibold text-balance',
                  (s.bgm === 'pick' ? 'pick' : s.bgm === 'off' ? 'off' : 'auto') === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {(s.bgm ?? 'auto') !== 'off' && (
            <p className="text-cap leading-5 text-muted-foreground">
              {lines(
                s.bgm === 'pick'
                  ? '「곡 고르기」에서 체크한 곡만 시간과 상관없이 섞어서 틀어요.'
                  : `지금은 ${moodAt() === 'day' ? '낮' : '밤'} 곡을 틀어요. 낮(6~21시)엔 낮 곡, 밤엔 밤 곡으로 저절로 바뀌어요.`,
              )}
            </p>
          )}
        </Field>
        {(s.bgm ?? 'auto') !== 'off' && (<>
        <Field icon={Volume2} label={`배경음악 크기 ${Math.round((s.bgmVolume ?? 0.3) * 100)}%`}>
          <Slider
            min={5}
            max={80}
            step={5}
            value={Math.round((s.bgmVolume ?? 0.3) * 100)}
            onChange={(e) => {
              const v = Number(e.target.value) / 100
              update({ bgmVolume: v })
              bgmConfigure({ volume: v })
            }}
            aria-label="배경음악 크기"
          />
        </Field>
        <Toggle
          icon={Volume2}
          label="음악 크기 고정"
          hint="켜면 발음이 나올 때도 음악을 줄이지 않고 늘 같은 크기로 틀어요. 끄면 발음이 나오는 동안만 잠깐 작아졌다가 다시 커져요. 듣기 모드도 같이 바뀌어요."
          on={!!s.bgmSteady}
          onChange={(v) => {
            update({ bgmSteady: v })
            bgmConfigure({ steady: v })
          }}
        />
        <Field icon={ListMusic} label="내 음악, 곡 고르기" hint="폰에 있는 음악 파일이나 zip을 넣고, 곡 목록에서 틀 곡을 골라요.">
          <BgmNow />
          <BgmPicker
            mode={s.bgm === 'pick' ? 'pick' : 'auto'}
            skip={s.bgmSkip ?? []}
            pick={s.bgmPick ?? []}
            onSkip={(skip) => {
              update({ bgmSkip: skip })
              bgmConfigure({ skip })
            }}
            onPick={(pick) => {
              update({ bgmPick: pick })
              bgmConfigure({ pick })
            }}
          />
        </Field>
        </>)}
        </>)}
        {sec === 'sound' && (<>
        <Group title="효과음, 진동">
          <Field icon={Music} label={`효과음 크기 ${Math.round((s.sfxVolume ?? 1) * 100)}%`}>
            <Slider
              min={0}
              max={100}
              step={10}
              value={Math.round((s.sfxVolume ?? 1) * 100)}
              onChange={(e) => update({ sfxVolume: Number(e.target.value) / 100 })}
              onPointerUp={(e) => {
                // 들어 보기만: 앱 전체 소리 끄기·배경음악은 건드리지 않는다 (12/24 QA T1: 손을 떼면 소리 끄기가 풀리고 라디오와 배경음악이 겹쳤다)
                setSfxVolume(Number(e.currentTarget.value) / 100)
                sfx.preview()
              }}
              aria-label="효과음 크기"
            />
          </Field>
          <Toggle icon={Vibrate} label="진동" hint="카드를 넘기거나 답을 확인할 때, 연달아 맞히거나 목표를 채웠을 때 짧게 떨려요." on={s.haptics !== false} onChange={(v) => update({ haptics: v })} />
        </Group>
        {/* 발음과 배경음악에도 걸리는 설정이라 효과음과 따로 묶는다 (12/23) */}
        <Group title="소리 켜고 끄기">
          {packSupported() && (
            <Toggle icon={Headphones} label="이어폰 없으면 소리 끄기" hint="공부를 시작할 때 이어폰(블루투스 포함)이 없으면 소리를 끄고 시작해요. 공부 중에 이어폰이 빠지면 끄고, 다시 연결하면 켜요. 소리가 꺼진 동안 듣기 카드는 다음 공부로 미뤄요." on={s.soundByHeadset !== false} onChange={(v) => update({ soundByHeadset: v })} />
          )}
          {/* 12/22: 저녁에 집에서는 이어폰 없이도 듣는다. 위 스위치를 켰을 때만 뜻이 있어 그때만 보인다 */}
          {packSupported() && s.soundByHeadset !== false && (
            <Toggle icon={Moon} label="저녁에는 소리 켜 두기" hint="고른 시각부터 새벽 5시까지는 이어폰이 없거나 빠져도 소리를 끄지 않아요. 듣기 카드도 그대로 나와요." on={!!s.eveningSound} onChange={(v) => update({ eveningSound: v })} />
          )}
          {packSupported() && s.soundByHeadset !== false && s.eveningSound && (
            <Field label="몇 시부터 켜 둘까요?">
              <div className="grid grid-cols-3 gap-2">
                {EVENING_HOURS.map((h) => {
                  const on = (s.eveningSoundFrom ?? EVENING_DEFAULT) === h
                  return (
                    <button
                      key={h}
                      aria-pressed={on}
                      onClick={() => update({ eveningSoundFrom: h })}
                      className={cn('min-h-12 rounded-md border px-1 py-1 text-sm font-semibold text-balance', on ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                    >
                      {`${h < 21 ? '저녁' : '밤'} ${h - 12}시`}
                    </button>
                  )
                })}
              </div>
            </Field>
          )}
          <Toggle icon={VolumeX} label="소리 끄고 시작하기" hint="효과음, 자동 발음, 배경음악을 끈 채로 시작해요. 학습 화면 위 스피커 단추로 언제든 켜고 끌 수 있어요. 화면 읽기(TalkBack)를 쓰면 켜 두세요. 발음 소리와 읽는 소리가 겹치지 않아요." on={!!s.muted} onChange={(v) => update({ muted: v })} />
        </Group>
        </>)}
        {sec === 'view' && (<>
        <Field icon={AppWindow} label="화면 모양" hint="iOS를 고르면 아래 메뉴, 위 제목 줄, 목록, 스위치, 확인 창이 아이폰 기본 앱처럼 바뀌어요. 애플의 화면 지침(HIG)에 맞춘 모양이에요. 누를 때 물결 대신 단추가 옅어지고, 아이폰에서는 폰의 글자 크기 설정도 따라요.">
          <Choices
            value={uiLook}
            onChange={(v) => {
              setUiLook(v)
              update({ uiLook: v })
            }}
            options={[
              ['duo', '기본'],
              ['ios', 'iOS'],
            ]}
          />
        </Field>
        <Field icon={Type} label="글꼴" hint="네모반듯체는 영어가 없어서 영어만 원래 글꼴로 나와요. 앱에 없는 글꼴은 파일을 받아서 넣으면 이 폰에서만 써요.">
          <FontPicker s={s} update={update} />
        </Field>
        {fontOf(s.font).key !== 'pretendard' && (
          <>
            <Field icon={LayoutGrid} label="글꼴을 쓸 곳" hint="앱 전체에 쓰거나, 쓸 곳만 여러 개 골라요.">
              <FontAreas s={s} update={update} />
            </Field>
            {fontOf(s.font).latin && <Toggle icon={Languages} label="영어 단어와 예문에도 쓰기" hint="끄면 영어는 글자가 잘 구분되는 원래 글꼴로 나와요." on={s.fontWord !== false} onChange={(v) => {
              applyFont({ ...s, fontWord: v })
              update({ fontWord: v })
            }} />}
          </>
        )}
        <Field icon={ALargeSmall} label="글자 크기" hint="이 앱의 글자만 줄이거나 키워요. 단추와 여백도 같이 바뀌어요. 폰 설정의 글자 크기와는 따로예요.">
          <div className="grid grid-cols-5 gap-2">
            {TEXT_SCALES.map((v) => (
              <button
                key={v}
                aria-pressed={(s.textScale ?? 100) === v}
                onClick={() => {
                  applyTextScale(v)
                  update({ textScale: v })
                }}
                className={cn('min-h-12 rounded-md border px-0.5 py-1 text-sm leading-tight font-semibold text-balance', (s.textScale ?? 100) === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {{ 90: '작게', 100: '보통', 115: '크게', 130: '더 크게', 150: '아주 크게' }[v]}
              </button>
            ))}
          </div>
          <p className="rounded-md bg-muted px-4 py-3 text-body leading-7">
            미리 보기: 오늘 새 단어 <b>20</b>개, 복습 <b>35</b>장 <span lang="en" className="font-word">abandon</span>
          </p>
        </Field>
        {uiLook === 'ios' ? (
          <p className="text-meta leading-5 text-muted-foreground">iOS 모양에서는 아래 메뉴의 이름표가 늘 보여요.</p>
        ) : (
          <Toggle
            icon={Tag}
            label="아래 메뉴 이름표"
            hint="떠 있는 아래 메뉴의 그림 밑에 「오늘, 연습, 듣기, 기록, 학습」 글자를 보여 줘요. 끄면 그림만 보이고 메뉴가 조금 낮아져요. 화면 읽기는 꺼도 이름을 읽어요."
            on={s.navLabels === true}
            onChange={(v) => {
              setNavLabels(v)
              update({ navLabels: v })
            }}
          />
        )}
        <LinkRow mark={<Timer className="size-6 text-primary" />} title="빈칸 쓰기 시간" sub="「퀴즈, 카드」에서 늘리거나 꺼요" onClick={() => go('quiz')} />
        <p className="text-meta leading-5 text-muted-foreground">움직임은 폰 접근성 설정의 「애니메이션 제거」를 따라요. 켜면 색종이, 캐릭터 움직임, 글자가 한 자씩 나오는 효과가 줄어요.</p>
        </>)}
        {sec === 'home' && (<>
        <Group title="보여 줄 것">
          <Field icon={CalendarDays} label="홈 맨 위" hint="홈 맨 위에 무엇을 보일지 골라요. 「방송과 미디어」와 「역사적 사건」은 몇 년 전 오늘 있었던 일을 사진, 영어 한 문장과 함께 보여 줘요. 누르면 이야기가 나와요. 「번갈아」는 홈에 올 때마다 둘 가운데 하나예요. 사진은 인터넷으로 받아요. 인터넷이 없으면 이모지가 대신 나와요.">
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['quote', '응원과 명언'],
                  ['media', '방송과 미디어'],
                  ['history', '역사적 사건'],
                  ['mix', '번갈아'],
                ] as const
              ).map(([v, label]) => (
                <LookChip key={v} on={(s.homeTop ?? 'quote') === v} onClick={() => update({ homeTop: v })} label={label}>
                  <HomeTopPreview v={v} />
                </LookChip>
              ))}
            </div>
          </Field>
          <Toggle icon={Trophy} label="홈에 내 어휘 위치 보이기" hint="끄면 홈에서 점수, 상위 %를 숨겨요. 공부나 거르기를 끝낸 화면에서는 점수가 얼마나 올랐는지 그대로 보여요." on={!s.hideRank} onChange={(v) => update({ hideRank: !v })} />
        </Group>
        <Group title="캐릭터 무대">
          <Field icon={CloudSun} label="무대 날씨" hint="홈 캐릭터 무대에 비, 눈, 바람을 보여 줘요. 「실시간」은 고른 도시의 지금 날씨예요(내 위치는 보내지 않아요). 「계절에 맞게」는 늘 계절 날씨예요: 겨울엔 눈, 여름엔 비, 봄, 가을엔 바람(2시간마다 조금씩 바뀌어요). 「직접 고르기」는 고른 날씨 그대로예요.">
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  ['live', '실시간'],
                  ['random', '계절에 맞게'],
                  ['pick', '직접 고르기'],
                  ['off', '끄기'],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  onClick={() => update({ weatherMode: v })}
                  className={cn('min-h-11 rounded-md border px-1 py-1 text-meta leading-tight font-semibold text-balance', (s.weatherMode ?? 'live') === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                >
                  {label}
                </button>
              ))}
            </div>
            {s.weatherMode === 'pick' && (
              <div className="flex gap-2">
                {(
                  [
                    ['snow', '❄️ 눈'],
                    ['rain', '🌧️ 비'],
                    ['wind', '🍃 바람'],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    onClick={() => update({ weatherPick: v })}
                    className={cn('h-11 flex-1 rounded-md border text-sm font-semibold', (s.weatherPick ?? 'snow') === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {(s.weatherMode ?? 'live') === 'live' && (
              <SelectField label="날씨 도시" cols={3} value={s.weatherCity ?? '서울'} onChange={(weatherCity) => update({ weatherCity })} options={Object.keys(CITIES).map((c) => ({ value: c, label: c }))} />
            )}
          </Field>
          {yearTree() && (
            <Field icon={TreePine} label="연말 트리" hint="1월 7일까지 홈 구석에 서요. 친구들이 장식을 달아요.">
              <div className="grid grid-cols-2 gap-1.5">
                <LookChip row on={s.yearTree !== false} onClick={() => update({ yearTree: undefined })} label="세우기">
                  <TreePreview tree year={yearTree() === 'newyear' ? new Date().getFullYear() : undefined} />
                </LookChip>
                <LookChip row on={s.yearTree === false} onClick={() => update({ yearTree: false })} label="안 세우기">
                  <TreePreview />
                </LookChip>
              </div>
            </Field>
          )}
          <LinkRow mark={<Smile className="size-6 text-primary" />} title="홈 친구 고르기" sub="「캐릭터」에서 친구와 옷을 골라요" onClick={() => go('chars')} />
        </Group>
        </>)}
        {sec === 'chars' && <CharSection s={s} update={update} />}
        {sec === 'phone' && (<>
        {remindersSupported() && (
          <Field icon={Bell} label="학습 알림" hint="평일은 출근길 8:50, 점심 11:30, 퇴근길 18:00에 알려요. 주말은 「주말」 칸의 시각에 한 번이에요. 그 시간대에 이미 했으면 건너뛰어요.">
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => {
                  const on = !s.reminderOn
                  update({ reminderOn: on })
                  // A15: 켤 때만 권한을 묻는다 (누른 그 자리에서. 홈에서는 한 번 거절한 뒤로 묻지 않는다)
                  if (on)
                    void askNotifyPermission()
                      .then((ok) => {
                        setPermOff(!ok)
                        // 방금 허용했으면 알림을 잡는다 (설정 저장 쪽은 권한을 묻지 않아 허용 전이면 건너뛴다)
                        if (ok) void rescheduleSlotReminders(s.reminderTime).catch(() => false)
                      })
                      .catch(() => {})
                }}
                className={cn('h-12 w-24 rounded-md border text-sm font-semibold', s.reminderOn ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {s.reminderOn ? '켜짐' : '꺼짐'}
              </button>
              {/* 글자를 키우면 시각 칸이 다음 줄로 (12/23) */}
              <div className="flex min-w-[12rem] flex-1 items-center gap-2">
                <span className="shrink-0 text-xs text-muted-foreground">주말</span>
                <TimeField label="주말 알림 시각" value={s.reminderTime} disabled={!s.reminderOn} onChange={(reminderTime) => update({ reminderTime })} />
              </div>
            </div>
            {s.reminderOn && permOff && (
              <p className="text-xs leading-5 text-danger">알림 권한이 없어서 알림이 오지 않아요. 「켜짐」을 껐다가 다시 켜거나, 폰 설정 → 애플리케이션 → 발목 잡히지마! → 알림에서 허용해 주세요.</p>
            )}
          </Field>
        )}
        {appIconSupported() && onWidgets && <LinkRow mark="📱" title="위젯 놓기" sub="단어 카드, 듣기, 연속 학습처럼 열네 가지를 바로 놓아요" onClick={onWidgets} />}
        {appIconSupported() && (
          <Field icon={Sparkles} label="앱 아이콘" hint="폰 홈 화면에 놓이는 아이콘을 바꿔요. 바꾼 뒤 아이콘이 사라지면 앱 목록에서 다시 꺼내 놓으세요.">
            <AppIconPicker s={s} update={update} />
          </Field>
        )}
        {!phoneOk() && <p className="text-meta leading-5 text-muted-foreground">학습 알림, 위젯, 앱 아이콘은 안드로이드 앱에서만 바꿀 수 있어요.</p>}
        </>)}
        {sec === 'data' && (<>
        <Field icon={ShieldCheck} label="학습 기록 백업" hint="기록은 이 기기에만 남아요.">
          {/* 되돌린 설정을 바로 적용한다 (Duet X7: 글자 크기·소리·알림이 앱을 다시 켤 때까지 옛 값이었다) */}
          <BackupPanel
            onRestored={async () => {
              forgetCoachCache()
              reminderKey = null // 되돌린 기록으로 알림도 다시 잡는다
              setS(await persist({}))
            }}
          />
        </Field>
        {/* 12/22: 자꾸 틀리는 단어를 Claude 에게 물어 받은 답을 넣는 곳 (묻는 단추는 오답노트, lib/aiNotes.ts) */}
        <Field icon={Lightbulb} label="Claude에게 받은 외우는 법" hint="오답노트 맨 아래 「Claude에게 외우는 법 묻기」로 물어보고, 받은 답을 여기나 오답노트에서 붙여 넣으면 그 단어 카드 뒷면에 나와요.">
          <AiNotesButton />
        </Field>
        <Field icon={RotateCcw} label="학습 기록 되돌리기" hint="고른 기간에 한 공부를 없던 일로 해요. 그때 처음 배운 단어는 다시 새 단어가 되고, 전부터 배우던 단어는 남은 기록으로 복습 날짜를 다시 계산해요.">
          <ResetPanel />
        </Field>
        </>)}
        {sec === 'about' && (<>
        {onTour && <LinkRow mark={<Emoji name="light-bulb" className="size-9" />} title="앱 둘러보기" sub="무엇을 할 수 있는지, 새로 생긴 건 뭔지 모았어요" onClick={onTour} />}
        {onGuide && <LinkRow mark={<Emoji name="brain" className="size-9" />} title="학습 알고리즘 알아보기" sub="언제 어떤 카드가 나오는지 쉽게 풀었어요" onClick={onGuide} />}
        <Field icon={Info} label="버전 정보">
          <VersionField />
        </Field>
        {accessSupported() && (
          <Field icon={ShieldCheck} label="내 GitHub 토큰으로 받기" hint="저장소를 비공개로 바꾸면 업데이트, 라디오, 발음 음성을 받을 때 토큰이 필요해요. 토큰은 이 폰에만 잠가 두고 백업 파일에는 넣지 않아요.">
            <PrivateAccessField />
          </Field>
        )}
        </>)}
      </div>
      </HelpOn.Provider>
    </div>
  )
}

/** 설정 첫 화면 (12/9): 공부 · 소리 · 꾸미기 · 앱 네 묶음, 갈래마다 지금 설정을 한 줄로 */
function SettingsMenu({ s, onOpen }: { s: Settings; onOpen: (x: Sec) => void }) {
  const ios = useUiLook() === 'ios'
  const INPUT = { swipe: '스와이프', buttons: '버튼', both: '버튼+스와이프', slider: '슬라이더' } as const
  const VOICE = { female: '여자', male: '남자', mix: '번갈아' } as const
  const REVIEW = { normal: '복습 일반', reviewFirst: '복습 위주', custom: `복습 ${Math.round((s.reviewRatio ?? 0.6) * 100)}%`, reviewOnly: '복습만' } as const
  const HINT = { det: 'DET 형식', length: '글자 수', none: '숨김' } as const
  const HOME_TOP = { quote: '응원과 명언', media: '방송과 미디어', history: '역사적 사건', mix: '번갈아' } as const
  const WEATHER = { live: '실시간 날씨', random: '계절 날씨', pick: '고른 날씨', off: '날씨 끔' } as const
  const [, setTick] = useState(0)
  useEffect(() => {
    void myMusicReady().then(() => setTick((n) => n + 1))
  }, [])
  const mine = listMyMusic().length
  const party = s.party?.length ? s.party : groupParty(partyList(s))
  const line: Record<Sec, string> = {
    goal: `시험 ${parseDay(s.examDate) ? dayText(s.examDate, true) : '날짜 없음'}, 목표 ${s.targetScore}점, ${s.goalLevels.join(', ')}`,
    daily: `새 단어 ${s.dailyNewMode === 'auto' ? '자동' : `${s.dailyNew}개`}, ${REVIEW[s.reviewMode ?? 'normal']}`,
    quiz: `${INPUT[s.inputStyle]}, 문제 ${QUIZ_MODES.find((m) => m.key === quizModeOf(s))?.label}, ${s.pictureQuiz ? '그림으로 묻기' : `힌트 ${HINT[s.clozeHint ?? 'det']}`}`,
    voice: `${s.naturalVoice === false ? '폰 음성' : `AI ${VOICE[s.voiceGender ?? 'mix']} 목소리`}, ${s.speechRate.toFixed(1)}배${s.autoSpeak === false ? ', 카드 발음 끔' : ''}`,
    music: `${(s.bgm ?? 'auto') === 'off' ? '끔' : s.bgm === 'pick' ? '고른 곡' : '시간대 자동'}${mine ? `, 내 음악 ${mine}곡` : ''}${s.bgmSteady ? ', 크기 고정' : ''}`,
    sound: `${s.muted ? '소리 끄고 시작, ' : ''}효과음 ${Math.round((s.sfxVolume ?? 1) * 100)}%, 진동 ${s.haptics !== false ? '켬' : '끔'}${packSupported() && s.soundByHeadset !== false ? ', 이어폰 없으면 끔' : ''}`,
    view: `${ios ? 'iOS 모양, ' : ''}${fontOf(s.font).name}, 글자 ${s.textScale ?? 100}%${!ios && s.navLabels === true ? ', 메뉴 이름 켬' : ''}`,
    home: `맨 위 ${HOME_TOP[s.homeTop ?? 'quote']}, ${WEATHER[s.weatherMode ?? 'live']}`,
    chars: `${party.map((p) => `${CHARACTER_NAME[p.kind]} ${p.n}`).join(', ')}${s.buddyPos === 'off' ? ', 학습 친구 끔' : ''}`,
    phone: `알림 ${s.reminderOn ? '켬' : '끔'}, ${APP_ICONS.find((x) => x.id === (s.appIcon ?? 'kiwi1'))?.label} 아이콘`,
    lab: (() => {
      const on = LAB_ITEMS.filter((x) => s.lab?.[x.key])
      return on.length === LAB_ITEMS.length ? '모두 켬, 공부를 게임처럼' : on.length ? `${LAB_ITEMS.length}개 중 ${on.length}개 켬` : '꺼짐, 공부를 게임처럼'
    })(),
    data: '백업, 되돌리기, 외우는 법 넣기',
    about: `${BUILD ? `v0.1.${BUILD}` : '웹판'}, 앱 둘러보기, 학습 알고리즘`,
  }
  return (
    <div className="flex flex-col gap-4">
      {MENU_GROUPS.map((g) => (
        <section key={g} className="flex flex-col gap-2">
          <h3 data-slot="rows-title" className="px-1 text-cap font-semibold text-muted-foreground">{g}</h3>
          <div data-slot="rows" data-joined="" className="overflow-hidden rounded-lg border bg-card">
            {SECTIONS.filter((x) => x.group === g && (x.key !== 'phone' || phoneOk())).map(({ key, title, icon: Icon }, i) => (
              <button key={key} data-slot="row" onClick={() => onOpen(key)} className={cn('flex w-full items-center gap-3 px-4 py-3 text-left active:bg-muted', i > 0 && 'border-t')}>
                <Icon data-slot="row-icon" className="size-6 shrink-0 text-primary" aria-hidden />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span data-slot="row-title" className="text-body font-semibold">{title}</span>
                  {/* 큰 글자에서는 한 줄에 다 안 들어간다: 자르지 않고 두 줄까지 내려 쓴다 (12/24 QA) */}
                  <span className="line-clamp-2 text-meta break-keep text-muted-foreground">{line[key]}</span>
                </span>
                <ChevronRight data-slot="chevron" className="size-5 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        </section>
      ))}
      <p className="px-1 text-cap text-muted-foreground">바꾸면 바로 저장돼요.</p>
    </div>
  )
}

/** 갈래 안 작은 묶음 (12/9): 제목 한 줄, 두 번째 묶음부터 위에 구분선 */
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section data-slot="group" className="flex flex-col gap-6 border-t pt-6 first:border-t-0 first:pt-0">
      <h3 data-slot="group-title" className="-mb-3 text-cap font-semibold text-muted-foreground">{title}</h3>
      {children}
    </section>
  )
}

/** 캐릭터 갈래의 탭 (12/23): 「홈, 캐릭터」 한 쪽에 단추가 166개라 셋으로 나눔 */
const CHAR_TABS = [
  ['friends', '친구'],
  ['clawd', '클라드'],
  ['plant', '화분이'],
] as const
type CharTab = (typeof CHAR_TABS)[number][0]

/** 앱 아이콘 24종을 클라드, 키위, 글자 탭으로 나눠 고른다. 지금 쓰는 아이콘이 있는 탭부터 연다 (12/23) */
function AppIconPicker({ s, update }: { s: Settings; update: (p: Partial<Settings>) => void }) {
  const cur = APP_ICONS.find((x) => x.id === s.appIcon) ?? APP_ICONS.find((x) => x.id === 'kiwi1')!
  const [group, setGroup] = useState<string>(cur.group)
  const taps = useRef(0)
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="아이콘 갈래" className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
        {APP_ICON_GROUPS.map((g) => (
          <button
            key={g.id}
            aria-pressed={group === g.id}
            onClick={() => setGroup(g.id)}
            className={cn('min-h-11 rounded-inner px-1 text-sm font-semibold transition-colors', group === g.id ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground')}
          >
            {g.label} <span className="text-cap font-normal tabular-nums">{APP_ICONS.filter((x) => x.group === g.id).length}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {APP_ICONS.filter((x) => x.group === group).map((ic) => {
          const on = cur.id === ic.id
          return (
            <button
              key={ic.id}
              onClick={async () => {
                // 고른 아이콘을 다시 눌러도 폰에 다시 건다 (홈 화면 아이콘이 설정과 어긋났을 때 바로잡기, X7)
                const my = ++taps.current
                const before = cur.id
                update({ appIcon: ic.id })
                // 아이콘을 바꾸면 폰이 앱을 닫기도 한다 → 고른 것을 먼저 저장하고 바꾼다. 못 바꿨으면 되돌린다
                // (12/24 QA N2: 0.4초 뒤 저장 전에 앱이 닫히면 설정은 옛 아이콘, 홈 화면은 새 아이콘으로 어긋났다)
                await persist({ appIcon: ic.id }).catch(() => undefined)
                // 빨리 둘을 눌렀으면 마지막 누름만 되돌릴 수 있다
                if (!(await setAppIcon(ic.id)) && appIconSupported() && my === taps.current && before !== ic.id) {
                  update({ appIcon: before })
                  await persist({ appIcon: before }).catch(() => undefined)
                }
              }}
              className={cn('flex flex-col items-center gap-1 rounded-md border p-2', on ? 'border-primary bg-secondary' : '')}
              aria-pressed={on}
            >
              <img src={`${import.meta.env.BASE_URL}icons/${ic.id}.webp`} alt="" className="size-14 rounded-thumb-sm" />
              <span className={cn('text-cap leading-tight', on ? 'font-semibold text-secondary-foreground' : 'text-muted-foreground')}>{ic.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function CharSection({ s, update }: { s: Settings; update: (p: Partial<Settings>) => void }) {
  const [tab, setTab] = useState<CharTab>('friends')
  const skin = s.clawdSkin
  const depth = !!s.charDepth
  return (
    <>
      {/* 윗줄은 상태 표시줄만큼 더 높다: 그만큼 내려서 붙인다 (12/24 QA) */}
      <div role="group" aria-label="캐릭터 갈래" className="sticky top-[calc(env(safe-area-inset-top)+3.5rem)] z-10 grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
        {CHAR_TABS.map(([t, label]) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              setTab(t)
              window.scrollTo(0, 0)
            }}
            className={cn('min-h-11 rounded-inner px-1 text-sm font-semibold transition-colors', tab === t ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground')}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'friends' && (
      <div className="flex flex-col gap-6">
        <Group title="홈">
          <Field icon={Sparkles} label="홈 친구" hint="홈, 학습 화면에서 노는 친구를 직접 골라요. 캐릭터마다 − + 로 마릿수를 정하고, 같은 친구를 여러 마리 넣어도 돼요. 화분이는 공부한 날과 외운 단어만큼 가지부터 자라는 화분이에요: 7일 동안 안 오면 씨앗으로 돌아가지만, 씨앗이 된 뒤 3일 안에 다시 시작하면 예전 크기까지 3배 빨리 자라요. 위젯엔 아직 키위, 클라드만 나와요(듣기 위젯은 버섯이도).">
            <PartyField s={s} update={update} />
          </Field>
        </Group>
        <Group title="학습 화면">
          <Field icon={Smile} label="학습 친구" hint="퀴즈를 풀 때 캐릭터가 나와서 응원해요. 맞히면 폴짝, 틀리면 깜짝 놀라요.">
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  ['top', '위 가운데'],
                  ['right', '오른쪽 위'],
                  ['left', '왼쪽 아래'],
                  ['off', '끄기'],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  onClick={() => update({ buddyPos: v })}
                  className={cn('min-h-11 rounded-md border px-1 py-1 text-meta leading-tight font-semibold text-balance', (s.buddyPos ?? 'top') === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                >
                  {label}
                </button>
              ))}
            </div>
            {(s.buddyPos ?? 'top') !== 'off' && (
              <div className="flex gap-2">
                {(
                  [
                    ['always', '늘 보이기'],
                    ['react', '반응할 때만'],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    onClick={() => update({ buddyShow: v })}
                    className={cn('h-11 flex-1 rounded-md border text-sm font-semibold', (s.buddyShow ?? 'always') === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </Field>
        </Group>
        <Group title="그리는 방식">
          <Field icon={Layers} label="모습" hint="클라드와 친구들, 화분이에 같이 써요. 입체는 옆면이 보여요.">
            <div className="grid grid-cols-2 gap-1.5">
              <LookChip row on={!depth} onClick={() => update({ charDepth: false })} label="평면">
                <ClawdPreview skin={skin} />
              </LookChip>
              <LookChip row on={depth} onClick={() => update({ charDepth: true })} label="입체">
                <ClawdPreview skin={skin} depth />
              </LookChip>
            </div>
          </Field>
          <Field icon={Sparkles} label="움직임 그림" hint="촘촘하게를 고르면 친구들의 몸짓과 답을 맞힐 때 뜨는 화면 효과에 사이 장면이 더해져요. 스케이트나 편지처럼 장면이 긴 몸짓도 나와요. 폰이 버벅이면 단순하게로 바꿔요. 도파민 모드의 연출은 도파민 모드의 「움직임」에서 따로 골라요.">
            <div className="grid grid-cols-2 gap-1.5">
              <LookChip row on={s.fineMoves !== false} onClick={() => update({ fineMoves: undefined })} label="촘촘하게">
                <MovePreview fine skin={skin} />
              </LookChip>
              <LookChip row on={s.fineMoves === false} onClick={() => update({ fineMoves: false })} label="단순하게">
                <MovePreview fine={false} skin={skin} />
              </LookChip>
            </div>
          </Field>
        </Group>
      </div>
      )}
      {tab !== 'friends' && <LooksField key={tab} part={tab} s={s} update={update} />}
    </>
  )
}

/** 다른 갈래나 화면으로 가는 줄 (12/23) */
function LinkRow({ mark, title, sub, onClick }: { mark: React.ReactNode; title: string; sub: string; onClick: () => void }) {
  return (
    <button data-slot="row" onClick={onClick} className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3 text-left active:scale-[0.99]">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center text-[1.75rem] leading-none">{mark}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span data-slot="row-title" className="text-body font-semibold">{title}</span>
        <span className="text-meta text-muted-foreground">{sub}</span>
      </span>
      <ChevronRight data-slot="chevron" className="size-5 shrink-0 text-muted-foreground" />
    </button>
  )
}

const KINDS = CHARACTERS.filter((k): k is CharKind => k !== 'both')

function groupParty(list: CharKind[]): PartyItem[] {
  const out: PartyItem[] = []
  for (const k of list) {
    const p = out.find((x) => x.kind === k)
    if (p) p.n++
    else out.push({ kind: k, n: 1 })
  }
  return out
}

/** 고르기 화면의 갈래 (12/23): 친구가 스물이 넘어 한 번에 한 갈래만 편다. 새 친구는 정의에 적힌 group 으로 저절로 들어간다 */
const groupOf = (k: CharKind): FriendGroup => FRIENDS[k as FriendKind]?.group ?? 'basic'
/** 우리 동네 친구가 사는 곳 (감귤 → 제주) */
const placeOf = (k: CharKind) => FRIENDS[k as FriendKind]?.place
const GROUPS = (Object.keys(GROUP_NAME) as FriendGroup[]).filter((g) => KINDS.some((k) => groupOf(k) === g))

/** 홈 친구 고르기: 캐릭터마다 − 숫자 +, 맨 처음 넣은 친구가 대표 (위젯·학습 친구·글 속 이름) */
/** 홈 맨 위 고르기 단추의 그림: 명언은 글 두 줄, 나머지는 실제 틀 */
function HomeTopPreview({ v }: { v: HomeTop }) {
  return (
    // 둘을 나란히 두는 「번갈아」는 조금 겹친다: 글자를 키우면 칸이 좁아져 그림이 테두리에 닿았다. 도트 그림이라 크기로는 못 줄인다 (12/27)
    <span aria-hidden className={cn('flex h-16 items-center justify-center', v === 'mix' ? '-space-x-2' : 'gap-1.5')}>
      {v === 'quote' ? (
        <span className="flex w-24 flex-col items-center gap-1.5">
          <span className="h-1.5 w-20 rounded-full bg-foreground/70" />
          <span className="h-1 w-24 rounded-full bg-foreground/30" />
          <span className="h-1 w-12 rounded-full bg-primary/70" />
        </span>
      ) : (
        <>
          {v !== 'history' && <TodayThumb kind="media" />}
          {v !== 'media' && <TodayThumb kind="history" />}
        </>
      )}
    </span>
  )
}

/** 꾸미기 (12/8): 클라드 모자 등 · 화분이 화분 색·꽃 색·계절 (components/looks.ts 가 규칙). 12/22: 버튼마다 고르면 어떻게 보이는지 그림 (LookPreview.tsx) */
function LooksField({ part, s, update }: { part: 'clawd' | 'plant'; s: Settings; update: (p: Partial<Settings>) => void }) {
  const outfit = s.clawdOutfit ?? 'auto'
  const goal = s.streakGoal ?? 30
  const [why, setWhy] = useState(outfitWhy())
  useEffect(() => {
    // 설정은 0.4초 뒤에 저장되니 그 뒤에 다시 읽는다
    const id = window.setTimeout(() => void refreshLooks().then((l) => setWhy(l.outfit ? `${CLAWD_OUTFIT_NAME[l.outfit]}${l.why ? ` (${l.why})` : ''}` : '없음')), 600)
    return () => window.clearTimeout(id)
  }, [s.clawdOutfit, s.streakGoal, s.clawdSkin, s.charDepth, s.plantPot, s.plantFlower, s.plantSeason, s.plantKind, s.plantShape, s.plantGlaze, s.plantDeco, s.yearTree, s.fineMoves])
  const month = new Date().getMonth() + 1
  const skin = s.clawdSkin
  const depth = !!s.charDepth
  /** 지금 화분이 차림. 버튼 그림은 여기서 그 버튼 하나만 바꾼 모습 (장식은 화분을 가리니 뺀다) */
  const look: PlantLook = {
    pot: s.plantPot ?? 'terra',
    flower: s.plantFlower ?? 'pink',
    season: (s.plantSeason ?? 'auto') === 'auto' ? seasonOf() : 'none',
    kind: s.plantKind ?? 'round',
    shape: s.plantShape ?? 'classic',
    glaze: s.plantGlaze ?? 'plain',
    depth,
  }
  return (
    <div className="flex flex-col gap-6">
      <KiwiStage party={[part]} height={96} className="rounded-md bg-muted/40" />
      {part === 'clawd' ? (
        <>
          <Field label="옷과 소품" hint="「자동」이면 공부한 만큼 보상으로 바뀌어요.">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-1.5">
            {(['auto', 'none', ...(Object.keys(CLAWD_OUTFIT_NAME) as ClawdOutfit[])] as const).map((o) => (
              <LookChip key={o} on={outfit === o} onClick={() => update({ clawdOutfit: o })} label={o === 'auto' ? '자동' : o === 'none' ? '안 함' : CLAWD_OUTFIT_NAME[o].replace('동그란 ', '').replace('방울 ', '')}>
                <ClawdPreview outfit={o === 'none' ? undefined : o === 'auto' ? autoOutfit({ streak: 0, goal: 1, doneToday: false, month }).outfit : o} skin={skin} depth={depth} tall />
              </LookChip>
            ))}
          </div>
          {outfit === 'auto' && (
            <span className="text-cap leading-5 text-muted-foreground">
              {lines(`연속 학습 ${goal}일 달성 → 왕관\n오늘 목표 채움 → 학사모\n그 밖엔 계절: 12월 산타 모자, 1~2월 비니, 3~4월 새싹, 5월 꽃 화관, 6~8월 밀짚모자, 10월 마법사 모자, 11월 목도리\n지금: ${why || '…'}`)}
            </span>
          )}
          </Field>
          <Field label="색과 무늬">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-1.5">
            {(Object.keys(CLAWD_SKIN_NAME) as ClawdSkin[]).map((k) => (
              <LookChip key={k} on={(skin ?? 'classic') === k} onClick={() => update({ clawdSkin: k })} label={CLAWD_SKIN_NAME[k].replace('기본 ', '')}>
                <ClawdPreview skin={k} depth={depth} />
              </LookChip>
            ))}
          </div>
          </Field>
        </>
      ) : (
        <>
          <XmasPlant s={s} update={update} />
          <Field label="나무" hint="첫 가지가 날 때부터 달라져요.">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-1.5">
            {(Object.keys(PLANT_KIND_NAME) as PlantKind[]).map((k) => (
              <LookChip key={k} on={look.kind === k} onClick={() => update({ plantKind: k })} label={PLANT_KIND_NAME[k]}>
                <PlantPreview look={{ ...look, kind: k }} />
              </LookChip>
            ))}
          </div>
          </Field>
          <Field label="화분 모양">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-1.5">
            {(Object.keys(POT_SHAPE_NAME) as PotShape[]).map((k) => (
              <LookChip key={k} on={look.shape === k} onClick={() => update({ plantShape: k })} label={POT_SHAPE_NAME[k].replace(' 화분', '')}>
                <PlantPreview look={{ ...look, shape: k }} stage={1} crop="pot" />
              </LookChip>
            ))}
          </div>
          </Field>
          <Field label="화분 색">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-1.5">
            {(Object.keys(PLANT_POT_NAME) as PlantPot[]).map((p) => (
              <LookChip key={p} on={look.pot === p} onClick={() => update({ plantPot: p })} label={PLANT_POT_NAME[p].replace(' 줄무늬', '')}>
                <PlantPreview look={{ ...look, pot: p }} stage={1} crop="pot" />
              </LookChip>
            ))}
          </div>
          </Field>
          <Field label="유약 무늬">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-1.5">
            {(Object.keys(POT_GLAZE_NAME) as PotGlaze[]).map((k) => (
              <LookChip key={k} on={look.glaze === k} onClick={() => update({ plantGlaze: k })} label={POT_GLAZE_NAME[k].replace('흘러내린 유약', '흘러내림')}>
                <PlantPreview look={{ ...look, glaze: k }} stage={1} crop="pot" />
              </LookChip>
            ))}
          </div>
          </Field>
          <Field label="장식">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-1.5">
            {(['auto', 'none', ...(Object.keys(PLANT_DECO_NAME) as PlantDeco[])] as const).map((k) => (
              <LookChip key={k} on={(s.plantDeco ?? 'auto') === k} onClick={() => update({ plantDeco: k })} label={k === 'auto' ? '달마다' : k === 'none' ? '안 함' : PLANT_DECO_NAME[k].replace('화분 ', '')}>
                <DecoPreview look={look} deco={k === 'auto' ? autoDeco(month) : k === 'none' ? [] : [k]} />
              </LookChip>
            ))}
          </div>
          </Field>
          <Field label="꽃 색" hint="꽃 핀 나무가 되면 보여요.">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-1.5">
            {(Object.keys(PLANT_FLOWER_NAME) as PlantFlower[]).map((p) => (
              <LookChip key={p} on={look.flower === p} onClick={() => update({ plantFlower: p })} label={PLANT_FLOWER_NAME[p]}>
                {/* 꽃 색은 꽃이 잘 보이는 둥근 나무로 (전나무나 트리에선 색이 안 드러난다) */}
                <PlantPreview look={{ flower: p, depth }} crop="top" />
              </LookChip>
            ))}
          </div>
          </Field>
          <Field label="계절">
          <div className="grid grid-cols-2 gap-1.5">
            <LookChip row on={(s.plantSeason ?? 'auto') === 'auto'} onClick={() => update({ plantSeason: 'auto' })} label={`달마다 (지금 ${PLANT_SEASON_NAME[seasonOf()]})`}>
              <PlantPreview look={{ ...look, season: seasonOf() }} />
            </LookChip>
            <LookChip row on={s.plantSeason === 'none'} onClick={() => update({ plantSeason: 'none' })} label="늘 초록">
              <PlantPreview look={{ ...look, season: 'none' }} />
            </LookChip>
          </div>
          </Field>
        </>
      )}
    </div>
  )
}

const XMAS_KEY = 'duo-xmas-before'
type PlantPick = Pick<Settings, 'plantKind' | 'plantShape' | 'plantPot' | 'plantGlaze' | 'plantDeco'>
const XMAS_SET = { plantKind: 'xmas', plantShape: 'gift', plantPot: 'red', plantGlaze: 'plain' } satisfies PlantPick

/** 크리스마스 세트 (12/22): 한 번 누르면 트리, 선물 상자 화분, 장식까지. 다시 누르면 입기 전 차림으로 (기기에 적어 둔다) */
function XmasPlant({ s, update }: { s: Settings; update: (p: Partial<Settings>) => void }) {
  const on = s.plantKind === XMAS_SET.plantKind && s.plantShape === XMAS_SET.plantShape && s.plantPot === XMAS_SET.plantPot
  const december = new Date().getMonth() === 11
  const wear = () => {
    const before: PlantPick = { plantKind: s.plantKind ?? 'round', plantShape: s.plantShape ?? 'classic', plantPot: s.plantPot ?? 'terra', plantGlaze: s.plantGlaze ?? 'plain', plantDeco: s.plantDeco ?? 'auto' }
    // 크리스마스 차림에서 화분 색만 바꿨다 다시 입히면 처음 적어 둔 차림을 지킨다 (12/24 QA M13: 크리스마스 차림을 「전 차림」으로 덮어써 벗을 수 없었다)
    const already = s.plantKind === XMAS_SET.plantKind && s.plantShape === XMAS_SET.plantShape
    if (!already || !localStorage.getItem(XMAS_KEY)) localStorage.setItem(XMAS_KEY, JSON.stringify(before))
    // 12월의 「달마다」 장식은 전구, 별, 선물 더미가 다 나온다. 다른 달엔 선물 더미만
    update({ ...XMAS_SET, plantDeco: december ? 'auto' : 'gifts' })
  }
  const back = () => {
    let before: PlantPick = { plantKind: 'round', plantShape: 'classic', plantPot: 'terra', plantGlaze: 'plain', plantDeco: 'auto' }
    try {
      before = { ...before, ...(JSON.parse(localStorage.getItem(XMAS_KEY) ?? '{}') as PlantPick) }
    } catch {
      // 적어 둔 게 깨졌으면 기본 차림으로
    }
    update(before)
  }
  return (
    <LookChip row on={on} onClick={on ? back : wear} label={on ? '크리스마스 차림 벗기 (전 차림으로)' : '화분이 크리스마스 차림 입히기'}>
      <PlantPreview look={{ kind: 'xmas', shape: 'gift', pot: 'red', season: 'winter', deco: ['lights', 'star', 'gifts'] }} />
    </LookChip>
  )
}

function PartyField({ s, update }: { s: Settings; update: (p: Partial<Settings>) => void }) {
  const items = s.party?.length ? s.party : groupParty(partyList(s))
  const total = items.reduce((a, p) => a + p.n, 0)
  const [group, setGroup] = useState<FriendGroup>(() => groupOf(items[0]?.kind ?? 'clawd'))
  const set = (kind: CharKind, n: number) => {
    let next = items.some((p) => p.kind === kind) ? items.map((p) => (p.kind === kind ? { ...p, n } : p)) : [...items, { kind, n }]
    next = next.filter((p) => p.n > 0)
    if (!next.length) return
    cacheParty(partyList({ party: next }))
    cacheCharacter(next[0].kind)
    update({ party: next, character: next[0].kind, friends: undefined })
  }
  return (
    <>
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="친구 갈래">
        {GROUPS.map((g) => {
          const here = items.reduce((a, p) => a + (groupOf(p.kind) === g ? p.n : 0), 0)
          const face = KINDS.find((k) => groupOf(k) === g)!
          return (
            <button
              key={g}
              aria-pressed={group === g}
              onClick={() => setGroup(g)}
              className={cn('flex min-h-11 items-center gap-[6px] rounded-md border px-[8px] py-1 text-left text-meta font-semibold', group === g ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
            >
              <CharThumb kind={face} />
              <span className="min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]">{GROUP_NAME[g]}</span>
              {here > 0 && <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-cap text-primary tabular-nums" aria-label={`${here}마리 골랐어요`}>{here}</span>}
            </button>
          )
        })}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {KINDS.filter((k) => groupOf(k) === group).map((kind) => {
          const n = items.find((p) => p.kind === kind)?.n ?? 0
          const max = kind === 'plant' ? 1 : PARTY_MAX
          return (
            <div key={kind} className={cn('flex flex-col gap-1.5 rounded-lg border p-2', n ? 'border-primary/60 bg-secondary/40' : '')}>
              <span className="flex flex-wrap items-center gap-x-2">
                <CharThumb kind={kind} />
                <span className="text-note font-semibold">{CHARACTER_NAME[kind]}{CHARACTER_EN[kind] && <span className="ml-1 font-medium text-muted-foreground" lang="en">{CHARACTER_EN[kind]}</span>}{placeOf(kind) && <span className="ml-1 text-cap font-medium text-muted-foreground">{placeOf(kind)}</span>}</span>
                {items[0]?.kind === kind && <span className="ml-auto rounded-full bg-primary/15 px-1.5 py-0.5 text-cap font-semibold text-primary">대표</span>}
              </span>
              <span className="flex items-center justify-between">
              <button className="size-11 rounded-md border text-base font-bold disabled:opacity-30" aria-label={`${CHARACTER_NAME[kind]} 빼기`} disabled={n === 0 || total <= 1} onClick={() => set(kind, n - 1)}>
                −
              </button>
              <span className="text-center text-body font-semibold tabular-nums">{n}마리</span>
              <button className="size-11 rounded-md border text-base font-bold disabled:opacity-30" aria-label={`${CHARACTER_NAME[kind]} 더하기`} disabled={n >= max || total >= PARTY_MAX} onClick={() => set(kind, n + 1)}>
                +
              </button>
              </span>
            </div>
          )
        })}
      </div>
      <KiwiStage party={partyList({ party: items })} height={84} className="rounded-md bg-muted/40" />
      <span className="text-cap text-muted-foreground">
        {lines(`모두 ${total}마리 (최대 ${PARTY_MAX}), 맨 처음 넣은 친구가 대표예요: 학습 중 친구로 나와요. 화분이는 한 그루만 키워요.`)}
      </span>
    </>
  )
}

/** 캐릭터 작은 그림 (픽셀 친구는 칸, 키위는 몸 그림, 화분이는 지금 자란 모습) */
function CharThumb({ kind }: { kind: CharKind }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const d = Math.max(2, Math.min(3, window.devicePixelRatio || 1))
    cv.width = 40 * d
    cv.height = 34 * d
    const c = cv.getContext('2d')!
    c.imageSmoothingEnabled = kind === 'kiwi'
    if (kind === 'kiwi') {
      const im = new Image()
      im.onload = () => {
        const h = 26 * d
        const w = (im.naturalWidth / im.naturalHeight) * h
        c.drawImage(im, (cv.width - w) / 2, cv.height - h - 2 * d, w, h)
      }
      im.src = `${import.meta.env.BASE_URL}kiwi/body.webp`
    } else if (kind === 'plant') {
      // 지금 자란 모습을 칸에 꽉 차게 (씨앗이면 화분만 크게)
      const v = plantNow()
      const cells = plantCells(v?.stage ?? 3, 'ok', v?.stage ? 'smile' : 'sleep')
      const top = cells.reduce((m, p) => Math.min(m, p.y), 30)
      const cell = Math.max(1, Math.floor(Math.min((cv.height - 2 * d) / (30 - top), cv.width / 24)))
      drawPlant(c, cells, cv.width / 2, cv.height - d, cell)
    } else drawClawd(c, cv.width / 2, cv.height - d, Math.max(1, Math.floor(Math.min(cv.width / 19, cv.height / 15))), {}, 1, kind)
  }, [kind])
  return <canvas ref={ref} aria-hidden style={{ width: 40, height: 34 }} className="shrink-0" />
}

const REVIEW_HELP = {
  normal: '새 단어가 있는 판은 복습을 75%까지만 넣어요. 복습이 많이 밀린 날은 하루 공부 시간에 맞춰 새 단어를 줄이고, 못 한 복습은 다음 판에 나와요.',
  custom: '한 판에 복습을 얼마나 넣을지 직접 정해요. 꼼꼼히 외우고 싶으면 복습 비율을 올려 보세요.',
  reviewOnly: '새 단어 없이 복습만 해요. 밀린 복습을 정리할 때 좋아요.',
  reviewFirst: '하루 새 단어 목표에서 오늘 복습할 장수를 뺀 만큼만 새 단어가 나와요. 복습할 장수가 하루 새 단어 수보다 많으면 새 단어는 나오지 않아요.',
} as const

/** 새 단어 난이도마다 실제로 나오는 차례 (newWordLevels 와 같은 규칙). 내 수준을 안 정했으면 시작 수준을 화면에서 모르므로 말로 적는다 */
function newOrderText(s: Settings, v: Settings['newDifficulty']): string {
  const start = s.myGrade ? studyLevelOfGrade(s.myGrade) : null
  if (start) return `${newWordLevelsText(start, s.goalLevels, v)} 순서로 나와요.`
  return { easy: '내 시작 수준보다 한 단계 아래부터 차례로 나와요.', normal: '내 시작 수준부터 위로 차례로 나와요.', hard: '내 시작 수준보다 한 단계 위부터 차례로 나와요.' }[v ?? 'normal']
}

/** 지금 고른 것 때문에 효과가 없는 설정임을 알린다 (12/28 학습 알고리즘 검토) */
function Unused({ children }: { children: string }) {
  return <p className="rounded-md bg-muted px-3 py-2 text-meta leading-5 text-muted-foreground">{lines(children)}</p>
}

function Choices<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div data-slot="segmented" className="flex gap-2">
      {options.map(([v, label]) => (
        <button key={v} aria-pressed={value === v} onClick={() => onChange(v)} className={cn('h-11 flex-1 rounded-md border text-sm font-semibold', value === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}>
          {label}
        </button>
      ))}
    </div>
  )
}

/** 켜짐/꺼짐 모양은 공용 SwitchMark (12/19 접근성 S3) */
const Switch = SwitchMark

/** 발음 음성 묶음 받기 (안드로이드): 받은 상태·크기, 받기·다시 받기, 진행 막대 (native/audioPack.ts) */
function AudioPackField() {
  const [st, setSt] = useState<Awaited<ReturnType<typeof packStatus>>>(null)
  const [m, setM] = useState<PackManifest | null | undefined>(undefined)
  const [prog, setProg] = useState<{ r: number; label: string } | null>(null)
  const [err, setErr] = useState('')
  // 진행률을 받는 함수는 하나만 두고, 화면을 나가면 구독을 끊는다 (받기는 계속되고, 돌아오면 다시 붙는다)
  const onProg = useRef((r: number, label: string) => setProg({ r, label })).current
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    void packStatus(true).then((v) => alive.current && setSt(v))
    void packManifest().then((v) => alive.current && setM(v))
    // 받는 중에 설정을 나갔다 왔으면 그 받기를 이어서 보여 준다
    const going = joinPackDownload(onProg)
    if (going) void follow(going)
    return () => {
      alive.current = false
      leavePackDownload(onProg)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const have = PACK_KINDS.filter((k) => st?.kinds[k])
  const total = m ? m.packs.reduce((s, p) => s + p.bytes, 0) : 0
  // 12/9: 묶음마다 판(version)을 따로 본다 → 한국어 묶음이 새로 생겨도 받아 둔 영어 묶음은 다시 받지 않는다
  const staleP = m ? m.packs.filter((p) => st?.kinds[p.kind] && st.kinds[p.kind] !== (p.version ?? m.version)) : []
  const stale = staleP.length > 0
  const missing = m ? m.packs.filter((p) => !st?.kinds[p.kind]) : []
  const mb = (b: number) => `${Math.round(b / 1e6)}MB`
  const start = async (only?: PackKind[]) => {
    if (!m) return
    setErr('')
    setProg({ r: 0, label: '' })
    await follow(downloadPacks(m, onProg, only))
  }
  async function follow(p: Promise<void>) {
    try {
      await p
    } catch (e) {
      // 영어 오류만 나오면 다시 받아도 되는지 알 수 없어 한 마디를 붙인다 (12/20 W74)
      setErr(`받지 못했어요. 인터넷과 저장 공간을 확인하고 다시 받아 주세요. (${String((e as Error)?.message ?? e)})`)
    } finally {
      // 도중에 끊겨도 받은 묶음은 「받아 둠」에 보이고, 단추는 남은 묶음만 받게 한다 (12/24 QA)
      const now = await packStatus()
      if (alive.current) {
        setSt(now)
        setProg(null)
      }
    }
  }
  return (
    <div className="flex flex-col gap-2 text-meta">
      <span className="text-muted-foreground">
        {have.length === 0
          ? // 저장소가 비공개면 낱개 음성 주소가 없어 폰 음성으로 읽는다 (12/24 QA: 그때도 「인터넷으로 들려줘요」라고 했다)
            st?.pagesOff
            ? '아직 안 받았어요, 지금은 폰 음성으로 읽어요'
            : '아직 안 받았어요, 지금은 인터넷으로 들려줘요'
          : `받아 둠: ${have.map((k) => PACK_LABEL[k]).join(', ')} (${mb(st?.bytes ?? 0)})${stale ? ', 새 음성이 있어요' : ''}`}
      </span>
      {prog ? (
        <div className="flex flex-col gap-1">
          <Progress label={null} value={prog.r} />
          <span className="text-muted-foreground tabular-nums">
            {prog.label ? `${prog.label} 받는 중` : '준비 중'}, {Math.round(prog.r * 100)}% (화면을 켜 두세요)
          </span>
        </div>
      ) : m === undefined ? (
        <span className="text-muted-foreground">받을 수 있는지 확인하는 중…</span>
      ) : !m ? (
        <span className="text-muted-foreground">
          {packTokenRefused() ? '지금은 받을 수 없어요 (넣어 둔 토큰이 안 돼요. 「도움말, 버전」에서 토큰을 확인해 주세요)' : '지금은 받을 수 없어요 (인터넷 연결을 확인해 주세요)'}
        </span>
      ) : (
        <div className="flex flex-wrap gap-2">
          {have.length === 0 && (
            <Button size="sm" onClick={() => void start()}>
              전부 받기 ({mb(total)})
            </Button>
          )}
          {have.length > 0 && stale && (
            <Button size="sm" onClick={() => void start([...staleP, ...missing].map((p) => p.kind))}>
              새 음성 받기 ({mb([...staleP, ...missing].reduce((s, p) => s + p.bytes, 0))})
            </Button>
          )}
          {have.length > 0 && !stale && missing.length > 0 && (
            <Button size="sm" variant="outline" onClick={() => void start(missing.map((p) => p.kind))}>
              나머지 받기 ({mb(missing.reduce((s, p) => s + p.bytes, 0))})
            </Button>
          )}
          {have.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void (async () => {
                  // 한 번 눌러 수백 MB 를 지우지 않게 (Duet U6): 다시 받으려면 와이파이가 필요하다
                  if (!(await ask({ title: '받아 둔 발음 음성을 지울까요?', text: `${mb(st?.bytes ?? 0)}를 비워요. 다시 들으려면 와이파이로 다시 받아야 해요.`, yes: '지우기', danger: true }))) return
                  await removePacks()
                  setSt(await packStatus(true))
                })()
              }
            >
              지우기
            </Button>
          )}
        </div>
      )}
      {err && <span className="text-danger">{err}</span>}
      <span className="text-cap text-muted-foreground">와이파이에서 받기를 권해요. 받는 동안 앱을 닫지 마세요.</span>
    </div>
  )
}

/** 버전 정보: 지금 버전·마지막 업데이트 소식, 「업데이트 확인」으로 새 버전이 있으면 받기 링크 (12/8) */
function VersionField() {
  const [chk, setChk] = useState<'idle' | 'busy' | 'latest' | 'failed' | UpdateInfo>('idle')
  const latest = CHANGELOG[0]
  return (
    <div className="flex flex-col gap-2 text-meta">
      <span>
        <b className="text-body">{BUILD ? `${isIos() ? '아이폰판 ' : ''}v0.1.${BUILD}` : '웹판 (GitHub Pages)'}</b>
        {latest && <span className="text-muted-foreground">, 마지막 소식 {latest.date} 「{latest.title}」</span>}
      </span>
      {Capacitor.isNativePlatform() && !isIos() && BUILD > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={chk === 'busy'}
            onClick={() => {
              setChk('busy')
              void checkForUpdate(true).then((u) => setChk(u ?? (lastCheckFailed ? 'failed' : 'latest')))
            }}
          >
            {chk === 'busy' ? '확인하는 중…' : '업데이트 확인'}
          </Button>
          {chk === 'latest' && <span className="text-muted-foreground">최신 버전이에요</span>}
          {chk === 'failed' && <span className="text-warning">확인하지 못했어요. 인터넷 연결을 보고 다시 눌러 주세요.</span>}
          {typeof chk === 'object' && (
            <UpdateLink update={chk} className="font-semibold text-primary underline">
              새 버전 {chk.tag} 받기
            </UpdateLink>
          )}
        </div>
      )}
    </div>
  )
}

/** 지금 나오는 곡과 「다음 곡」 */
function BgmNow() {
  const [, setTick] = useState(0)
  useEffect(() => onBgmChange(() => setTick((n) => n + 1)), [])
  const now = bgmNow()
  return (
    <div className="flex items-center justify-between gap-2 text-meta text-muted-foreground">
      <span className="truncate">{now ? `🎵 ${now}` : '화면을 한 번 누르면 시작해요'}</span>
      <button className="tap-44 shrink-0 rounded-full border px-3 py-1 font-semibold active:bg-muted" onClick={() => bgmNext()}>
        다음 곡
      </button>
    </div>
  )
}

/**
 * 곡 고르기 (12/8): 곡마다 ▶ 로 미리 듣고, 끈 곡은 배경음악·듣기 모드에서 빠진다.
 * 내 음악: 폰에 있는 음악 파일을 넣어 같이 튼다 (lib/myMusic.ts). 파일은 이 기기 안에만 둔다
 * 시간대 자동은 뺀 곡(bgmSkip), 직접 고르기는 고른 곡(bgmPick)을 고친다. 화면은 둘 다 「체크 = 튼다」
 */
function BgmPicker({
  mode,
  skip: skipAuto,
  pick,
  onSkip,
  onPick,
}: {
  mode: 'auto' | 'pick'
  skip: string[]
  pick: string[]
  onSkip: (skip: string[]) => void
  onPick: (pick: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [, setTick] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  /** 넣는 동안(zip 은 수십 초) 고친 체크를 덮지 않게 늘 지금 값을 본다 (12/24 QA T8) */
  const pickRef = useRef(pick)
  pickRef.current = pick
  useEffect(() => onBgmChange(() => setTick((n) => n + 1)), [])
  useEffect(() => {
    void myMusicReady().then(() => setTick((n) => n + 1))
  }, [])
  const cur = bgmCurrent()
  const mine = listMyMusic()
  const pickMode = mode === 'pick'
  const allIds = [...BGM_TRACKS.map((t) => t.id), ...mine.map((m) => m.id)]
  // 아래는 「뺀 곡」 하나로 다룬다: 직접 고르기면 고르지 않은 곡이 뺀 곡
  const skip = pickMode ? allIds.filter((id) => !pick.includes(id)) : skipAuto
  const onChange = (next: string[]) => (pickMode ? onPick(allIds.filter((id) => !next.includes(id))) : onSkip(next))
  const total = BGM_TRACKS.length + mine.length
  const onCount = BGM_TRACKS.filter((t) => !skip.includes(t.id)).length + mine.filter((m) => !skip.includes(m.id)).length
  // 이 곡을 끄면 낮이나 밤에 틀 곡이 하나도 안 남나 (직접 고르기는 시간 상관없이 한 곡은 남긴다)
  const lastOf = (id: string) => {
    if (pickMode) return onCount <= 1
    const left = (mood: 'day' | 'night') =>
      BGM_TRACKS.filter((t) => t.mood === mood && t.id !== id && !skip.includes(t.id)).length +
      mine.filter((m) => (m.mood === mood || m.mood === 'both') && m.id !== id && !skip.includes(m.id)).length
    const t = BGM_TRACKS.find((x) => x.id === id)
    const m = mine.find((x) => x.id === id)
    const moods: ('day' | 'night')[] = t ? [t.mood] : m?.mood === 'both' ? ['day', 'night'] : m ? [m.mood] : []
    return moods.some((md) => left(md) === 0)
  }
  const toggle = (id: string, on: boolean) => onChange(on ? skip.filter((x) => x !== id) : [...skip, id])
  const row = (id: string, title: string, sub: string, extra?: React.ReactNode) => {
    const on = !skip.includes(id)
    return (
      <div key={id} className={cn('flex items-center gap-3 rounded-md border px-3 py-2', !on && 'opacity-50')}>
        <button
          className={cn('tap-44 flex size-8 shrink-0 items-center justify-center rounded-full border text-cap active:bg-muted', cur === id && 'border-primary text-primary')}
          aria-label={`${title} 미리 듣기`}
          onClick={() => bgmPlay(id)}
        >
          {cur === id ? '♪' : '▶'}
        </button>
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate text-meta font-semibold">{title}</span>
          <span className="truncate text-cap text-muted-foreground">{sub}</span>
        </span>
        {extra}
        {/* 마지막 한 곡은 끌 수 없다 (다 끄면 틀 곡이 없다) */}
        <CheckBox checked={on} disabled={on && lastOf(id)} label={`${title} 틀기`} onChange={(v) => toggle(id, v)} />
      </div>
    )
  }
  const group = (mood: 'day' | 'night') => (
    <div className="flex flex-col gap-2">
      <span className="text-cap font-semibold text-muted-foreground">{mood === 'day' ? '낮 곡 (6~21시)' : '밤 곡'}</span>
      {BGM_TRACKS.filter((t) => t.mood === mood).map((t) => {
        const [place, inst] = t.title.split(', ')
        return row(t.id, place, inst)
      })}
    </div>
  )
  async function add(list: FileList | null) {
    if (!list?.length) return
    setNote(null)
    const before = new Set(listMyMusic().map((m) => m.id))
    const r = await addMyMusic([...list], (i, n) => setBusy(`넣는 중 ${i}/${n}`))
    setBusy(null)
    // 직접 고르기 중에 넣은 곡은 바로 고른 곡에 넣는다
    if (pickMode) {
      const added = listMyMusic().filter((m) => !before.has(m.id)).map((m) => m.id)
      if (added.length) onPick([...new Set([...pickRef.current, ...added])]) // 넣는 동안 체크한 새 곡이 두 번 들지 않게 (Y5)
    }
    const dup = r.dup ? `, 이미 있는 ${r.dup}곡은 건너뜀` : ''
    // 모두 이미 있던 곡이면 「0곡 넣었어요」 대신 건너뛴 것만 (12/9 통합)
    setNote(
      r.failed.length
        ? `${r.added}곡 넣음${dup}, 못 넣은 파일: ${r.failed.join(', ')}`
        : r.added === 0 && r.dup
          ? `이미 넣은 곡이라 ${r.dup}곡 모두 건너뛰었어요`
          : `✓ ${r.added}곡 넣었어요${dup}`,
    )
    if (fileRef.current) fileRef.current.value = ''
  }
  const builtinIds = BGM_TRACKS.map((t) => t.id)
  const onlyMine = mine.length > 0 && builtinIds.every((id) => skip.includes(id))
  return (
    <div className="flex flex-col gap-3">
      {/* 12/9: 내 음악 넣기는 목록을 안 열어도 바로 보이게 (목록 안에 있어 못 찾았다) */}
      <input ref={fileRef} type="file" accept="audio/*,.zip,application/zip" multiple className="hidden" onChange={(e) => void add(e.target.files)} />
      <div className="grid grid-cols-2 gap-2">
        <button className="h-11 rounded-md border text-meta font-semibold active:bg-muted disabled:opacity-50" disabled={!!busy} onClick={() => fileRef.current?.click()}>
          {busy ?? '+ 음악 파일 넣기'}
        </button>
        <button
          className={cn('h-11 rounded-md border text-meta font-semibold active:bg-muted disabled:opacity-40', onlyMine && 'border-primary text-primary')}
          disabled={!mine.length}
          onClick={() => onChange(onlyMine ? skip.filter((x) => !builtinIds.includes(x)) : [...new Set([...skip.filter((x) => !mine.some((m) => m.id === x)), ...builtinIds])])}
        >
          {onlyMine ? '기본 곡 다시 켜기' : '내 음악만 틀기'}
        </button>
      </div>
      {note && <span className="text-cap text-muted-foreground">{note}</span>}
      {!mine.length && <span className="text-cap leading-5 text-muted-foreground">{lines('폰에 있는 mp3, m4a, ogg 파일이나 그 파일을 묶은 압축 파일(zip)을 골라 넣어요. 여러 개를 한 번에 골라도 되고, zip은 풀지 않고 그대로 넣으면 돼요. 소리 크기는 기본 곡에 맞춰 줄여요. 40MB가 넘는 긴 곡은 PC에서 곡마다 잘라서 넣어요.')}</span>}
      <button className="flex h-11 items-center justify-between rounded-md border px-3 text-meta font-semibold active:bg-muted" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span>{open ? '곡 목록 접기' : '곡 목록 열기'}</span>
        <span className="text-muted-foreground">
          {onCount} / {total}곡 켬 {open ? '▴' : '▾'}
        </span>
      </button>
      {open && (
        <div className={cn('flex flex-col gap-5', beatOn() && 'bt-open')}>
          <p className="text-cap leading-5 text-muted-foreground">
            {lines(`${pickMode ? '▶로 미리 듣고, 틀 곡에 체크해요. 낮 곡, 밤 곡 구분 없이 체크한 곡만 나와요.' : '▶로 미리 듣고, 마음에 안 드는 곡은 체크를 풀어요.'} 듣기 모드 배경음악도 같이 바뀌어요.`)}
          </p>
          {mine.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-cap font-semibold text-muted-foreground">내 음악 (이 폰에만 저장)</span>
              <MyMusicList mine={mine} skip={skip} onChange={onChange} row={row} anyMood={pickMode} />
            </div>
          )}
          {group('day')}
          {group('night')}
        </div>
      )}
    </div>
  )
}

/** 예전 시험 점수 칸: DET 평소·최고·본 달, TOEIC·본 달 → 어림 어휘량과 빠른 거르기 대상 수준 (srs/scoreLevel.ts) */
function ScoreInputs({ scores, goal, onChange }: { scores: TestScores; goal: Level[]; onChange: (t: TestScores) => void }) {
  // 숫자만 세 자리까지. type="number" 는 브라우저 기본 모양(위아래 화살표, e 나 - 입력)이 끼어들어 글자 칸에 숫자 자판만 띄운다 (12/24 QA)
  const num = (v: string) => {
    const d = v.replace(/\D/g, '').slice(0, 3)
    return d === '' ? undefined : Number(d)
  }
  const est = scoreEstimate(scores)
  // 목표 수준은 빠른 거르기에 쓰지 않는다 (12/9)
  const fast = est ? withoutGoal(fastScreenLevels(est.words), goal) : []
  const row = 'grid grid-cols-[4.5rem_1fr_1fr] items-center gap-2'
  return (
    <div className="flex flex-col gap-2">
      <div className={row}>
        <span className="text-sm font-semibold">DET</span>
        {/* 이름을 칸 위에 늘 보여 준다 (12/28 Duet UX3: 숫자를 넣으면 어느 칸이 평소 점수인지 알 수 없었다) */}
        <span className="flex flex-col gap-1">
        <span aria-hidden className="text-cap text-muted-foreground">평소</span>
        <Input type="text" inputMode="numeric" pattern="[0-9]*" aria-label="DET 평소 점수" placeholder="점수" value={scores.det ?? ''} onChange={(e) => onChange({ ...scores, det: num(e.target.value) })} />
        </span>
        <span className="flex flex-col gap-1">
        <span aria-hidden className="text-cap text-muted-foreground">최고</span>
        <Input type="text" inputMode="numeric" pattern="[0-9]*" aria-label="DET 최고점" placeholder="점수" value={scores.detBest ?? ''} onChange={(e) => onChange({ ...scores, detBest: num(e.target.value) })} />
        </span>
      </div>
      <div className={row}>
        <span className="text-xs text-muted-foreground">본 달</span>
        <MonthField label="DET 본 달" value={scores.detAt} max={dayKey().slice(0, 7)} onChange={(detAt) => onChange({ ...scores, detAt })} className="col-span-2" />
      </div>
      <div className={row}>
        <span className="text-sm font-semibold">TOEIC</span>
        <Input type="text" inputMode="numeric" pattern="[0-9]*" aria-label="TOEIC 점수" placeholder="점수" value={scores.toeic ?? ''} onChange={(e) => onChange({ ...scores, toeic: num(e.target.value) })} className="col-span-2" />
      </div>
      <div className={row}>
        <span className="text-xs text-muted-foreground">본 달</span>
        <MonthField label="TOEIC 본 달" value={scores.toeicAt} max={dayKey().slice(0, 7)} onChange={(toeicAt) => onChange({ ...scores, toeicAt })} className="col-span-2" />
      </div>
      {est && (
        <span className="text-xs leading-5 text-muted-foreground">
          {est.from.join(', ')} → 어휘 약 {est.words.toLocaleString()}단어
          <br />
          믿는 정도 {Math.round(est.weight * 100)}%{fast.length > 0 && `, 빠른 거르기 대상 ${fast.join(', ')}`}
        </span>
      )}
    </div>
  )
}

function Toggle({ icon: Icon, label, hint, on, onChange }: { icon?: LucideIcon; label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  const help = useContext(HelpOn)
  return (
    <button data-slot="toggle" className="flex min-h-12 items-start justify-between gap-4 text-left" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="flex flex-col gap-1">
        <span className="flex items-center gap-2 text-sm font-semibold">
          {Icon && <Icon className="size-4 text-primary" aria-hidden />}
          {label}
        </span>
        {hint && help && <span className="text-xs leading-5 text-muted-foreground">{lines(hint)}</span>}
      </span>
      <Switch on={on} />
    </button>
  )
}

function Field({ icon: Icon, label, hint, children }: { icon?: LucideIcon; label: string; hint?: string; children: React.ReactNode }) {
  const help = useContext(HelpOn)
  // 이름표를 칸과 잇는다 (Duet U10): 이름표가 그냥 글이라 화면 읽기가 날짜·숫자 칸·슬라이더를 이름 없이 읽었다
  const id = useId()
  return (
    <div data-slot="field" className="flex flex-col gap-3" role="group" aria-labelledby={`${id}-l`} aria-describedby={hint && help ? `${id}-h` : undefined}>
      <span id={`${id}-l`} className="flex items-center gap-2 text-sm font-semibold">
        {Icon && <Icon className="size-4 text-primary" aria-hidden />}
        {label}
      </span>
      {hint && help && <span id={`${id}-h`} className="-mt-2 text-xs leading-5 text-muted-foreground">{lines(hint)}</span>}
      {children}
    </div>
  )
}

/** 발음 음성 고르기 + 미리 듣기 */
function VoicePicker({ value, rate, onChange }: { value?: string; rate: number; onChange: (v?: string) => void }) {
  const [voices, setVoices] = useState<VoiceInfo[]>([])
  useEffect(() => {
    void speaker.voices().then(setVoices)
  }, [])
  const best = voices[0]
  const stars = (sc: number) => (sc >= 5 ? '★★★' : sc >= 3 ? '★★' : '★')
  return (
    <div className="flex gap-2">
      <SelectField
        label="폰 음성"
        value={value ?? ''}
        onChange={(name) => {
          const v = name || undefined
          onChange(v)
          speaker.setVoice(v)
        }}
        options={[
          { value: '', label: '자동', sub: best && `지금은 ${best.name}` },
          ...voices.map((v) => ({ value: v.name, label: v.name, sub: `${stars(v.score)} ${v.lang}` })),
        ]}
      />
      <Button variant="outline" className="shrink-0 pr-4 pl-3" onClick={() => void speaker.speak('Practice makes perfect. Every word counts.', rate)} aria-label="미리 듣기">
        <Volume2 /> 듣기
      </Button>
    </div>
  )
}
