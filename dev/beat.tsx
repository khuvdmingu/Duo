// 차례 도구 나란히 보기 (12/27): npm run dev 뒤 /dev/beat.html
//   한 판 끝 화면을 예전 판(모두 같은 때)과 새 판(불꽃 → 닿는 순간 숫자와 조각 → 글 → 통계 → 나머지)으로 나란히 돌린다. 앱 코드를 그대로 쓴다.
//   ?case=first 오늘 첫 판(기본), again 한 판 더, record 최고 기록, day1 처음 공부한 날
//   ?one=parts 부품 모음(홈 숫자와 막대, 그래프, 출석 도장, 확신 걸기, 말투 고르기)
//   ?one=more&show=score|week|pack|deal 점수 연출, 이번 주 칸, 카드 팩 수준 맞히기, 카드 놓이기 (&tier=1 이면 승급)
//   ?one=new 또는 old 한 판만 폰 크기로, ?at=700 그 시각(ms)에 멈춘 장면, ?light=1 밝은 화면
import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import '@/index.css'
import '@/fun/fun.css'
import { StudyDone, type StudySummary } from '@/features/study/Study'
import { TIERS, type Rank } from '@/srs/rank'
import type { Settings } from '@/data/types'
import { Burst, Embers, forgetSeen, Fresh, Hero, Swap } from '@/components/beat/Beat'
import { HERO_HIT } from '@/components/beat/cue'
import { Progress } from '@/components/ui/progress'
import { BarChart } from '@/components/BarChart'
import { BetChip } from '@/fun/Bet'
import { TonePicker } from '@/fun/TonePicker'
import { AttendanceSheet } from '@/features/home/HomeSheets'
import { ScoreReveal } from '@/features/check/ScoreReveal'
import { StreakPlusPanel } from '@/fun/StreakPlusPanel'
import { PackLevelGuess } from '@/fun/Pack'
import type { StreakPlusState } from '@/fun/streakPlus'
import type { Word } from '@/data/types'

const Q = new URLSearchParams(location.search)
if (Q.get('light')) document.documentElement.dataset.theme = 'light'
const CASES = { first: '오늘 첫 판', again: '한 판 더', record: '최고 기록', day1: '처음 공부한 날' } as const
type Case = keyof typeof CASES
const CASE = (Q.get('case') ?? 'first') as Case
const ONE = Q.get('one')
const AT = Q.get('at')

const tier = TIERS[Math.min(2, TIERS.length - 1)]
const rank = (words: number): Rank => ({ words, low: words - 200, high: words + 200, nextProb: 0.3, cefr: 'B1', tier, next: TIERS[3] ?? null, toNext: 120, inTier: 0.6, det: null, top: null, topExact: null, place: null, measured: false, sinceCheck: null, checkDue: false, newSinceCheck: null })
const base: StudySummary = { rank: { before: rank(2140), after: rank(2152) }, intros: 0, cards: 24, correct: 21, newWords: 6, streak: 4, best: 9, firstToday: true, record: false }
const SUM: Record<Case, StudySummary> = {
  first: base,
  again: { ...base, firstToday: false },
  record: { ...base, streak: 10, best: 10, record: true },
  day1: { ...base, streak: 1, best: 1 },
}

function One() {
  const nop = () => {}
  return (
    <div className="h-dvh overflow-y-auto">
      <StudyDone s={SUM[CASE] ?? base} beat={ONE === 'new'} onExit={nop} onAgain={nop} />
    </div>
  )
}

/** 부품 모음: ?one=parts. 끝 화면 말고 차례 도구가 들어간 곳을 한 장에서 본다 */
function Parts() {
  const [n, setN] = useState(0)
  const [att, setAtt] = useState<number | null>(null)
  const [bet, setBet] = useState(false)
  const [tones, setTones] = useState<NonNullable<Settings['hypeTones']>>(['live'] as NonNullable<Settings['hypeTones']>)
  const [streak, setStreak] = useState(4)
  const bars = Array.from({ length: 14 }, (_, i) => ({ label: `${i + 1}`, value: Math.round(8 + 30 * Math.abs(Math.sin(i * 1.3))), detail: '' }))
  return (
    <div className="mx-auto flex max-w-[420px] flex-col gap-5 p-4">
      <h1 className="text-xl font-bold">차례 도구 부품 모음</h1>
      <div className="flex flex-wrap gap-2">
        <button className="rounded-full border px-3 py-1.5 text-sm" onClick={() => (forgetSeen(), setN(n + 1))}>
          처음부터 다시
        </button>
        <button className="rounded-full border px-3 py-1.5 text-sm" onClick={() => (setStreak(streak + 1), setN(n + 1))}>
          공부하고 돌아온 척 (+1)
        </button>
        <button className="rounded-full border px-3 py-1.5 text-sm" onClick={() => setAtt(7)}>
          출석 7번째
        </button>
        <button className="rounded-full border px-3 py-1.5 text-sm" onClick={() => setAtt(12)}>
          출석 12번째
        </button>
      </div>
      <section key={n} className="flex flex-col gap-4">
        <p className="text-lg font-bold">
          연속 학습 <Fresh k="dev.streak" value={streak} format={(x) => `${x}일`} />
        </p>
        <p className="text-sm text-muted-foreground">
          아는 단어{' '}
          <b className="text-foreground tabular-nums">
            <Fresh k="dev.known" value={2100 + streak * 9} kind="count" />
          </b>{' '}
          / 목표 3000개
        </p>
        <Progress value={streak / 10} className="h-3" grow={200} seen="dev.goal" />
        <Progress value={0.35 + streak / 40} grow={280} seen="dev.goal2" />
        <BarChart bars={bars} />
        <div className="relative flex justify-center py-6">
          <Hero on at={200} was={<span className="text-6xl">🔥</span>} className="flex size-28 items-center justify-center rounded-full bg-warning/12">
            <span className="text-6xl">🔥</span>
          </Hero>
          <Burst on at={200 + HERO_HIT} />
          <Embers on at={200 + HERO_HIT + 260} />
        </div>
        <p className="text-center text-4xl font-bold tabular-nums">
          <Swap on at={200 + HERO_HIT} from={`${streak - 1}일`} to={`${streak}일`} />
        </p>
      </section>
      <div className="flex items-center gap-3">
        <span className="text-sm">확신 걸기</span>
        <BetChip on={bet} locked={false} onToggle={() => setBet(!bet)} />
      </div>
      <TonePicker value={tones} onChange={setTones} face={false} onFace={() => {}} />
      {att !== null && <AttendanceSheet att={{ count: att, milestone: att === 7 }} streak={4} onClose={() => setAtt(null)} />}
    </div>
  )
}

