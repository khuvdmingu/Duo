import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { TopBar } from '@/components/TopBar'
import { Emoji } from '@/components/Emoji'
import { KiwiStage } from '@/components/KiwiStage'
import { palText } from '@/components/clawd'
import { lines } from '@/components/Lines'
import { cn } from '@/lib/utils'
import { RecallExample } from './RecallExample'
import './guide.css'

/*
 * 정보 → 「학습 알고리즘 알아보기」: 앱이 언제·어떤 카드를 내는지 쉬운 말로.
 * 숫자는 실제 설정과 같게 (srs/scheduler.ts 목표 기억률 뜻 90%·빈칸 듣기 80%·최대 365일, grading.ts 「바로 앎」 2.5초·4초,
 * graduate.ts 거르기 확인 7~10일·졸업 33일·시험 전 3주, session.ts 자꾸 틀리는 단어 4번·밀린 날 새 단어 줄이기,
 * Study.tsx 3연속 오답·6연속 정답, insights.ts 숙련도 30·120일, yesno.ts 빠른 거르기 20개·흔한 절반,
 * progress.ts 목표 5일 전부터 새 단어 10개, rank.ts 안정도 7일까지 조금만 치기). 바꾸면 여기도 고친다.
 * 12/20: 사용자 「학습 알고리즘 내용 업데이트, FSRS 가 뭔지도」 — 그동안 바뀐 것과 FSRS 설명을 넣었다.
 * 12/23: 「복습하고 며칠 지나면」 눈금(RecallExample.tsx, 숫자는 스케줄러로 굴린 값). 눈금과 어긋나던 두 곳도 고쳤다 —
 * 기억 안정도 풀이(FSRS-7 에서는 「90% 까지 걸리는 날」이 아니다: 안정도 3.9일인 카드가 4.8일, 10.9일인 카드가 26일),
 * 간격 사다리(「알았음」만 고르면 5일, 26일, 92일, 293일. 전에는 1일, 3일, 1주, 3주, 2달이었다).
 */
