import { createContext, useContext, useEffect, useState } from 'react'
import { Bell, Download, Trophy, CalendarDays, ChevronRight, CloudSun, Smile, FastForward, Flag, Gauge, Globe, GraduationCap, Hand, Layers, Lightbulb, Mic, Music, PenLine, Percent, Repeat, RotateCcw, ShieldCheck, Sparkles, SpellCheck, Target, Vibrate, Volume2, VolumeX, type LucideIcon } from 'lucide-react'
import { lines } from '@/components/Lines'
import { Emoji } from '@/components/Emoji'
import { Button } from '@/components/ui/button'
import { speaker, type VoiceInfo } from '@/speech/tts'
import { Input } from '@/components/ui/input'
import { TopBar } from '@/components/TopBar'
import { setKV } from '@/db/db'
import { LEVELS, type Level, type Settings } from '@/data/types'
import { cn } from '@/lib/utils'
import { getSettings } from '@/srs/session'
import { BackupPanel } from './BackupPanel'
import { ResetPanel } from './ResetPanel'
import { cancelDailyReminder, remindersSupported, scheduleSlotReminders } from '@/native/reminder'
import { applyAudioSettings } from '@/lib/audioSettings'
import { fastScreenLevels, scoreEstimate, type TestScores } from '@/srs/scoreLevel'
import { GRADES, newWordLevelsText, studyLevelOfGrade } from '@/srs/grades'
import { sfx } from '@/lib/sfx'
import { reviewCap } from '@/srs/session'
import { cacheCharacter } from '@/components/clawd'
import { CITIES } from '@/lib/weather'
import { bgmConfigure, bgmNext, bgmNow, onBgmChange } from '@/lib/bgm'
import { APP_ICONS, appIconSupported, patchWidget, setAppIcon } from '@/native/widget'
import { PACK_KINDS, PACK_LABEL, downloadPacks, packManifest, packStatus, packSupported, removePacks, type PackKind, type PackManifest } from '@/native/audioPack'
import { Progress } from '@/components/ui/progress'
import { KiwiStage } from '@/components/KiwiStage'

/** 설명 보기 (말해보카 「도움말 보기」): 끄면 항목 아래 설명을 숨긴다 */
const HelpOn = createContext(true)

