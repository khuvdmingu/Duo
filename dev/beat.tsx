// 차례 도구 나란히 보기 (12/27): npm run dev 뒤 /dev/beat.html
//   한 판 끝 화면을 예전 판(모두 같은 때)과 새 판(불꽃 → 닿는 순간 숫자와 조각 → 글 → 통계 → 나머지)으로 나란히 돌린다. 앱 코드를 그대로 쓴다.
//   ?case=first 오늘 첫 판(기본), again 한 판 더, record 최고 기록, day1 처음 공부한 날
//   ?one=new 또는 old 한 판만 폰 크기로, ?at=700 그 시각(ms)에 멈춘 장면, ?light=1 밝은 화면
import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import '@/index.css'
import '@/fun/fun.css'
import { StudyDone, type StudySummary } from '@/features/study/Study'
import { TIERS, type Rank } from '@/srs/rank'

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

createRoot(document.getElementById('beat')!).render(ONE ? <One /> : <Pair />)
// 멈춘 장면 보기: 그 시각에 모든 움직임을 세운다
if (ONE && AT) setTimeout(() => document.getAnimations().forEach((a) => a.pause()), +AT)
