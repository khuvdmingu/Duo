// 촘촘한 판 나란히 보기 (12/25): npm run dev 뒤 /dev/fine.html
//   예전 판(설정 「움직임 그림」의 단순하게)과 촘촘한 판을 같은 박자로 나란히 돌린다. 앱 코드를 그대로 쓴다 (따로 만든 흉내가 아니다)
//   파일 하나로 뽑기: PAGE=fine node scripts/feel-pick.mjs <나올.html>
//   ?light=1 밝은 화면
import { createRoot } from 'react-dom/client'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import '@/index.css'
import '@/fun/fun.css'
import { CHARACTERS, CHARACTER_NAME, CLAWD_MOVE_NAME, clawdMovePose, drawClawd, moveSec, type ClawdMove, type PixelKind } from '@/components/clawd'
import { FEEL_FINE } from '@/components/clawdRich'
import { BOSS_H, BOSS_W, bossCells, type BossMood } from '@/fun/bossArt'
import { FX_MS, FX_NAME, FX_WHEN, MomentFx, type FxKind } from '@/components/MomentFx'

if (new URLSearchParams(location.search).get('light')) document.documentElement.dataset.theme = 'light'
const REDUCE = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const KINDS = CHARACTERS.filter((k): k is PixelKind => k !== 'kiwi' && k !== 'plant' && k !== 'both' && k !== 'worm')
const nameOf = (m: ClawdMove) => CLAWD_MOVE_NAME[m] ?? m
const MOVES = FEEL_FINE as readonly ClawdMove[]
/** 몸짓이 나오는 때 */
const WHEN: Partial<Record<string, string>> = { fist: '맞혔을 때', nodnod: '맞혔을 때', ahem: '맞혔을 때', phew: '겨우 맞혔을 때', droop: '틀렸을 때', scratch: '틀렸을 때', exhale: '틀렸을 때', fever: '연속 정답', starjump: '연속 정답', drum: '연속 정답', finish: '목표를 채웠을 때', toetap: '기다릴 때' }

/* ---------- 몸짓: 화면의 모든 무대를 시계 하나로 돌린다 (두 판의 박자가 어긋나지 않게) ---------- */
const EPOCH = performance.now()
const draws = new Set<(now: number) => void>()
let ticking = false
function tick(now: number) {
  for (const f of draws) f(now)
  if (draws.size && !REDUCE) requestAnimationFrame(tick)
  else ticking = false
}
function addDraw(f: (now: number) => void) {
  draws.add(f)
  if (REDUCE) f(performance.now())
  else if (!ticking) {
    ticking = true
    requestAnimationFrame(tick)
  }
  return () => void draws.delete(f)
}

/** 몸짓 무대. 되풀이하고 사이에 0.8초 서 있는다. 움직임 줄이기면 가운데 장면 하나만 보인다 */
function Stage({ move, kind, fine, speed, w = 240, h = 140, px = 4 }: { move: ClawdMove; kind: PixelKind; fine: boolean; speed: number; w?: number; h?: number; px?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const d = Math.min(2, Math.round(window.devicePixelRatio || 1))
    cv.width = w * d
    cv.height = h * d
    const c = cv.getContext('2d')!
    const T = moveSec(move, fine)
    return addDraw((now) => {
      const el = ((now - EPOCH) / 1000) * speed
      const t = REDUCE ? T * 0.45 : el % (T + 0.8)
      const r = t < T ? clawdMovePose(move, t, 0, fine) : { pose: { blink: el % 3.4 < 0.13 }, lift: 0 }
      const x = cv.width * 0.36
      const ground = cv.height - 10 * d
      c.clearRect(0, 0, cv.width, cv.height)
      c.fillStyle = 'rgba(0,0,0,0.22)'
      c.fillRect(0, ground, cv.width, 2 * d)
      drawClawd(c, x, ground - (r.lift * px * d) / 0.075, px * d, r.pose, 1, kind)
    })
  }, [move, kind, fine, speed, w, h, px])
  // 좁은 화면에서는 칸에 맞춰 줄어든다
  return <canvas ref={ref} aria-hidden style={{ width: w, maxWidth: '100%', aspectRatio: `${w} / ${h}`, imageRendering: 'pixelated' }} />
}

