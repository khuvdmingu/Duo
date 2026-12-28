import { palText } from '@/components/clawd'
import { pressable } from '@/lib/press'
import { SceneArt } from '@/components/SceneArt'
import { useEffect, useState, type CSSProperties } from 'react'
import { Hero, Rise, useBeat } from '@/components/beat/Beat'
import { HERO_HIT } from '@/components/beat/cue'
import { ChevronRight, TrendingDown, TrendingUp, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { TopBar } from '@/components/TopBar'
import { Emoji } from '@/components/Emoji'
import { lines } from '@/components/Lines'
import { cn } from '@/lib/utils'
import { CHECK_NEW_WORDS, DET_MEAN, TIERS, computeRank, topPercentOfScore, type Rank } from '@/srs/rank'
import { GRADES, gradeIndexOf, newWordLevelsText, studyLevelOfGrade } from '@/srs/grades'
import { getKV, setKV } from '@/db/db'
import type { Level, Settings } from '@/data/types'
import { getSettings } from '@/srs/session'
import { speaker } from '@/speech/tts'
import { ro } from '@/features/check/scoreFx'

const GOAL_SCORE = 135

/** 결과 화면(학습·거르기·점검이 끝났을 때): 순위가 어떻게 바뀌었나 */
export function RankDelta({ before: prev, after }: { before: Rank | null; after: Rank }) {
  if (!after.measured)
    return <p className="text-meta text-muted-foreground">「어휘량 재기」를 한 번 하면 끝날 때마다 순위 변화가 보여요</p>
  // 처음 잰 거면 비교할 「전」이 없다 (안 잰 상태의 0단어와 비교해 +수천·승급으로 보이지 않게)
  const before = prev?.measured ? prev : null
  const up = before && after.tier.from > before.tier.from
  const down = before && after.tier.from < before.tier.from
  const dTop = before?.topExact != null && after.topExact != null ? Math.round((before.topExact - after.topExact) * 10) / 10 : null
  const dPlace = before?.place != null && after.place != null ? before.place - after.place : null
  const dWords = before ? after.words - before.words : null
  const rising = (dTop ?? dWords ?? 0) >= 0
  return (
    <div className="flex w-full flex-col gap-3 rounded-lg border bg-card p-4 text-left">
      {up && (
        <div className="flex items-center gap-3 rounded-lg bg-warning/15 px-3 py-2">
          <Emoji name="party-popper" className="size-8" />
          <span className="font-bold text-warning">{after.tier.name} 승급! {palText('키위가 메달 걸어 줬어요')}</span>
        </div>
      )}
      {down && <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">{lines(`${ro(after.tier.name)} 한 칸 내려왔어요. 복습 몇 판이면 금방 돌아가요.`)}</p>}
      <div className="flex items-center gap-3">
        <Emoji name={after.tier.emoji} className="size-12" />
        <div className="flex flex-1 flex-col">
          <span className="text-meta text-muted-foreground">
            {after.tier.name} {after.cefr}, 추정 {after.words.toLocaleString()}단어
            {dWords ? <b className={rising ? 'text-success' : 'text-danger'}> ({dWords > 0 ? '+' : ''}{dWords.toLocaleString()})</b> : null}
          </span>
          {after.topExact !== null ? (
            <span className="text-xl font-bold tabular-nums">
              {before?.topExact != null && before.topExact !== after.topExact && <span className="text-base font-semibold text-muted-foreground">상위 {before.topExact.toFixed(1)}% → </span>}
              <span className="text-primary">상위 {after.topExact.toFixed(1)}%</span>
            </span>
          ) : (
            <span className="text-body font-semibold">{after.next ? `${after.next.name}까지 ${after.toNext.toLocaleString()}단어` : ''}</span>
          )}
        </div>
      </div>
      {after.place !== null && (
        <p className="flex items-center gap-2 text-sm">
          {dPlace ? (rising ? <TrendingUp className="size-4 text-success" /> : <TrendingDown className="size-4 text-danger" />) : null}
          DET 응시자 1,000명 중 <b className="tabular-nums">{after.place}등</b>
          {dPlace ? <span className={rising ? 'text-success' : 'text-danger'}>({Math.abs(dPlace)}명{dPlace > 0 ? ' 제침' : '에게 잠깐 밀림'})</span> : dPlace === 0 ? <span className="text-muted-foreground">(그대로)</span> : null}
        </p>
      )}
    </div>
  )
}

/** 홈에 놓는 작은 카드: 등급 · 상위 % · 다음 등급까지 */
export function RankCard({ rank, onOpen, onMeasure }: { rank: Rank; onOpen: () => void; onMeasure: () => void }) {
  if (!rank.measured)
    return (
      <button onClick={onMeasure} className="flex items-center gap-3 rounded-lg border bg-card px-4 py-4 text-left active:scale-[0.99]">
        <SceneArt name="measure" className="h-12 w-16 max-w-none shrink-0 rounded-md" />
        <span className="flex flex-1 flex-col gap-1">
          <span className="text-body font-semibold">나는 상위 몇 %일까?</span>
          <span className="text-meta leading-5 text-muted-foreground">「어휘량 재기」를 한 번 하면 등급과 DET 응시자 중 상위 몇 %쯤인지 보여 줘요</span>
        </span>
        <ChevronRight className="size-5 text-muted-foreground" />
      </button>
    )
  return (
    <button onClick={onOpen} className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-4 text-left active:scale-[0.99]">
      <span className="flex items-center gap-3">
        <Emoji name={rank.tier.emoji} className="size-12" />
        <span className="flex flex-1 flex-col">
          <span className="text-meta text-muted-foreground">내 어휘 위치</span>
          <span className="text-lg font-bold">
            {rank.tier.name} <span className="text-body font-semibold text-muted-foreground">{rank.cefr}</span>
          </span>
        </span>
        {rank.top !== null && (
          <span className="flex flex-col items-end">
            <span className="text-meta text-muted-foreground">DET 응시자 중</span>
            <span className="text-xl font-bold text-primary tabular-nums">상위 {rank.top}%</span>
          </span>
        )}
      </span>
      {rank.checkDue && (
        <span {...pressable(onMeasure)} onClick={(e) => { e.stopPropagation(); onMeasure() }} className="rounded-lg bg-warning/15 px-3 py-2 text-meta font-semibold text-warning">
          {lines(`정기 점검할 때예요 (지난 점검 뒤 새 단어 +${rank.newSinceCheck ?? 0}개, ${rank.sinceCheck}일 전). 결과에 따라 순위가 오르거나 내려가요 ›`)}
        </span>
      )}
      {rank.next && (
        <span className="flex flex-col gap-1">
          <Progress label="이 등급에서 온 만큼" value={rank.inTier} className="h-2" grow={160} seen="rank.inTier" />
          <span className="flex justify-between text-meta text-muted-foreground">
            <span>추정 {rank.words.toLocaleString()}단어</span>
            <span>
              {rank.next.name}까지 <b className="text-foreground tabular-nums">{rank.toNext.toLocaleString()}</b>단어
            </span>
          </span>
          {/* 점 하나 대신 범위와 확률 (12/7) */}
          <span className="flex justify-between text-cap text-muted-foreground">
            <span className="tabular-nums">
              범위 {rank.low.toLocaleString()}–{rank.high.toLocaleString()}
            </span>
            {rank.nextProb !== null && <span className="tabular-nums">{rank.next.name}일 확률 {Math.round(rank.nextProb * 100)}%</span>}
          </span>
        </span>
      )}
    </button>
  )
}

/** 자세히: 등급 사다리, 상위 % 막대(나·목표·평균), 지난주 대비, 근거 */
export function RankScreen({ onExit, onMeasure }: { onExit: () => void; onMeasure: () => void }) {
  const [rank, setRank] = useState<Rank | null>(null)
  // 등급 그림이 내려앉은 뒤에 이름, 순위, 변화가 차례로 나온다 (12/27)
  const on = useBeat()
  const [goal, setGoal] = useState<Level[]>(['B2', 'C1'])
  const [difficulty, setDifficulty] = useState<Settings['newDifficulty']>('normal')
  useEffect(() => {
    void getSettings().then((s) => {
      setGoal(s.goalLevels)
      setDifficulty(s.newDifficulty)
    })
  }, [])
  useEffect(() => {
    void computeRank().then(setRank)
  }, [])
  if (!rank) return <p className="p-8 text-center text-muted-foreground">계산 중…</p>

  const goalTop = Math.round(topPercentOfScore(GOAL_SCORE))
  const meanTop = Math.round(topPercentOfScore(DET_MEAN))
  const dWords = rank.before ? rank.words - rank.before.words : 0
  const dTop = rank.before?.top != null && rank.top != null ? rank.before.top - rank.top : 0

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="내 어휘 위치" onBack={onExit} />
      <div className="flex flex-col gap-4 px-4 pb-8">
        <section className="flex flex-col items-center gap-2 py-4 text-center">
          <Hero on={on} at={60} className={cn(!on && 'motion-safe:animate-[pop_600ms_ease-out]')}>
            <Emoji name={rank.tier.emoji} className="size-28" />
          </Hero>
          <Rise on={on} at={60 + HERO_HIT}>
            <p className="text-3xl font-bold">
              {rank.tier.name} <span className="text-xl text-muted-foreground">{rank.cefr}</span>
            </p>
          </Rise>
          <Rise on={on} at={180 + HERO_HIT}>
            {rank.top !== null ? (
              <p className="text-body text-muted-foreground">
                어휘만 보면 DET 응시자 중 <b className="text-xl text-primary tabular-nums">상위 {rank.top}%</b>쯤
              </p>
            ) : (
              <p className="text-body text-muted-foreground">{lines('DET 응시자 대부분(B1 이상)보다 아래 구간이에요. 브론즈부터 순위가 나와요.')}</p>
            )}
          </Rise>
          {rank.before && (dWords !== 0 || dTop !== 0) && (
            <p
              className={cn('flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold', dWords >= 0 ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground', on && (dWords >= 0 ? 'bt-pop' : 'bt-rise'))}
              style={on ? ({ '--at': 340 + HERO_HIT } as CSSProperties) : undefined}
            >
              {dWords >= 0 ? <TrendingUp className="size-4" aria-hidden /> : <TrendingDown className="size-4" aria-hidden />}
              {rank.before.day.slice(5).replace('-', '/')}보다 {dWords >= 0 ? '+' : ''}
              {dWords.toLocaleString()}단어{dTop > 0 ? `, 상위 ${dTop}%p 올라감` : ''}
            </p>
          )}
        </section>

        <GradeSection
          words={rank.words}
          manual={rank.manual}
          goal={goal}
          difficulty={difficulty}
          onSet={async (label) => {
            const cur = await getKV<Partial<Settings>>('settings', {})
            await setKV('settings', { ...cur, myGrade: label ?? undefined })
            setRank(await computeRank())
          }}
        />

        {rank.top !== null && <PercentBar me={rank.top} goal={goalTop} mean={meanTop} />}

        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-muted-foreground">등급 사다리 (추정 어휘량, 5,000단어 기준)</h3>
          <ul className="overflow-hidden rounded-lg border bg-card">
            {[...TIERS].reverse().map((t, i, arr) => {
              const upper = arr[i - 1]?.from
              const mine = t.key === rank.tier.key
              return (
                <li key={t.key} className={cn('flex items-center gap-3 border-b px-4 py-3 last:border-b-0', mine && 'bg-secondary/60')}>
                  <Emoji name={t.emoji} className={cn('size-8', !mine && rank.words < t.from && 'opacity-40 grayscale')} />
                  <span className="flex flex-1 flex-col">
                    <span className={cn('text-body font-semibold', mine && 'text-primary')}>
                      {t.name} <span className="text-meta font-normal text-muted-foreground">{t.cefr}</span>
                    </span>
                    <span className="text-meta text-muted-foreground tabular-nums">
                      {t.from.toLocaleString()}
                      {upper ? `–${(upper - 1).toLocaleString()}` : '+'}단어
                    </span>
                  </span>
                  {mine && <span className="text-meta font-semibold text-primary">지금 여기</span>}
                </li>
              )
            })}
          </ul>
          {rank.next && (
            <p className="text-sm text-muted-foreground">
              {rank.next.name}({rank.next.cefr})까지 <b className="text-foreground">{rank.toNext.toLocaleString()}단어</b>.
              <br />
              아는 단어가 늘거나 「어휘량 재기」 결과가 오르면 같이 올라가요.
            </p>
          )}
        </section>

        {/* 12/19: 한 줄 단추에 괄호 설명까지 넣어 글이 단추 밖으로 넘쳐 잘리던 것 → 제목과 설명 두 줄 */}
        <Button variant="outline" onClick={onMeasure} className="h-auto flex-col gap-0.5 py-3 whitespace-normal">
          <span>{rank.sinceCheck === null ? '어휘량 재기' : '정기 점검하기'}</span>
          {rank.sinceCheck !== null && (
            <span className="text-cap leading-4 font-normal text-balance text-muted-foreground">
              {rank.sinceCheck}일 전에 쟀고, 그 뒤 새 단어 {rank.newSinceCheck ?? 0}개. 새 단어 {CHECK_NEW_WORDS}개쯤 늘면 권해요
            </span>
          )}
        </Button>

        <section className="flex flex-col gap-2 rounded-lg border p-4 text-meta leading-5 text-muted-foreground">
          <p className="font-semibold text-foreground">계산 방법</p>
          {/* 12/19: 한 문장에 여러 갈래를 쉼표로 잇던 것을 짧은 문장으로 나눠 줄마다 한 문장 */}
          <p>
            {lines(
              [
                '추정 어휘량은 단어마다 「지금 알 확률」을 더한 값이에요.',
                '배운 단어는 기억 곡선(FSRS-7)으로 지금 떠올릴 확률을 써요.',
                '막 배운 단어는 조금만 치고, 기억이 일주일 갈 만큼 단단해지면 한 개로 쳐요.',
                '「알아요」로 뺀 단어는 확인을 통과한 비율을 써요.',
                '거르기에서 「모름」 한 단어는 낮게 쳐요.',
                '아직 모르는 단어는 내 실력 모델이나 어휘량 재기 결과로 계산해요.',
                '거르기로 단어를 훑을수록 범위가 좁아져요.',
                '복습을 빼먹으면 내려가요.',
                '어휘량 재기는 X_Lex처럼 「아는 비율 − 가짜 단어에 안다고 한 비율」로 채점해요.',
                'Oxford 5000을 5,000단어 기준으로 맞춰요.',
                '등급은 수준별 어휘량 연구(Milton & Alexiou, 2009)를 따라요.',
                '상위 %는 DET 공식 기술 문서에 나온 2023년 응시자 약 10만 명의 점수 분포를 따라요.',
              ].join('\n'),
            )}
          </p>
          <p>
            {lines('어휘만 보고 「비슷한 DET 점수」를 짐작한 값이라 실제 점수와 다를 수 있어요. DET는 읽기, 듣기, 쓰기, 말하기를 모두 봐요. 응시자도 주로 유학 준비생이라, 일반 인구 중 순위는 아니에요.')}
          </p>
        </section>
      </div>
    </div>
  )
}

/** 상위 % 막대: 왼쪽이 하위, 오른쪽이 상위. 나 · 목표 135 · 응시자 평균 표시 */
function PercentBar({ me, goal, mean }: { me: number; goal: number; mean: number }) {
  const pos = (top: number) => `${Math.min(98, Math.max(2, 100 - top))}%`
  return (
    <section className="flex flex-col gap-2 rounded-lg border bg-card px-4 pt-4 pb-4">
      <h3 className="text-sm font-semibold">DET 응시자 중 내 위치</h3>
      <div className="relative mt-8 mb-8 h-3 rounded-full bg-gradient-to-r from-muted via-secondary to-primary/70">
        <Marker left={pos(mean)} label={`평균 ${Math.round(DET_MEAN)}점`} tone="muted" below />
        <Marker left={pos(goal)} label={`목표 135, 상위 ${goal}%`} tone="warning" />
        <Marker left={pos(me)} label={`나, 상위 ${me}%`} tone="primary" below />
      </div>
      <p className="flex justify-between text-xs text-muted-foreground">
        <span>하위</span>
        <span>상위</span>
      </p>
    </section>
  )
}

function Marker({ left, label, tone, below }: { left: string; label: string; tone: 'primary' | 'warning' | 'muted'; below?: boolean }) {
  const color = tone === 'primary' ? 'bg-primary text-primary-foreground' : tone === 'warning' ? 'bg-warning text-background' : 'bg-muted text-muted-foreground'
  return (
    <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left }}>
      <div className={cn('size-4 rounded-full border-2 border-background', tone === 'primary' ? 'bg-primary' : tone === 'warning' ? 'bg-warning' : 'bg-muted-foreground')} />
      {/* 이름표는 자리만큼 안쪽으로 당긴다: 오른쪽 끝(상위 11%)이면 왼쪽으로 펼쳐 화면 밖으로 안 나간다 (12/23) */}
      <span className={cn('absolute left-1/2 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold', color, below ? 'top-6' : 'bottom-6')} style={{ transform: `translateX(-${left})` }}>{label}</span>
    </div>
  )
}

/** 어휘 등급 10단계: 칸을 누르면 그 등급에서 할 수 있는 것과 예문 (예문 뜻은 눌러야 보임) */
function GradeSection({ words, manual, onSet, goal, difficulty }: { words: number; manual?: string; onSet: (label: string | null) => void; goal: Level[]; difficulty?: Settings['newDifficulty'] }) {
  const startText = (label: string) => newWordLevelsText(studyLevelOfGrade(label) ?? 'B2', goal, difficulty)
  const mine = gradeIndexOf(words)
  const [sel, setSel] = useState(mine)
  const [showKo, setShowKo] = useState(false)
  const g = GRADES[sel]
  const next = GRADES[sel + 1]
  // 글자를 키우면 이름 열 개가 한 줄에 붙어 버린다 → 다섯씩 두 줄 (12/22)
  const [twoRows] = useState(() => parseFloat(getComputedStyle(document.documentElement).fontSize) > 17 || window.innerWidth < 480)
  const state = sel === mine ? 'mine' : sel < mine ? 'past' : 'ahead'
  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-card p-4 break-keep">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold">어휘 등급</h3>
        <span className="text-meta text-muted-foreground">
          10단계 중 <b className="text-foreground tabular-nums">{mine + 1}</b>단계
        </span>
      </div>
      {/* 10칸 사다리: 지나온 칸은 채우고, 지금 칸은 진하게 */}
      <div className={cn('grid gap-1', twoRows ? 'grid-cols-5 gap-y-2' : 'grid-cols-10')} role="tablist" aria-label="어휘 등급 10단계">
        {GRADES.map((x, i) => (
          <button
            key={x.label}
            role="tab"
            aria-selected={i === sel}
            onClick={() => {
              setSel(i)
              setShowKo(false)
            }}
            className="flex min-h-11 flex-col items-center justify-center gap-1 py-1"
          >
            <span
              className={cn(
                'h-2 w-full rounded-full transition-colors',
                i < mine ? 'bg-primary/45' : i === mine ? 'bg-primary' : 'bg-muted',
                i === sel && 'outline-2 outline-offset-2 outline-primary',
              )}
            />
            <span className={cn('text-cap leading-4 tabular-nums', i === sel ? 'font-bold text-foreground' : 'text-muted-foreground')}>{x.label}</span>
          </button>
        ))}
      </div>
      <div key={sel} className="card-in flex flex-col gap-2 rounded-lg bg-secondary/50 p-4">
        {/* 12/12 등급 그림: 클로드가 그 등급에서 하는 일, 화분이는 등급마다 자란다 */}
        <img
          src={`${import.meta.env.BASE_URL}img/grade/${sel}.webp`}
          alt=""
          className="mb-1 aspect-[16/9] w-full rounded-md object-cover"
          onError={(e) => (e.currentTarget.style.display = 'none')}
        />
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-primary px-3 py-0.5 text-sm font-bold text-primary-foreground">{g.label}</span>
          <span className="text-body font-semibold">{g.title}</span>
        </div>
        <p className="text-meta font-semibold text-muted-foreground">
          {state === 'mine'
            ? next
              ? `지금 내 등급, ${next.label}까지 ${(next.from - words).toLocaleString()}단어`
              : '지금 내 등급, 가장 높은 등급'
            : state === 'past'
              ? '지나온 등급'
              : `앞으로 갈 등급, ${(g.from - words).toLocaleString()}단어 남음`}
        </p>
        <p className="text-body leading-6">{g.can}</p>
        {g.det && <p className="text-meta text-muted-foreground">{g.det}</p>}
        {/* 내 수준 직접 정하기: 이 등급으로 → 내 어휘 위치와 새 단어 시작 수준이 바뀐다 */}
        <div className="flex flex-wrap items-center gap-2">
          {manual === g.label ? (
            <span className="rounded-full border border-primary/50 px-3 py-1 text-cap font-semibold text-primary">직접 정한 내 수준, 새 단어 {startText(g.label)}</span>
          ) : (
            <button className="tap-44 rounded-full border px-3 py-1 text-cap font-semibold active:bg-muted" onClick={() => onSet(g.label)}>
              이 등급을 내 수준으로, 새 단어 {startText(g.label)}
            </button>
          )}
          {manual && (
            <button className="tap-44 text-cap font-semibold text-muted-foreground underline-offset-4 hover:underline" onClick={() => onSet(null)}>
              자동(어휘량 재기)으로 되돌리기
            </button>
          )}
        </div>
        <div className="mt-1 flex flex-col gap-1 rounded-md bg-card p-3">
          <div className="flex items-start gap-2">
            <p lang="en" className="flex-1 font-word text-body leading-6">{g.example.en}</p>
            <button aria-label="예문 듣기" className="-mt-3 -mr-2 grid size-12 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-muted" onClick={() => void speaker.speak(g.example.en)}>
              <Volume2 className="size-5" />
            </button>
          </div>
          {showKo ? (
            <p className="text-meta leading-5 text-muted-foreground">{g.example.ko}</p>
          ) : (
            <button className="tap-44 self-start text-meta font-semibold text-primary" onClick={() => setShowKo(true)}>
              뜻 보기
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