/** 화면으로 못 본 것들: ?one=more&show=score|week|pack|deal */
function More() {
  const show = Q.get('show') ?? 'score'
  const [n, setN] = useState(0)
  const up = Q.get('tier') ? { ...rank(2600), tier: TIERS[3] ?? tier, measured: true } : { ...rank(2190), measured: true }
  const sp = { days: {}, freezes: 1 + (n % 2), wagerWins: 2, view: { wager: null, week: [true, true, n % 2 === 1, null, null, null, null], canPlace: false }, repair: null, events: ['쉬는 날 카드 1장을 받았어요.'] } as unknown as StreakPlusState
  const word = { id: 'abandon#verb', lemma: 'abandon', pos: 'verb', level: 'B2', ko: '버리다' } as unknown as Word
  return (
    <div className="mx-auto flex h-dvh max-w-[420px] flex-col gap-4 p-4">
      <div className="flex flex-wrap gap-2">
        {['score', 'week', 'pack', 'deal'].map((k) => (
          <a key={k} href={`?one=more&show=${k}`} className="rounded-full border px-3 py-1 text-sm">
            {k}
          </a>
        ))}
        <button className="rounded-full border px-3 py-1 text-sm" onClick={() => setN(n + 1)}>
          다시
        </button>
      </div>
      {show === 'score' && <ScoreReveal key={n} before={{ ...rank(2140), measured: true }} after={up} kind="study" delay={300} />}
      {show === 'week' && <StreakPlusPanel key={n} sp={sp} onChange={() => {}} />}
      {show === 'pack' && <PackLevelGuess key={n} word={word} index={1} count={5} onDone={() => {}} />}
      {show === 'deal' && (
        <div key={n} className="grid grid-cols-3 gap-2">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="fx-deal flex aspect-[3/4] items-center justify-center rounded-xl border bg-card" style={{ ['--i' as string]: i, ['--r' as string]: `${i % 2 ? 3 : -3}deg` }}>
              No.{i + 1}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Pair() {
  const [n, setN] = useState(0)
  const src = (one: string) => `?one=${one}&case=${CASE}${Q.get('light') ? '&light=1' : ''}${AT ? `&at=${AT}` : ''}&n=${n}`
  return (
    <div className="mx-auto flex max-w-[860px] flex-col gap-4 p-4">
      <h1 className="text-xl font-bold">한 판 끝 화면: 예전 판과 새 판</h1>
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(CASES) as Case[]).map((c) => (
          <a key={c} href={`?case=${c}${Q.get('light') ? '&light=1' : ''}`} className={`rounded-full border px-3 py-1.5 text-sm ${c === CASE ? 'bg-primary text-primary-foreground' : ''}`}>
            {CASES[c]}
          </a>
        ))}
        <button className="rounded-full border px-3 py-1.5 text-sm" onClick={() => setN(n + 1)}>
          다시 돌리기
        </button>
      </div>
      <div className="grid grid-cols-2 gap-4">
        {(['old', 'new'] as const).map((one) => (
          <div key={one} className="flex flex-col gap-2">
            <p className="text-sm font-semibold">{one === 'old' ? '예전 판 (모두 같은 때)' : '새 판 (차례로)'}</p>
            <iframe key={n} title={one} src={src(one)} className="h-[760px] w-full rounded-xl border" />
          </div>
        ))}
      </div>
    </div>
  )
}

createRoot(document.getElementById('beat')!).render(ONE === 'parts' ? <Parts /> : ONE === 'more' ? <More /> : ONE ? <One /> : <Pair />)
// 멈춘 장면 보기: 그 시각에 모든 움직임을 세운다
if (ONE && AT) setTimeout(() => document.getAnimations().forEach((a) => a.pause()), +AT)