/* ---------- 작은 부품 ---------- */
const btn = 'inline-flex min-h-11 items-center justify-center rounded-full border px-4 text-sm font-semibold transition-colors'
function Chip({ on, onClick, children }: { on?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`${btn} ${on ? 'border-primary bg-primary/15 text-primary' : 'bg-card text-muted-foreground'}`}>
      {children}
    </button>
  )
}
function Section({ title, lead, children }: { title: string; lead: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{lead}</p>
      </div>
      {children}
    </section>
  )
}
/** 한 판이 들어가는 칸. plain 이면 그 안의 연출이 예전 판으로 나온다 (fun.css 의 data-moves) */
function Pane({ label, plain, tall, children }: { label: string; plain?: boolean; tall?: boolean; children: ReactNode }) {
  return (
    <div data-moves={plain ? 'plain' : undefined} className={`relative flex ${tall ? 'h-64' : 'h-44'} items-center justify-center overflow-hidden rounded-xl bg-background`}>
      <span className="absolute top-2 left-3 z-10 text-xs font-semibold text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}

/* ---------- 도파민 모드 연출: 같은 조각을 두 칸에 넣고 같이 다시 튼다 ---------- */
function Twice({ title, note, every, tall, children }: { title: string; note: string; every: number; tall?: boolean; children: (id: number) => ReactNode }) {
  const [id, setId] = useState(1)
  useEffect(() => {
    if (REDUCE) return
    const t = setInterval(() => setId((n) => n + 1), every)
    return () => clearInterval(t)
  }, [every])
  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-xs leading-snug text-muted-foreground">{note}</p>
        </div>
        <Chip onClick={() => setId((n) => n + 1)}>다시 보기</Chip>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Pane label="예전 판" plain tall={tall}>
          {children(id)}
        </Pane>
        <Pane label="촘촘한 판" tall={tall}>
          {children(id)}
        </Pane>
      </div>
    </div>
  )
}
/** 보스 그림 (fun/BossStage.tsx 의 BossSprite 와 같은 그림. 그 파일은 학습 기록을 끌고 와서 여기서는 그림만 쓴다) */
function Boss({ hp, mood = 'idle', className = '', px = 4 }: { hp: number; mood?: BossMood; className?: string; px?: number }) {
  const url = useMemo(() => {
    const cv = document.createElement('canvas')
    cv.width = BOSS_W
    cv.height = BOSS_H
    const c = cv.getContext('2d')
    if (c)
      bossCells(hp, mood).forEach((row, y) =>
        row.forEach((col, x) => {
          if (!col) return
          c.fillStyle = col
          c.fillRect(x, y, 1, 1)
        }),
      )
    return cv.toDataURL()
  }, [hp, mood])
  return <img src={url} alt="" draggable={false} className={`shrink-0 [image-rendering:pixelated] ${className}`} style={{ width: BOSS_W * px, height: BOSS_H * px }} />
}
const CHAT = ['🔥 방금 그거 실화?', '👏 천재가 나타났다', '😭 나만 틀렸어']
const FX_KINDS = Object.keys(FX_MS) as FxKind[]
const HEARTS = [18, -14, 10, -20, 16]
/** 이모지 비 한 알: 왼쪽에서 몇 %, 옆으로 흐르는 px, 글자 */
const RAIN: [number, number, string][] = [[10, 14, '🎉'], [30, -10, '✨'], [52, 18, '🔥'], [74, -16, '👏'], [42, 8, '🎉'], [64, -8, '✨']]

function App() {
  const [kind, setKind] = useState<PixelKind>('clawd')
  const [slow, setSlow] = useState(false)
  return (
    <div className="mx-auto flex max-w-275 flex-col gap-12 px-4 py-8 break-keep text-foreground">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">촘촘한 판 나란히 보기</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          왼쪽이 예전 판이고 오른쪽이 12월 25일에 만든 촘촘한 판이에요. 몸짓 {MOVES.length}가지, 화면 효과 {FX_KINDS.length}가지, 도파민 모드 연출 9가지가 있어요. 길이는 같고, 움츠리는 예비 동작, 지나쳤다 돌아오는 몸, 한 박자 늦게 따라오는 먼지와 빛살을 더했어요. 앱에서는 설정의 「움직임 그림」에서 촘촘하게와 단순하게로 고를 수 있어요.
        </p>
        {REDUCE && <p className="text-sm font-semibold text-warning">이 기기는 움직임 줄이기가 켜져 있어요. 앱에서처럼 몸짓은 멈춘 장면만 보이고 연출은 예전의 줄인 판으로 나와요.</p>}
      </header>

      <Section title="몸짓" lead={`공부하는 중에 가장 자주 나오는 순간부터, 먼저 ${MOVES.length}가지를 촘촘하게 다시 그렸어요. 다른 친구로 바꿔 봐도 같은 몸짓이 나와요.`}>
        <div className="flex flex-wrap gap-2">
          <Chip on={slow} onClick={() => setSlow((v) => !v)}>
            느리게 보기
          </Chip>
          {KINDS.slice(0, 8).map((k) => (
            <Chip key={k} on={kind === k} onClick={() => setKind(k)}>
              {CHARACTER_NAME[k]}
            </Chip>
          ))}
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {MOVES.map((m) => (
            <div key={m} className="flex flex-col gap-3 rounded-2xl border bg-card p-3">
              <div>
                <p className="text-sm font-semibold">{nameOf(m)}</p>
                <p className="text-xs leading-snug text-muted-foreground">
                  {WHEN[m]}, {moveSec(m, true)}초
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Pane label="예전 판">
                  <Stage move={m} kind={kind} fine={false} speed={slow ? 0.35 : 1} />
                </Pane>
                <Pane label="촘촘한 판">
                  <Stage move={m} kind={kind} fine speed={slow ? 0.35 : 1} />
                </Pane>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="화면 효과" lead="답을 맞히거나 단계가 넘어갈 때 잠깐 뜨는 효과 일곱 가지예요. 길이는 예전 판과 같아요. 움직임 줄이기를 켠 기기에서는 두 판 모두 나오지 않아요.">
        <div className="grid gap-3 lg:grid-cols-2">
          {FX_KINDS.map((k) => (
            <Twice key={k} title={FX_NAME[k]} note={`${FX_WHEN[k]} (${(FX_MS[k] / 1000).toFixed(1)}초)`} every={FX_MS[k] + 1100}>
              {(id) => (
                <>
                  {k === 'stage' || k === 'turn' ? <span className="px-6 text-center text-sm text-muted-foreground">새 카드가 나올 자리</span> : <span className={`flex size-11 items-center justify-center rounded-full text-lg font-bold text-white ${k === 'wrong' ? 'bg-danger' : 'bg-success'}`}>{k === 'wrong' ? '✕' : '✓'}</span>}
                  <MomentFx kind={k} id={id} n={k === 'combo' ? 10 : undefined} />
                </>
              )}
            </Twice>
          ))}
        </div>
      </Section>

      <Section title="도파민 모드 연출" lead="주접 채팅과 보스전의 움직임이에요. 소리가 나는 때와 화면에서 사라지는 때는 예전 판과 같아요. 몇 초마다 저절로 다시 나오고, 「다시 보기」를 누르면 바로 나와요.">
        <div className="grid gap-3 lg:grid-cols-2">
          <Twice title="채팅 한 줄" note="아래에서 솟아 살짝 늘었다가 내려앉아요" every={2600}>
            {(id) => (
              <div key={id} className="flex w-full flex-col gap-1.5 px-3">
                {CHAT.map((line, i) => (
                  <div key={line} className="hype-line-in self-start rounded-full bg-black/60 px-3 py-0.5 text-sm leading-6 text-white/90" style={{ animationDelay: `${i * 300}ms` }}>
                    {line}
                  </div>
                ))}
              </div>
            )}
          </Twice>
          <Twice title="도장 글씨" note="쾅 눌리고 튕겨 올랐다가 잦아들어요" every={2400}>
            {(id) => (
              <span key={id} className="hype-title hype-stamp hype-stamp-good block leading-none whitespace-nowrap" style={{ fontSize: 40 }}>
                정답!
              </span>
            )}
          </Twice>
          <Twice title="하트" note="톡 터지듯 나와 좌우로 기울며 떠올라요" every={3000} tall>
            {(id) => (
              <div key={id} className="absolute inset-0">
                {HEARTS.map((dx, i) => (
                  <span key={i} className="hype-heart absolute bottom-2 left-1/2" style={{ fontSize: 22, animationDuration: '2000ms', animationDelay: `${i * 170}ms`, ['--dx' as string]: `${dx}px` }}>
                    ❤️
                  </span>
                ))}
              </div>
            )}
          </Twice>
          <Twice title="번쩍" note="한 번만 밝아지고, 빛이 바깥으로 퍼지며 꺼져요. 깜빡임은 늘리지 않았어요" every={2200}>
            {(id) => <div key={id} className="hype-flash absolute inset-0" />}
          </Twice>
          <Twice title="이모지 비" note="살짝 튀어 올랐다가 빨라지며 떨어져요. 앱에서는 화면 위 바깥에서 시작해 끝까지 떨어져요" every={3200} tall>
            {(id) => (
              <div key={id} className="absolute inset-0">
                {RAIN.map(([x, dx, ch], i) => (
                  <span key={i} className="hype-rain absolute top-6" style={{ left: `${x}%`, fontSize: 22, animationDuration: '2000ms', animationDelay: `${i * 140}ms`, ['--dx' as string]: `${dx}px` }}>
                    {ch}
                  </span>
                ))}
              </div>
            )}
          </Twice>
          <Twice title="후원 알림" note="위에서 떨어져 두 번 통통 튀어요" every={3600} tall>
            {(id) => (
              <div key={id} className="hype-donate absolute inset-x-3 top-16 flex flex-col items-center gap-0.5 rounded-2xl border-2 border-warning bg-black/80 px-3 py-3 text-center text-white" style={{ animationDuration: '3s' }}>
                <span className="hype-title text-base">알밤 님이 응원을 보냈어요</span>
              </div>
            )}
          </Twice>
          <Twice title="보스 등장" note="길쭉하게 떨어져 납작 눌리고 두 번 튀어요" every={2600}>
            {(id) => <Boss key={id} hp={3} className="boss-drop" />}
          </Twice>
          <Twice title="보스가 맞았을 때" note="밀려나며 찌그러지고 흔들림이 잦아들어요" every={2000}>
            {(id) => <Boss key={id} hp={2} mood="hit" className="boss-shake" />}
          </Twice>
          <Twice title="보스가 쓰러질 때" note="비틀거리다 쿵 주저앉아요. 예전 판은 맞았을 때와 같았어요" every={2800}>
            {(id) => <Boss key={id} hp={0} mood="down" className="boss-shake boss-down" />}
          </Twice>
        </div>
      </Section>
    </div>
  )
}

// 앱의 #root 는 폰 너비로 묶여 있어서 따로 둔 자리에 붙인다
createRoot(document.getElementById('fine')!).render(<App />)