export function GuideScreen({ onExit }: { onExit: () => void }) {
  // 설정 화면의 스크롤 위치를 이어받지 않게 맨 위부터
  // 중괄호로 감싸 아무것도 돌려주지 않게: 요즘 크롬·웹뷰는 scrollTo 가 Promise 를 돌려줘서, 그대로 두면 React 가 정리 함수로 착각해 화면을 닫을 때 앱이 멈춘다 (12/8 빈 화면)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="학습 알고리즘 알아보기" onBack={onExit} />
      <div className="flex flex-col gap-4 px-4 pb-10">
        <div className="relative">
          <KiwiStage count={2} pool="study" height={84} />
        </div>
        <p className="text-body leading-7">
          {lines(palText('이 앱은 「잊기 직전에 다시 보기」로 단어를 오래 남겨요. 키위가 그 원리를 하나씩 알려 줄게요.'))}
        </p>

        <Section emoji="brain" title="잊기 직전에 다시 보면 오래 남아요">
          <p>{lines('새로 본 단어는 하루만 지나도 꽤 많이 잊어요. 그런데 잊어 갈 즈음 다시 떠올리면 다음엔 더 천천히 잊어요.')}</p>
          <ForgettingCurve />
          <p>{lines('그래서 복습할수록 간격이 점점 길어져요.')}</p>
        </Section>

        <Section emoji="calendar" title="다음 복습 날은 FSRS가 정해요">
          <p>{lines('FSRS는 많은 사람의 실제 복습 기록으로 맞춘 공개 간격 반복 알고리즘이에요(Free Spaced Repetition Scheduler). Anki 같은 단어장 앱에서도 써요. 이 앱은 FSRS-7 모델을 써요.')}</p>
          <Rows
            rows={[
              ['brain', '떠올릴 확률', '지금 이 단어를 떠올릴 수 있을 확률이에요. 시간이 지날수록 내려가요'],
              ['chart-increasing', '기억 안정도', '기억이 얼마나 오래 가는지를 날 수로 나타낸 값이에요. 맞힐수록 커지고, 클수록 천천히 잊어요'],
              ['high-voltage', '난이도', '이 단어가 나한테 얼마나 어려운지예요. 자주 틀리면 올라가고 간격이 덜 늘어요'],
            ]}
          />
          <p>{lines('답할 때마다 이 셋을 고쳐 적고, 떠올릴 확률이 목표까지 떨어질 즈음 다시 내요. 목표는 뜻 카드 90%, 빈칸 문장과 듣기 카드 80%예요.\n빈칸과 듣기는 조금 덜 자주 나오는 대신, 목표 날짜가 있으면 시험 전 3주 안에 한 번은 꼭 나와요.')}</p>
          <RecallExample />
          <Note>{lines('아래쪽 숫자 사이가 처음엔 좁고 뒤로 갈수록 넓어요. 처음 며칠에 빨리 잊고 그 뒤로는 천천히 잊어서예요. 그래서 목표가 80%인 빈칸, 듣기 카드는 뜻 카드보다 훨씬 늦게 다시 나와요.')}</Note>
          <Ladder steps={['오늘', '5일', '26일', '3달', '10달']} />
          <Note>{lines('뜻 카드에서 「알았음」만 고르면 이렇게 늘어나요. 「겨우」나 「몰랐음」이 섞이면 더 짧아지고, 가장 길면 1년이에요.')}</Note>
        </Section>

        <Section emoji="bullseye" title="채점은 세 가지예요">
          <Rows
            rows={[
              ['check-mark-button', '알았음', '간격이 크게 늘어요. 뜻을 2.5초 안에 넘기면(빈칸은 4초 안에 맞히면) 「바로 앎」으로 더 크게 늘어요. 처음 두 번은 빨라도 「알았음」까지만이에요'],
              ['light-bulb', '겨우', '간격이 조금만 늘어요. 힌트를 쓰면 맞혀도 여기까지예요'],
              ['eyes', '몰랐음', '1분 뒤, 10분 뒤에 다시 나와요. 판이 먼저 끝나면 채점 없이 한 번 더 보고, 채점은 다음 공부에서 해요'],
            ]}
          />
        </Section>

        <Section emoji="bullseye" title="뜻이 여러 개인 단어는 대표 뜻부터">
          <p>{lines('한 단어에 뜻이 여러 개여도 처음에는 가장 많이 쓰는 뜻 하나만 외워요. 뜻을 다 외우려고 하면 진도가 늦어지고, 시험에 자주 나오는 것은 대부분 첫 뜻이에요.')}</p>
          <Rows
            rows={[
              ['check-mark-button', '채점', '①번 뜻을 떠올렸으면 「알았음」이에요. 다른 뜻까지 떠올리지 못해도 괜찮아요. 그래서 카드 뒷면에는 다른 뜻이 접혀 있어요'],
              ['seedling', '새 단어 순서', '같은 수준 안에서는 실제로 많이 쓰이는 단어부터 나와요'],
              ['chart-increasing', '나머지 뜻', '목표 진도를 채우면 그때부터 나머지 뜻을 자주 쓰는 것부터 하나씩 물어요. 드물게 쓰는 뜻은 묻지 않아요'],
              ['calendar', '복습', '물어서 생긴 「다른 뜻」 카드는 하루 열두 장까지만 나오고, 새 단어 수를 줄이지 않아요. 대표 뜻보다 느슨하게(기억률 80%) 복습해요'],
            ]}
          />
          <Note>{lines('나머지 뜻을 바로 배우고 싶으면 설정의 「퀴즈, 카드」에서 「나머지 뜻 물어보기」를 「지금부터」로 바꿔요. 한 뜻만 따로 외우려면 뜻 목록에서 「+ 이 뜻도 외우기」를 눌러요.')}</Note>
        </Section>

        <Section emoji="memo" title="품사가 여러 개인 단어">
          <p>{lines('영어는 같은 단어가 자리에 따라 명사도 되고 동사도 돼요. 우리말은 「대답」, 「대답하다」처럼 끝이 달라지지만 영어는 모양이 그대로라, 품사는 문장 속 자리로 익혀야 해요.')}</p>
          <Rows
            rows={[
              ['eyes', '앞면의 품사 표', '품사가 둘 이상인 단어만 카드 앞면에 지금 묻는 품사가 보여요. 표가 보이면 다른 품사로도 쓰이는 단어예요'],
              ['check-mark-button', '채점', '떠올린 뜻이 품사만 다르면(대답, 대답하다) 「알았음」이에요. 뜻 자체가 다르면(요금, 청구하다) 묻는 품사의 뜻을 맞혀야 해요'],
              ['light-bulb', '한 번 묻기', '목표 진도를 채운 뒤에는, 대표 뜻이 7일 넘게 버틴 단어의 다른 품사 뜻을 한 번만 물어요. 알면 그걸로 끝이고, 모르면 그 뜻만 묻는 카드가 내일부터 나와요. 하루에 열 번까지만 물어요'],
              ['memo', '빈칸 문장', '아는 것으로 확인된 다른 품사는 빈칸 문장에도 돌아가며 나와요. 그때는 위의 한글 뜻도 그 품사의 뜻으로 바뀌어요'],
              ['seedling', '품사만 다른 짝', '「확인하다」와 「확인」처럼 뜻이 같은 짝은 한쪽을 익힌 뒤 다른 쪽을 한 번 물어요. 알면 아는 단어로 빼고 한 달 뒤에 한 번 더 확인해요'],
            ]}
          />
          <Note>{lines('묻는 것이 번거로우면 설정의 「퀴즈, 카드」에서 「나머지 뜻 물어보기」를 꺼요. 앞면의 품사 표는 그대로 보여요.')}</Note>
        </Section>

        <Section emoji="seedling" title="새 단어는 이렇게 익혀요">
          <Rows
            rows={[
              ['open-book', '① 훑기', '뜻을 가린 채 보고 「알 것 같아요 / 모르겠어요」를 골라요'],
              ['memo', '② 떠올리기', '한 바퀴(기본 20개)가 끝나면 섞어서 뜻을 떠올려요'],
              ['headphone', '③ 쓰기, 듣기', '뜻을 두 번쯤 맞혀 나흘은 기억할 만해지면, 다음 날부터 빈칸 문장, 듣고 쓰기 카드가 열려요. 뜻이 먼저라 같은 날 겹치면 뜻 카드부터 내요. 철자는 처음엔 맞는 철자 고르기, 그다음 직접 쓰기예요. 틀리면 어느 글자를 고칠지 짚어 줘요'],
            ]}
          />
        </Section>

        <Section emoji="high-voltage" title="지금 내 상태에 맞춰 골라요">
          <p>{lines('3번 연달아 틀리면 숨 고르기로 쉬운 카드를 하나 내요. 6번 연달아 맞히면 어려운 카드로 도전해요.')}</p>
          <p>{lines('같은 단어의 다른 카드는 하루에 하나만 내요. 몰아서 보면 금방 잊으니까요.')}</p>
        </Section>

        <Section emoji="fire" title="자꾸 틀리는 단어">
          <p>{lines('한 단어를 4번 잊으면 「자꾸 틀리는 단어」로 알려 줘요. 연상 문장을 적거나 다른 예문을 보면 도움이 돼요.')}</p>
        </Section>

        <Section emoji="chart-increasing" title="숙련도 3단계">
          <Rows
            rows={[
              ['seedling', '외우는 중', '다음 복습까지 30일 이하'],
              ['gem-stone', '익숙해짐', '31~120일'],
              ['trophy', '익힘', '121일 넘게 버텨요'],
            ]}
          />
          <Note>복습 날을 넘기면 「재도전」으로 따로 모아 보여 줘요.</Note>
        </Section>

        <Section emoji="check-mark-button" title="아는 단어 거르기, 어휘량 재기">
          <p>{lines('거르기는 뜻을 떠올린 뒤 뒤집어서 직접 채점해요. 맞힌 단어만 빼고, 7~10일 뒤 뜻 카드로 한 번 확인해요(확인할 카드가 많으면 길어야 4주 안에 나눠서). 확인을 맞히면 33일쯤 뒤 한 번 더 보고 졸업해요.')}</p>
          <p>{lines('어휘량 재기엔 가짜 단어가 섞여 있어요. 가짜를 「안다」고 한 만큼 점수를 깎아서 부풀지 않게 해요(Meara 방식). 「안다」고 한 단어 중 오래 망설였거나 드문 단어의 뜻을 더 많이 물어서, 「본 적만 있는 단어」를 걸러요.')}</p>
          <p>{lines('거의 다 아는 수준은 빠른 거르기로 20개만 확인하고, 다 맞히면 나머지를 한꺼번에 빼요. 하나 틀리면 10개를 더 물어요. 수준 전체가 안 되면 그 수준의 흔한 단어 절반만 따로 봐요.')}</p>
          <Note>한꺼번에 뺀 단어도 5개에 하나는 나중에 뜻 카드로 확인해요. 거의 틀림없이 아는 아주 쉬운 단어는 묻지 않아요. 확인에서 많이 틀리면 그 수준을 다시 하나씩 거르자고 알려 줘요.</Note>
        </Section>

        <Section emoji="1st-place-medal" title="내 어휘 위치">
          <p>{lines('아는 단어 수로 등급을 정하고(Milton & Alexiou, 2009), DET 응시자 중 몇 %쯤인지 보여 줘요. 새 단어를 100개쯤 배우거나 30일이 지나면 「어휘량 재기」를 권해요. 다시 재면 결과에 따라 오르거나 내려가요.')}</p>
          <p>{lines('막 배운 단어는 조금만 치고, 기억이 일주일 갈 만큼 단단해지면 한 개로 쳐요.')}</p>
        </Section>

        <Section emoji="bell" title="하루 몫과 시간대">
          <p>{lines('목표일까지 남은 단어를 남은 날로 나눠 하루 몫을 정해요. 그걸 출근길, 점심, 퇴근길로 고르게 나눠요.')}</p>
          <p>{lines('하루 새 단어가 「자동」이면 목표 5일 전부터는 10개만 내요. 그때 새로 배운 단어는 목표일까지 단단해지기 어려워서, 복습에 힘을 써요.')}</p>
          <p>{lines('복습이 밀린 날은 하루 공부 시간에 맞춰 새 단어를 줄여요. 하루에 다 못 볼 만큼 밀리면, 아직 떠올릴 확률이 높은 카드부터 내요. 같은 시간에 더 많은 단어를 건지려고요.')}</p>
        </Section>

        <Section emoji="wrapped-gift" title="나한테 맞춰 가는 학습">
          <p>{lines('내 답 기록으로 단어마다 「내가 알 확률」을 계산해요(라쉬 모형). 목표 수준 안에서 알 확률 45~90%인 조금 어려운 단어부터 내고, 이미 알 것 같은 단어는 뒤로 미뤄요. 목표보다 쉬운 수준은 목표 단어를 다 낸 뒤에 나와요.')}</p>
          <p>{lines('같은 수준 안에서도 흔한 단어와 드문 단어는 달라서, 단어마다 얼마나 자주 쓰이는지(빈도)도 같이 봐요.')}</p>
          <p>{lines('주제, 품사별로 약한 묶음은 더 먼저 내요. 시간대마다 보통 푸는 만큼 시작 개수를 맞추고, 한 판에서 지치는 지점을 넘기면 쉬자고 알려 줘요.')}</p>
          <p>{lines('「알아요」로 뺀 단어도 진짜 아는지 확인해요. 틀리면 다시 외울 단어로 옮기고 기록에 남겨요. 아직 확인 전인 「알아요」는 지금까지의 확인 통과율만큼만 아는 것으로 쳐요.')}</p>
          <Note>통계 「내 패턴」에서 볼 수 있어요. 복습 간격(FSRS)은 아직 모두에게 같은 기본값을 써요. 답 기록이 넉넉히 쌓이면 내 기억 속도에 맞추는 것도 넣을 거예요. 기록은 이 폰 안에서만 써요.</Note>
        </Section>

        <Section emoji="bullseye" title="다른 연습도 약한 곳부터">
          <Rows
            rows={[
              ['memo', '문장 만들기', '틀린 곳을 관사, 전치사, 시제, 어순 같은 문법 지점으로 나눠 세고, 자주 틀리는 지점이 든 문장을 더 내요. 잘하면 조각 놓기에서 직접 쓰기까지 단이 올라가요'],
              ['headphone', '귀 훈련', '헷갈리는 소리 짝을 먼저 진단하고, 약한 짝부터 쉬운 단계에서 어려운 단계로 올라가요'],
              ['card-index-dividers', '오답노트', '틀린 철자, 헷갈린 뜻, 비슷한 단어를 단어별로 묶어요. 다음 날부터 힌트 없이 맞히면 「고쳤어요」가 돼요'],
            ]}
          />
        </Section>
      </div>
    </div>
  )
}