export function SettingsScreen({ onExit, onGuide }: { onExit: () => void; onGuide?: () => void }) {
  const [s, setS] = useState<Settings | null>(null)

  useEffect(() => {
    void getSettings().then(setS)
  }, [])

  if (!s) return null

  const update = (patch: Partial<Settings>) => setS({ ...s, ...patch })
  const toggleLevel = (l: Level) =>
    update({ goalLevels: s.goalLevels.includes(l) ? s.goalLevels.filter((x) => x !== l) : [...s.goalLevels, l].sort() as Level[] })

  async function save() {
    await setKV('settings', s)
    applyAudioSettings(s!)
    if (remindersSupported()) {
      if (s!.reminderOn) await scheduleSlotReminders({ weekendTime: s!.reminderTime, due: 0, studiedSlots: new Set() }).catch(() => false)
      else await cancelDailyReminder()
    }
    onExit()
  }

  return (
    <div className="flex min-h-full flex-col">
      <TopBar
        title="설정"
        onBack={onExit}
        right={
          <button className="flex items-center gap-2 pr-3 text-[13px] text-muted-foreground" aria-pressed={s.showHelp !== false} onClick={() => update({ showHelp: s.showHelp === false })}>
            설명 보기 <Switch on={s.showHelp !== false} />
          </button>
        }
      />
      <HelpOn.Provider value={s.showHelp !== false}>
      <div className="flex flex-1 flex-col gap-5 px-4 pb-4">
        <Field icon={CalendarDays} label="시험 날짜">
          <Input type="date" value={s.examDate} onChange={(e) => update({ examDate: e.target.value })} />
        </Field>
        <Field icon={Target} label="목표 점수">
          <Input type="number" inputMode="numeric" value={s.targetScore} onChange={(e) => update({ targetScore: Number(e.target.value) })} />
        </Field>
        <Field icon={Flag} label="단기 목표 날짜" hint="이날까지 목표 단어를 아래 비율만큼 아는 게 목표예요.">
          <Input type="date" value={s.goalDate} onChange={(e) => update({ goalDate: e.target.value })} />
        </Field>
        <Field icon={Percent} label={`목표 비율 ${Math.round(s.goalRatio * 100)}%`}>
          <input type="range" min={50} max={100} step={5} value={s.goalRatio * 100} onChange={(e) => update({ goalRatio: Number(e.target.value) / 100 })} className="w-full accent-[var(--primary)]" />
        </Field>
        <Field icon={GraduationCap} label="내 수준" hint="직접 정하면 어휘량 재기 결과 대신 이 수준으로 내 어휘 위치를 계산해요. 새 단어도 이 수준부터 나와요. 「자동」은 어휘량 재기 결과를 따라요.">
          <div className="grid grid-cols-4 gap-2">
            {(['', ...GRADES.map((g) => g.label)] as string[]).map((label) => (
              <button
                key={label || 'auto'}
                onClick={() => update({ myGrade: label || undefined })}
                className={cn('h-10 rounded-md border text-sm font-semibold', (s.myGrade ?? '') === label ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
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
          <ScoreInputs scores={s.testScores ?? {}} onChange={(testScores) => update({ testScores })} />
        </Field>
        <Field icon={Layers} label="목표 수준" hint="Oxford 5000에서 고른 수준의 단어가 목표 단어예요.">
          <div className="flex gap-2">
            {LEVELS.map((l) => (
              <button
                key={l}
                onClick={() => toggleLevel(l)}
                className={cn('h-10 flex-1 rounded-md border text-sm font-semibold', s.goalLevels.includes(l) ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {l}
              </button>
            ))}
          </div>
        </Field>
        <Field icon={Sparkles} label="하루 새 단어" hint={s.dailyNewMode === 'auto' ? '목표 날짜에 맞춰 5~60개 사이에서 알아서 정해요.' : undefined}>
          <div className="flex gap-2">
            {(['auto', 'fixed'] as const).map((m) => (
              <button
                key={m}
                onClick={() => update({ dailyNewMode: m })}
                className={cn('h-10 flex-1 rounded-md border text-sm font-semibold', s.dailyNewMode === m ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {m === 'auto' ? '자동' : '직접'}
              </button>
            ))}
          </div>
          {s.dailyNewMode === 'fixed' && (
            <Input type="number" inputMode="numeric" min={0} max={60} value={s.dailyNew} onChange={(e) => update({ dailyNew: Number(e.target.value) })} />
          )}
        </Field>
        <Field icon={Repeat} label="한 바퀴 새 단어" hint="이만큼 먼저 훑으며 나눠요. 다 훑으면 외울 단어만 섞어서 떠올려요. 많을수록 떠올리기는 어렵지만 오래 남아요.">
          <div className="flex gap-2">
            {([10, 20, 40] as const).map((n) => (
              <button
                key={n}
                onClick={() => update({ roundSize: n })}
                className={cn('h-10 flex-1 rounded-md border text-sm font-semibold', s.roundSize === n ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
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
              <input type="range" min={30} max={90} step={5} value={Math.round((s.reviewRatio ?? 0.6) * 100)} onChange={(e) => update({ reviewRatio: Number(e.target.value) / 100 })} className="w-full accent-[var(--primary)]" aria-label="복습 비율" />
              <span className="flex justify-between text-xs text-muted-foreground">
                <span>복습 {Math.round((s.reviewRatio ?? 0.6) * 100)}%</span>
                <span>새 단어 20개면 복습 최대 {reviewCap(20, s)}장</span>
              </span>
            </>
          )}
        </Field>
        <Field icon={Gauge} label="새 단어 난이도" hint="목표 수준 안에서 어떤 단어부터 새로 배울지 정해요.">
          <div className="flex flex-col gap-2">
            {(
              [
                ['easy', '쉬운 단어를 더 많이', `${s.goalLevels.join('·')} 중 쉬운 수준부터 나와요.`],
                ['normal', '적당한 난이도 (권장)', '목표 수준의 단어가 고르게 섞여 나와요.'],
                ['hard', '어려운 단어를 더 많이', `${s.goalLevels.join('·')} 중 어려운 수준부터 나와요.`],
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
        <Field icon={PenLine} label="복습 퀴즈 방식" hint="외운 단어를 복습할 때 어떻게 낼지 정해요.">
          <div className="flex flex-col gap-2">
            {(
              [
                ['card', '카드로 떠올리기', '단어를 보고 뜻을 떠올린 다음 뒤집어서 채점해요.'],
                ['fill', '단어 채우기 (DET 형식)', '예문 빈칸에 나머지 글자를 직접 써요.\n틀려도 뜻을 알았다면 뜻은 맞은 걸로 치고,\n철자만 따로 연습해요.\n예문이 없는 단어는 카드로 나와요.'],
              ] as const
            ).map(([v, label, desc]) => (
              <button
                key={v}
                onClick={() => update({ reviewQuiz: v })}
                className={cn('flex flex-col items-start gap-0.5 rounded-md border px-4 py-3 text-left', (s.reviewQuiz ?? 'card') === v ? 'border-primary bg-secondary' : '')}
              >
                <span className={cn('text-sm font-semibold', (s.reviewQuiz ?? 'card') === v ? 'text-secondary-foreground' : '')}>{label}</span>
                <span className="text-xs text-muted-foreground">{lines(desc)}</span>
              </button>
            ))}
          </div>
        </Field>
        <Toggle icon={Trophy} label="홈에 내 어휘 위치 보이기" hint="끄면 홈에서 점수·상위 %를 숨겨요. 공부나 거르기를 끝낸 화면에서는 점수가 얼마나 올랐는지 그대로 보여요." on={!s.hideRank} onChange={(v) => update({ hideRank: !v })} />
        <Toggle icon={Sparkles} label="내 실력에 맞춰 새 단어 고르기" hint="내 답 기록으로 단어마다 알 확률을 계산해서 조금 어려운 단어부터 내요. 이미 알 것 같은 단어는 뒤로 미루고, 약한 주제는 먼저 내요. 통계 「내 패턴」에서 볼 수 있어요." on={s.adaptive !== false} onChange={(v) => update({ adaptive: v })} />
        <Field icon={Lightbulb} label="빈칸 문장 힌트" hint="「DET 형식」은 시험처럼 앞 글자 절반을 보여 줘요. 「글자 수」는 칸 수만 보여 주고, 「숨김」은 길이도 안 보여 줘서 가장 어려워요.">
          <div className="flex gap-2">
            {(['det', 'length', 'none'] as const).map((m) => (
              <button
                key={m}
                onClick={() => update({ clozeHint: m })}
                className={cn('h-10 flex-1 rounded-md border text-sm font-semibold', (s.clozeHint ?? 'det') === m ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {{ det: 'DET 형식', length: '글자 수', none: '숨김' }[m]}
              </button>
            ))}
          </div>
        </Field>
        <Toggle icon={SpellCheck} label="틀린 철자 보기" hint="빈칸 문장·듣고 쓰기에서 틀리면 내가 쓴 단어에서 정답과 다른 글자를 표시해요. 예: understadd – 정답과 1글자 달라요" on={s.showSpellDiff !== false} onChange={(v) => update({ showSpellDiff: v })} />
        <Field icon={Sparkles} label="캐릭터" hint="홈·학습 화면과 위젯에서 노는 친구를 골라요. 공부할수록 친구가 늘어 홈에 셋까지 나와요(Clawd의 친구는 버섯이). 「다 같이」면 키위·Clawd·버섯이가 같이 놀아요. 위젯엔 키위나 Clawd가 나와요.">
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                ['kiwi', '키위'],
                ['clawd', 'Clawd'],
                ['mushroom', '버섯이'],
                ['both', '다 같이'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                onClick={() => {
                  cacheCharacter(v)
                  update({ character: v })
                }}
                className={cn('h-10 rounded-md border text-[13px] font-semibold', (s.character ?? 'kiwi') === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {label}
              </button>
            ))}
          </div>
          <KiwiStage character={s.character ?? 'kiwi'} count={typeof s.friends === 'number' ? s.friends : 3} height={72} className="rounded-md bg-muted/40" />
          <span className="text-[13px] text-muted-foreground">홈 친구 수</span>
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                ['auto', '자동'],
                [1, '1마리'],
                [2, '2마리'],
                [3, '3마리'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={String(v)}
                onClick={() => update({ friends: v })}
                className={cn('h-10 rounded-md border text-sm font-semibold', (s.friends ?? 'auto') === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="text-[12px] text-muted-foreground">「자동」은 처음엔 1마리, 오늘 공부를 시작하면 2마리, 오늘 몫을 끝내면 3마리예요.</span>
        </Field>
        {appIconSupported() && (
          <Field icon={Sparkles} label="앱 아이콘" hint="홈 화면 아이콘을 바꿔요. 바꾼 뒤 홈 화면의 아이콘이 사라지면 앱 목록에서 다시 꺼내 놓으세요.">
            <div className="grid grid-cols-4 gap-2">
              {APP_ICONS.map((ic) => {
                const on = (s.appIcon ?? 'kiwi1') === ic.id
                return (
                  <button
                    key={ic.id}
                    onClick={() => {
                      update({ appIcon: ic.id })
                      void setAppIcon(ic.id)
                    }}
                    className={cn('flex flex-col items-center gap-1 rounded-md border p-2', on ? 'border-primary bg-secondary' : '')}
                    aria-pressed={on}
                  >
                    <img src={`${import.meta.env.BASE_URL}icons/${ic.id}.webp`} alt="" className="size-14 rounded-[14px]" />
                    <span className={cn('text-[11px] leading-tight', on ? 'font-semibold text-secondary-foreground' : 'text-muted-foreground')}>{ic.label}</span>
                  </button>
                )
              })}
            </div>
          </Field>
        )}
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
                className={cn('h-10 rounded-md border text-[13px] font-semibold', (s.buddyPos ?? 'top') === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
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
                  className={cn('h-10 flex-1 rounded-md border text-sm font-semibold', (s.buddyShow ?? 'always') === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </Field>
        <Field icon={CloudSun} label="무대 날씨" hint="홈 캐릭터 무대에 비·눈·바람을 보여 줘요. 「실시간」은 고른 도시의 지금 날씨예요(내 위치는 보내지 않아요). 「계절에 맞게」는 겨울엔 눈, 여름엔 비, 봄·가을엔 바람이 자주 오도록 날마다 골라요.">
          <div className="flex gap-2">
            {(
              [
                ['live', '실시간'],
                ['random', '계절에 맞게'],
                ['off', '끄기'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                onClick={() => update({ weatherMode: v })}
                className={cn('h-10 flex-1 rounded-md border text-sm font-semibold', (s.weatherMode ?? 'live') === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {label}
              </button>
            ))}
          </div>
          {(s.weatherMode ?? 'live') === 'live' && (
            <select value={s.weatherCity ?? '서울'} onChange={(e) => update({ weatherCity: e.target.value })} className="h-11 rounded-md border bg-card pl-4 text-sm" aria-label="날씨 도시">
              {Object.keys(CITIES).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field icon={Hand} label="넘기기 방식" hint="스와이프는 오른쪽이 「안다」, 왼쪽이 「모른다」, 위가 「겨우」예요. 버튼은 오른쪽 아래에 세로로 놓여요. 「버튼 + 스와이프」는 버튼을 눌러도, 카드를 밀어도 돼요. 슬라이더는 0~100으로 채점해요.">
          <div className="grid grid-cols-2 gap-2">
            {(['swipe', 'buttons', 'both', 'slider'] as const).map((m) => (
              <button
                key={m}
                onClick={() => update({ inputStyle: m })}
                className={cn('h-10 rounded-md border text-sm font-semibold', s.inputStyle === m ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {{ swipe: '스와이프', buttons: '버튼', both: '버튼 + 스와이프', slider: '슬라이더' }[m]}
              </button>
            ))}
          </div>
        </Field>
        {remindersSupported() && (
          <Field icon={Bell} label="학습 알림" hint="평일은 출근길 8:50 · 점심 11:30 · 퇴근길 18:00에, 주말은 아래 시각에 한 번 알려요. 그 시간대에 이미 했으면 건너뛰어요.">
            <div className="flex gap-2">
              <button
                onClick={() => update({ reminderOn: !s.reminderOn })}
                className={cn('h-12 w-24 rounded-md border text-sm font-semibold', s.reminderOn ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {s.reminderOn ? '켜짐' : '꺼짐'}
              </button>
              <Input type="time" value={s.reminderTime} disabled={!s.reminderOn} onChange={(e) => update({ reminderTime: e.target.value })} />
            </div>
          </Field>
        )}
        <Toggle icon={Sparkles} label="자연스러운 발음" hint="오픈소스 음성 모델(Kokoro)로 미리 만든, 사람 목소리 같은 미국식 발음이에요. 음성이 없는 단어·문장이나 영국식을 고르면 아래 폰 음성으로 읽어요." on={s.naturalVoice !== false} onChange={(v) => update({ naturalVoice: v })} />
        {s.naturalVoice !== false && (
          <Field icon={Mic} label="발음 목소리" hint="자연스러운 발음을 어떤 목소리로 들을지 골라요. 번갈아(기본)는 같은 단어도 들을 때마다 여자·남자 목소리가 바뀌어요. 여러 목소리로 들어야 시험에서 처음 듣는 목소리도 잘 알아들어요. 아직 그 목소리가 없는 글은 다른 목소리로 읽어요.">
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
                  className={cn('h-10 rounded-md border text-sm font-semibold', (s.voiceGender ?? 'mix') === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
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
        <Field icon={Mic} label="발음 음성" hint="폰에 있는 영어 음성을 자연스러운 것부터 보여 줘요. 「자동」은 가장 자연스러운 음성을 골라요.">
          <VoicePicker value={s.voiceName} rate={s.speechRate} onChange={(v) => update({ voiceName: v })} />
        </Field>
        <Field icon={FastForward} label={`발음 속도 ${s.speechRate.toFixed(1)}배`}>
          <input type="range" min={0.6} max={1.2} step={0.1} value={s.speechRate} onChange={(e) => update({ speechRate: Number(e.target.value) })} className="w-full accent-[var(--primary)]" />
        </Field>
        <Field icon={Globe} label="발음 억양" hint="「자동」으로 고를 때 이 억양의 음성을 먼저 찾아요. 음성을 직접 골랐으면 그 음성을 써요.">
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
        <Field icon={Volume2} label={`발음 크기 ${Math.round((s.voiceVolume ?? 1) * 100)}%`}>
          <input type="range" min={20} max={100} step={10} value={Math.round((s.voiceVolume ?? 1) * 100)} onChange={(e) => update({ voiceVolume: Number(e.target.value) / 100 })} className="w-full accent-[var(--primary)]" aria-label="발음 크기" />
        </Field>
        <Field icon={Music} label={`효과음 크기 ${Math.round((s.sfxVolume ?? 1) * 100)}%`}>
          <input
            type="range"
            min={0}
            max={100}
            step={10}
            value={Math.round((s.sfxVolume ?? 1) * 100)}
            onChange={(e) => update({ sfxVolume: Number(e.target.value) / 100 })}
            onPointerUp={() => {
              applyAudioSettings({ ...s, muted: false })
              sfx.correct()
            }}
            className="w-full accent-[var(--primary)]"
            aria-label="효과음 크기"
          />
        </Field>
        <Field icon={Music} label="배경음악" hint="공부할 때 잔잔한 곡을 틀어요(키위 게임용으로 만든 곡). 발음이 나올 땐 소리를 줄이고, 앱을 내리면 멈춰요. 「소리 끄기」를 누르면 같이 꺼져요.">
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                ['auto', '자동'],
                ['day', '낮 곡'],
                ['night', '밤 곡'],
                ['off', '끄기'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                onClick={() => {
                  // 켜고 끈 때를 남겨 듣기 위젯의 음표 단추와 맞춘다 (12/7)
                  const at = Date.now()
                  const cur = s.bgm ?? 'auto'
                  update({ bgm: v, bgmAt: at, ...(cur !== 'off' ? { bgmPrev: cur } : {}) })
                  bgmConfigure({ mode: v, volume: s.bgmVolume ?? 0.3, muted: false })
                  void patchWidget({ bgmOn: v !== 'off', bgmAt: at })
                }}
                className={cn('h-10 rounded-md border text-sm font-semibold', (s.bgm ?? 'auto') === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {label}
              </button>
            ))}
          </div>
          {(s.bgm ?? 'auto') !== 'off' && (
            <>
              <input
                type="range"
                min={5}
                max={80}
                step={5}
                value={Math.round((s.bgmVolume ?? 0.3) * 100)}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100
                  update({ bgmVolume: v })
                  bgmConfigure({ volume: v })
                }}
                className="w-full accent-[var(--primary)]"
                aria-label="배경음악 크기"
              />
              <BgmNow />
            </>
          )}
        </Field>
        <Toggle icon={Vibrate} label="진동" hint="맞혔을 때, 연달아 맞혔을 때, 목표를 채웠을 때 짧게 떨려요." on={s.haptics !== false} onChange={(v) => update({ haptics: v })} />
        <Toggle icon={VolumeX} label="소리 끄고 시작하기" hint="효과음과 자동 발음을 끈 채로 시작해요. 학습 화면 위 스피커 단추로 언제든 켜고 끌 수 있어요." on={!!s.muted} onChange={(v) => update({ muted: v })} />
        <Field icon={ShieldCheck} label="학습 기록 백업" hint="기록은 이 기기에만 남아요.">
          <BackupPanel onRestored={() => void getSettings().then(setS)} />
        </Field>
        {/* 정보 */}
        {onGuide && (
          <button onClick={onGuide} className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3 text-left active:scale-[0.99]">
            <Emoji name="brain" className="size-9" />
            <span className="flex flex-1 flex-col">
              <span className="text-[15px] font-semibold">학습 알고리즘 알아보기</span>
              <span className="text-[13px] text-muted-foreground">언제 어떤 카드가 나오는지 쉽게 풀었어요</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" />
          </button>
        )}
        <Field icon={RotateCcw} label="공부 기록 되돌리기" hint="고른 기간에 한 공부를 없던 일로 해요. 그때 처음 배운 단어는 다시 새 단어가 되고, 전부터 배우던 단어는 남은 기록으로 복습 날짜를 다시 계산해요.">
          <ResetPanel />
        </Field>
      </div>
      </HelpOn.Provider>
      <div className="action-bar">
        <Button size="lg" className="w-full" onClick={save}>
          저장
        </Button>
      </div>
    </div>
  )
}

const REVIEW_HELP = {
  normal: '복습할 단어가 많아도 새 단어가 적어도 25%는 나와요. 못 한 복습은 다음 판에 오래된 것부터 나와요.',
  custom: '한 판에 복습을 얼마나 넣을지 직접 정해요. 꼼꼼히 외우고 싶으면 복습 비율을 올려 보세요.',
  reviewOnly: '새 단어 없이 복습만 해요. 밀린 복습을 정리할 때 좋아요.',
  reviewFirst: '하루 새 단어 목표에서 오늘 복습할 장수를 뺀 만큼만 새 단어가 나와요. 복습이 쌓이면 새 단어를 알아서 줄여요.',
} as const

function Choices<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="flex gap-2">
      {options.map(([v, label]) => (
        <button key={v} onClick={() => onChange(v)} className={cn('h-10 flex-1 rounded-md border text-sm font-semibold', value === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}>
          {label}
        </button>
      ))}
    </div>
  )
}

function Switch({ on }: { on: boolean }) {
  return (
    <span className={cn('relative inline-block h-6 w-10 shrink-0 rounded-full transition-colors', on ? 'bg-primary' : 'bg-muted')}>
      <span className={cn('absolute top-0.5 size-5 rounded-full bg-background transition-all', on ? 'left-[18px]' : 'left-0.5')} />
    </span>
  )
}

/** 발음 음성 묶음 받기 (안드로이드): 받은 상태·크기, 받기·다시 받기, 진행 막대 (native/audioPack.ts) */
function AudioPackField() {
  const [st, setSt] = useState<Awaited<ReturnType<typeof packStatus>>>(null)
  const [m, setM] = useState<PackManifest | null | undefined>(undefined)
  const [prog, setProg] = useState<{ r: number; label: string } | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    void packStatus(true).then(setSt)
    void packManifest().then(setM)
  }, [])
  const have = PACK_KINDS.filter((k) => st?.kinds[k])
  const total = m ? m.packs.reduce((s, p) => s + p.bytes, 0) : 0
  const stale = !!m && have.some((k) => st?.kinds[k] !== m.version)
  const missing = m ? m.packs.filter((p) => !st?.kinds[p.kind]) : []
  const mb = (b: number) => `${Math.round(b / 1e6)}MB`
  const start = async (only?: PackKind[]) => {
    if (!m) return
    setErr('')
    setProg({ r: 0, label: '' })
    try {
      await downloadPacks(m, (r, label) => setProg({ r, label }), only)
      setSt(await packStatus(true))
    } catch (e) {
      setErr(String((e as Error)?.message ?? e))
    } finally {
      setProg(null)
    }
  }
  return (
    <div className="flex flex-col gap-2 text-[13px]">
      <span className="text-muted-foreground">
        {have.length === 0
          ? '아직 안 받았어요 · 지금은 인터넷으로 들려줘요'
          : `받아 둠: ${have.map((k) => PACK_LABEL[k]).join(' · ')} (${mb(st?.bytes ?? 0)})${stale ? ' · 새 음성이 있어요' : ''}`}
      </span>
      {prog ? (
        <div className="flex flex-col gap-1">
          <Progress value={prog.r} />
          <span className="text-muted-foreground tabular-nums">
            {prog.label ? `${prog.label} 받는 중` : '준비 중'} · {Math.round(prog.r * 100)}% (화면을 켜 두세요)
          </span>
        </div>
      ) : m === undefined ? (
        <span className="text-muted-foreground">받을 수 있는지 확인하는 중…</span>
      ) : !m ? (
        <span className="text-muted-foreground">지금은 받을 수 없어요 (인터넷 연결을 확인해 주세요)</span>
      ) : (
        <div className="flex flex-wrap gap-2">
          {(have.length === 0 || stale) && (
            <Button size="sm" onClick={() => void start()}>
              {have.length === 0 ? '전부 받기' : '새로 받기'} ({mb(total)})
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
      <span className="text-[12px] text-muted-foreground">와이파이에서 받기를 권해요. 받는 동안 앱을 닫지 마세요.</span>
    </div>
  )
}

/** 지금 나오는 곡과 「다음 곡」 */
function BgmNow() {
  const [, setTick] = useState(0)
  useEffect(() => onBgmChange(() => setTick((n) => n + 1)), [])
  const now = bgmNow()
  return (
    <div className="flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
      <span className="truncate">{now ? `🎵 ${now}` : '화면을 한 번 누르면 시작해요'}</span>
      <button className="shrink-0 rounded-full border px-3 py-1 font-semibold active:bg-muted" onClick={() => bgmNext()}>
        다음 곡
      </button>
    </div>
  )
}

/** 예전 시험 점수 칸: DET 평소·최고·본 달, TOEIC·본 달 → 어림 어휘량과 빠른 거르기 대상 수준 (srs/scoreLevel.ts) */
function ScoreInputs({ scores, onChange }: { scores: TestScores; onChange: (t: TestScores) => void }) {
  const num = (v: string) => (v.trim() === '' ? undefined : Number(v))
  const est = scoreEstimate(scores)
  const fast = est ? fastScreenLevels(est.words) : []
  const row = 'grid grid-cols-[4.5rem_1fr_1fr] items-center gap-2'
  return (
    <div className="flex flex-col gap-2">
      <div className={row}>
        <span className="text-sm font-semibold">DET</span>
        <Input type="number" inputMode="numeric" placeholder="그냥 봤을 때" value={scores.det ?? ''} onChange={(e) => onChange({ ...scores, det: num(e.target.value) })} />
        <Input type="number" inputMode="numeric" placeholder="최고점" value={scores.detBest ?? ''} onChange={(e) => onChange({ ...scores, detBest: num(e.target.value) })} />
      </div>
      <div className={row}>
        <span className="text-xs text-muted-foreground">본 달</span>
        <Input type="month" value={scores.detAt ?? ''} onChange={(e) => onChange({ ...scores, detAt: e.target.value || undefined })} className="col-span-2" />
      </div>
      <div className={row}>
        <span className="text-sm font-semibold">TOEIC</span>
        <Input type="number" inputMode="numeric" placeholder="점수" value={scores.toeic ?? ''} onChange={(e) => onChange({ ...scores, toeic: num(e.target.value) })} />
        <Input type="month" value={scores.toeicAt ?? ''} onChange={(e) => onChange({ ...scores, toeicAt: e.target.value || undefined })} />
      </div>
      {est && (
        <span className="text-xs leading-5 text-muted-foreground">
          {est.from.join(' · ')} → 어휘 약 {est.words.toLocaleString()}단어로 봐요 (믿는 정도 {Math.round(est.weight * 100)}%).
          {fast.length > 0 && ` 빠른 거르기 대상: ${fast.join('·')}`}
        </span>
      )}
    </div>
  )
}

function Toggle({ icon: Icon, label, hint, on, onChange }: { icon?: LucideIcon; label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  const help = useContext(HelpOn)
  return (
    <button className="flex items-start justify-between gap-4 text-left" aria-pressed={on} onClick={() => onChange(!on)}>
      <span className="flex flex-col gap-1">
        <span className="flex items-center gap-2 text-sm font-semibold">
          {Icon && <Icon className="size-4 text-primary" aria-hidden />}
          {label}
        </span>
        {hint && help && <span className="text-xs text-muted-foreground">{lines(hint)}</span>}
      </span>
      <Switch on={on} />
    </button>
  )
}

function Field({ icon: Icon, label, hint, children }: { icon?: LucideIcon; label: string; hint?: string; children: React.ReactNode }) {
  const help = useContext(HelpOn)
  return (
    <div className="flex flex-col gap-2">
      <span className="flex items-center gap-2 text-sm font-semibold">
        {Icon && <Icon className="size-4 text-primary" aria-hidden />}
        {label}
      </span>
      {hint && help && <span className="-mt-1 text-xs text-muted-foreground">{lines(hint)}</span>}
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
      <select
        value={value ?? ''}
        onChange={(e) => {
          const v = e.target.value || undefined
          onChange(v)
          speaker.setVoice(v)
        }}
        className="h-12 min-w-0 flex-1 rounded-md border bg-card px-4 text-[15px]"
        aria-label="발음 음성"
      >
        <option value="">자동{best ? ` (${best.name})` : ''}</option>
        {voices.map((v) => (
          <option key={v.name} value={v.name}>
            {stars(v.score)} {v.name} · {v.lang}
          </option>
        ))}
      </select>
      <Button variant="outline" className="shrink-0 pr-4 pl-3" onClick={() => void speaker.speak('Practice makes perfect. Every word counts.', rate)} aria-label="미리 듣기">
        <Volume2 /> 듣기
      </Button>
    </div>
  )
}