function Section({ emoji, title, children }: { emoji: string; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-4">
      <div className="flex items-center gap-3">
        <Emoji name={emoji} className="size-9" />
        <h2 className="text-md font-bold">{title}</h2>
      </div>
      <div className="flex flex-col gap-3 text-note leading-6 text-foreground/90">{children}</div>
    </section>
  )
}

function Note({ children }: { children: ReactNode }) {
  return <p className="text-cap leading-5 text-muted-foreground">{children}</p>
}

function Rows({ rows }: { rows: [string, string, string][] }) {
  return (
    <div className="flex flex-col gap-2">
      {rows.map(([e, k, v]) => (
        <div key={k} className="flex items-start gap-3 rounded-md bg-muted/60 px-3 py-2">
          <Emoji name={e} className="mt-0.5 size-6" />
          <div className="flex flex-col">
            <span className="text-note font-semibold">{k}</span>
            <span className="text-meta leading-5 text-muted-foreground">{v}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

/** 화면에 들어왔나 (한 번 들어오면 계속 참). 재 볼 수 없는 곳에선 바로 참 → 그림이 숨은 채 남지 않는다 */
function useSeen<T extends Element>() {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { threshold: 0.4 })
    io.observe(el)
    return () => io.disconnect()
  }, [seen])
  return [ref, seen] as const
}

const at = (ms: number, dur?: number) => ({ '--at': `${Math.round(ms)}ms`, ...(dur ? { '--dur': `${Math.round(dur)}ms` } : {}) }) as CSSProperties

/** 복습 간격 사다리 (예시) */
function Ladder({ steps }: { steps: string[] }) {
  const [ref, seen] = useSeen<HTMLDivElement>()
  return (
    <div ref={ref} className={cn('guide-draw flex flex-wrap items-center gap-1.5', seen && 'guide-on')}>
      {steps.map((s, i) => (
        <span key={s} className="guide-step flex items-center gap-1.5" style={at(i * 110 + i * i * 28)}>
          {i > 0 && <span className="text-muted-foreground">→</span>}
          <span className={i === 0 ? 'rounded-full bg-primary px-2.5 py-0.5 text-cap font-semibold text-primary-foreground' : 'rounded-full bg-secondary px-2.5 py-0.5 text-cap font-semibold text-secondary-foreground'}>{s}</span>
        </span>
      ))}
    </div>
  )
}

/** 잊는 곡선: 복습할 때마다 다시 100%로 오르고, 다음엔 더 천천히 떨어진다 */
function ForgettingCurve() {
  const [ref, seen] = useSeen<SVGSVGElement>()
  const W = 300
  const H = 120
  const x = (d: number) => 24 + (d / 30) * (W - 36)
  // 세로는 75~100% 만: 0% 부터 그리면 오르내림이 위쪽에 납작하게 붙어 안 보였다 (12/22)
  const LOW = 0.75
  const y = (r: number) => 12 + ((1 - r) / (1 - LOW)) * (H - 36)
  // 복습 시점(일)과 그때마다 길어지는 안정도
  const reviews = [0, 2, 7, 18]
  const stab = [1.5, 5, 13, 40]
  const segs = reviews.map((t0, i) => {
    const t1 = reviews[i + 1] ?? 30
    const pts: string[] = []
    for (let t = t0; t <= t1 + 1e-9; t += 0.25) pts.push(`${x(t).toFixed(1)},${y(Math.pow(1 + (t - t0) / (9 * stab[i]), -1)).toFixed(1)}`)
    return pts.join(' ')
  })
  // 하루를 80ms 로: 복습할수록 선이 더 오래 이어지는 게 보인다
  const DAY = 80
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className={cn('guide-draw w-full', seen && 'guide-on')} role="img" aria-label="복습할수록 천천히 잊는 곡선">
      <line x1={24} y1={y(0.9)} x2={W - 8} y2={y(0.9)} stroke="var(--warning)" strokeDasharray="4 4" strokeWidth={1} opacity={0.7} />
      <text x={W - 8} y={y(0.9) + 13} textAnchor="end" fontSize="12" fill="var(--warning)">
        기억 90%
      </text>
      <line x1={24} y1={y(LOW)} x2={W - 8} y2={y(LOW)} stroke="var(--border)" strokeWidth={1} />
      {segs.map((p, i) => (
        <polyline key={i} points={p} pathLength={1} className="guide-line" style={at(reviews[i] * DAY, ((reviews[i + 1] ?? 30) - reviews[i]) * DAY)} fill="none" stroke="var(--primary)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {reviews.slice(1).map((t) => (
        <g key={t}>
          <line className="guide-guide" style={at(t * DAY)} x1={x(t)} y1={y(1)} x2={x(t)} y2={y(LOW)} stroke="var(--primary)" strokeOpacity={0.2} strokeWidth={1} />
          <circle className="guide-dot" style={at(t * DAY)} cx={x(t)} cy={y(1)} r={3.5} fill="var(--primary)" />
        </g>
      ))}
      <text x={24} y={H - 6} fontSize="12" fill="var(--muted-foreground)">
        처음 본 날
      </text>
      <text x={W - 8} y={H - 6} textAnchor="end" fontSize="12" fill="var(--muted-foreground)">
        한 달 뒤
      </text>
    </svg>
  )
}
