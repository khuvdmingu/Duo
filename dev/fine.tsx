// 촘촘한 판 나란히 보기 (12/25): npm run dev 뒤 /dev/fine.html
//   예전 판(설정 「움직임 그림」의 단순하게)과 촘촘한 판을 같은 박자로 나란히 돌린다. 앱 코드를 그대로 쓴다 (따로 만든 흉내가 아니다)
//   촘촘한 판이 둘 만들어진 곳(몸짓 열두 가지, 화면 효과 일곱 가지)은 세 칸으로 놓는다:
//     예전 판, 모션 세션의 판(사이 장면을 채운 층, 조각을 더한 효과), 총괄 세션의 판(장면을 새로 그린 몸짓, 박자만 바꾼 효과)
//   파일 하나로 뽑기: PAGE=fine node scripts/feel-pick.mjs <나올.html>
//   ?kind=mushroom 친구 바꾸기, ?slow=4 네 배 느리게, ?strip=fist,droop@0.4 장면 띠(1/24초씩 스물네 장), ?light=1 밝은 화면
import { createRoot } from 'react-dom/client'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import '@/index.css'
import '@/fun/fun.css'
import { CHARACTERS, CHARACTER_NAME, CLAWD_MOVES, CLAWD_MOVE_NAME, clawdMovePose, drawClawd, moveSec, type ClawdMove, type PixelKind } from '@/components/clawd'
import { FEEL_FINE, RICH } from '@/components/clawdRich'
import { FEEL_MOMENTS } from '@/components/clawdFeel'
import { BOSS_H, BOSS_W, bossCells, type BossMood } from '@/fun/bossArt'
import { FX_MS, FX_NAME, FX_WHEN, MomentFx, type FxKind } from '@/components/MomentFx'
import { PLANT_ACT_NAME, PLANT_ACT_SEC, drawPlant, drawPlantAct, plantActPose, plantCells, plantTop, type PlantAct } from '@/components/plant'
import { finePlant } from '@/charkit/fine'

const Q = new URLSearchParams(location.search)
if (Q.get('light')) document.documentElement.dataset.theme = 'light'
const REDUCE = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const KINDS = CHARACTERS.filter((k): k is PixelKind => k !== 'kiwi' && k !== 'plant' && k !== 'both' && k !== 'worm')
const KIND0 = KINDS.includes(Q.get('kind') as PixelKind) ? (Q.get('kind') as PixelKind) : 'clawd'
const STRIP = Q.get('strip')?.split(',')
const nameOf = (m: ClawdMove) => CLAWD_MOVE_NAME[m] ?? m
/** 촘촘한 판이 둘 있는 몸짓 (장면을 새로 그린 열두 가지) */
const BOTH = FEEL_FINE as readonly ClawdMove[]
/** 몸짓이 나오는 때 */
const WHEN: Partial<Record<string, string>> = { fist: '맞혔을 때', nodnod: '맞혔을 때', ahem: '맞혔을 때', phew: '겨우 맞혔을 때', droop: '틀렸을 때', scratch: '틀렸을 때', exhale: '틀렸을 때', fever: '연속 정답', starjump: '연속 정답', drum: '연속 정답', finish: '목표를 채웠을 때', toetap: '기다릴 때' }
/** false = 예전 판, 'layer' = 사이 장면을 채운 판, true = 앱이 쓰는 촘촘한 판 (새로 그린 장면이 있으면 그것) */
type Fine = boolean | 'layer'

/* ---------- 시계 하나로 모든 무대를 돌린다 (판끼리 박자가 어긋나지 않게). 화면 밖의 무대는 그리지 않는다 ---------- */
const EPOCH = performance.now()
const draws = new Set<(now: number) => void>()
const seen = new WeakMap<Element, boolean>()
const watcher = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((es) => es.forEach((e) => seen.set(e.target, e.isIntersecting)), { rootMargin: '240px' })
let ticking = false
function tick(now: number) {
  for (const f of draws) f(now)
  if (draws.size && !REDUCE) requestAnimationFrame(tick)
  else ticking = false
}
function addDraw(el: Element, f: (now: number) => void) {
  const g = (now: number) => {
    if (seen.get(el) !== false) f(now)
  }
  watcher?.observe(el)
  draws.add(g)
  if (REDUCE) f(performance.now())
  else if (!ticking) {
    ticking = true
    requestAnimationFrame(tick)
  }
  return () => {
    draws.delete(g)
    watcher?.unobserve(el)
  }
}

function drawOne(c: CanvasRenderingContext2D, m: ClawdMove, t: number, fine: Fine, x: number, ground: number, px: number, kind: PixelKind) {
  const T = moveSec(m, fine === true)
  const r = clawdMovePose(m, Math.min(t, T), 0, fine)
  c.fillStyle = 'rgba(0,0,0,0.22)'
  c.beginPath()
  c.ellipse(x, ground, px * 7, px * 0.7, 0, 0, Math.PI * 2)
  c.fill()
  drawClawd(c, x, ground - (r.lift * px) / 0.075, px, r.pose, 1, kind)
}

/** 몸짓 무대 하나. 되풀이하고 사이에 0.8초 서 있는다. 움직임 줄이기면 가운데 장면 하나만 보인다 */
function Stage({ move, kind, fine, slow, w = 200, h = 140, px = 4 }: { move: ClawdMove; kind: PixelKind; fine: Fine; slow: number; w?: number; h?: number; px?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const d = Math.min(2, Math.round(window.devicePixelRatio || 1))
    cv.width = w * d
    cv.height = h * d
    const c = cv.getContext('2d')!
    const T = moveSec(move, fine === true)
    return addDraw(cv, (now) => {
      const el = (now - EPOCH) / 1000 / slow
      const t = REDUCE ? T * 0.45 : el % (T + 0.8)
      const r = t < T ? clawdMovePose(move, t, 0, fine) : { pose: { blink: el % 3.4 < 0.13 }, lift: 0 }
      const x = cv.width * 0.36
      const ground = cv.height - 10 * d
      c.clearRect(0, 0, cv.width, cv.height)
      c.fillStyle = 'rgba(0,0,0,0.22)'
      c.fillRect(0, ground, cv.width, 2 * d)
      drawClawd(c, x, ground - (r.lift * px * d) / 0.075, px * d, r.pose, 1, kind)
    })
  }, [move, kind, fine, slow, w, h, px])
  // 좁은 화면에서는 칸에 맞춰 줄어든다
  return <canvas ref={ref} aria-hidden style={{ width: w, maxWidth: '100%', aspectRatio: `${w} / ${h}`, imageRendering: 'pixelated' }} />
}

/** 몸짓 하나를 두 판으로 (왼쪽 예전, 오른쪽 촘촘하게). 촘촘한 판이 하나뿐인 몸짓에 쓴다 */
function Pair({ move, kind, slow }: { move: ClawdMove; kind: PixelKind; slow: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const d = Math.min(2, Math.round(window.devicePixelRatio || 1))
    const [w, h, px] = [300, 150, 5]
    cv.width = w * d
    cv.height = h * d
    const c = cv.getContext('2d')!
    const T = Math.max(moveSec(move, false), moveSec(move, true))
    return addDraw(cv, (now) => {
      const t = REDUCE ? T * 0.45 : ((now - EPOCH) / 1000 / slow) % (T + 0.7)
      c.clearRect(0, 0, cv.width, cv.height)
      drawOne(c, move, t, false, cv.width * 0.22, cv.height - 12 * d, px * d, kind)
      drawOne(c, move, t, true, cv.width * 0.72, cv.height - 12 * d, px * d, kind)
    })
  }, [move, kind, slow])
  return (
    <figure className="rounded-xl border bg-card p-2">
      <canvas ref={ref} aria-hidden style={{ width: 300, maxWidth: '100%', aspectRatio: '2 / 1', imageRendering: 'pixelated' }} />
      <figcaption className="flex justify-between gap-2 px-1 text-xs text-muted-foreground">
        <span>예전</span>
        <b className="text-foreground">{nameOf(move)}</b>
        <span>촘촘하게</span>
      </figcaption>
    </figure>
  )
}

/** 화분이 몸짓을 두 판으로 */
function PlantPair({ act, slow }: { act: PlantAct; slow: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const d = Math.min(2, Math.round(window.devicePixelRatio || 1))
    cv.width = 300 * d
    cv.height = 170 * d
    const c = cv.getContext('2d')!
    const T = PLANT_ACT_SEC[act]
    return addDraw(cv, (now) => {
      const t = REDUCE ? T * 0.45 : Math.min(((now - EPOCH) / 1000 / slow) % (T + 0.7), T)
      c.clearRect(0, 0, cv.width, cv.height)
      ;[false, true].forEach((fine, i) => {
        const at = (x: number) => plantActPose(act, x)
        const p = fine ? finePlant(at, t, T) : at(t)
        const cells = plantCells(6, 'ok', p.mood, p.blink, { face: p.face })
        const x = cv.width * (i ? 0.74 : 0.24)
        drawPlant(c, cells, x, cv.height - 10 * d, 4 * d, { sway: p.sway, lift: p.lift, sy: p.sy, dx: p.dx, sx: p.sx, t })
        drawPlantAct(c, act, t, x, cv.height - 10 * d, 4 * d, plantTop(cells))
      })
    })
  }, [act, slow])
  return (
    <figure className="rounded-xl border bg-card p-2">
      <canvas ref={ref} aria-hidden style={{ width: 300, maxWidth: '100%', aspectRatio: '300 / 170', imageRendering: 'pixelated' }} />
      <figcaption className="flex justify-between gap-2 px-1 text-xs text-muted-foreground">
        <span>예전</span>
        <b className="text-foreground">{PLANT_ACT_NAME[act]}</b>
        <span>촘촘하게</span>
      </figcaption>
    </figure>
  )
}

/** 장면 띠: 1/24초씩 스물네 장. 윗줄이 예전, 그 아래가 촘촘한 판 (둘이면 사이 장면을 채운 판, 새로 그린 판 순서) */
function Strip({ move, from = 0 }: { move: ClawdMove; from?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const three = !!RICH[move]
  useEffect(() => {
    const cv = ref.current!
    const rows: Fine[] = three ? [false, 'layer', true] : [false, true]
    const [n, cw, ch, px] = [Number(Q.get('n') ?? 24), 150, 170, 6]
    cv.width = n * cw
    cv.height = ch * rows.length
    const c = cv.getContext('2d')!
    for (let i = 0; i < n; i++)
      rows.forEach((fine, row) => {
        c.save()
        c.beginPath()
        c.rect(i * cw, row * ch, cw, ch)
        c.clip()
        drawOne(c, move, from + i / Number(Q.get('fps') ?? 24), fine, i * cw + cw * 0.42, row * ch + ch - 14, px, KIND0)
        c.restore()
      })
  }, [move, from, three])
  return (
    <figure>
      <figcaption className="text-sm font-bold">
        {nameOf(move)} ({from.toFixed(2)}초부터. 윗줄 예전{three ? ', 가운데 사이 장면을 채운 판, 아랫줄 새로 그린 판' : ', 아랫줄 촘촘하게'})
      </figcaption>
      <canvas ref={ref} style={{ imageRendering: 'pixelated', maxWidth: 'none' }} />
    </figure>
  )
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
/** 한 판이 들어가는 칸. alt 면 그 안의 도파민 연출이 박자만 바꾼 판으로 나온다 (fun.css 의 data-moves='alt'). now = 지금 앱이 쓰는 판 */
function Pane({ label, alt, now, tall, children }: { label: string; alt?: boolean; now?: boolean; tall?: boolean; children: ReactNode }) {
  return (
    <div data-moves={alt ? 'alt' : undefined} className={`relative flex ${tall ? 'h-64' : 'h-44'} items-center justify-center overflow-hidden rounded-xl bg-background ${now ? 'outline-2 -outline-offset-2 outline-primary/60' : ''}`}>
      <span className="absolute top-2 right-2 left-3 z-10 text-xs leading-snug font-semibold text-muted-foreground">
        {label}
        {now && <span className="text-primary"> (지금 앱)</span>}
      </span>
      {children}
    </div>
  )
}
function Card({ title, note, onAgain, children }: { title: string; note: string; onAgain?: () => void; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-xs leading-snug text-muted-foreground">{note}</p>
        </div>
        {onAgain && <Chip onClick={onAgain}>다시 보기</Chip>}
      </div>
      {children}
    </div>
  )
}
/** 몇 초마다 저절로 다시 트는 번호 */
function useReplay(every: number): [number, () => void] {
  const [id, setId] = useState(1)
  useEffect(() => {
    if (REDUCE) return
    const t = setInterval(() => setId((n) => n + 1), every)
    return () => clearInterval(t)
  }, [every])
  return [id, () => setId((n) => n + 1)]
}

/** 화면 효과 하나를 세 판으로 */
function FxTriple({ kind }: { kind: FxKind }) {
  const [id, again] = useReplay(FX_MS[kind] + 1300)
  const mark =
    kind === 'stage' || kind === 'turn' ? (
      <span className="px-3 text-center text-xs text-muted-foreground">새 카드가 나올 자리</span>
    ) : (
      <span className={`flex size-11 items-center justify-center rounded-full text-lg font-bold text-white ${kind === 'wrong' ? 'bg-danger' : 'bg-success'}`}>{kind === 'wrong' ? '✕' : '✓'}</span>
    )
  const n = kind === 'combo' ? 10 : undefined
  return (
    <Card title={FX_NAME[kind]} note={`${FX_WHEN[kind]} (${(FX_MS[kind] / 1000).toFixed(1)}초)`} onAgain={again}>
      <div className="grid grid-cols-3 gap-2">
        <Pane label="예전 판">
          {mark}
          <MomentFx kind={kind} id={id} n={n} fine={false} />
        </Pane>
        <Pane label="조각을 더한 판" now>
          {mark}
          <MomentFx kind={kind} id={id} n={n} fine />
        </Pane>
        <Pane label="박자만 바꾼 판">
          {mark}
          <MomentFx kind={kind} id={id} n={n} fine="alt" />
        </Pane>
      </div>
    </Card>
  )
}

/* ---------- 도파민 모드 연출 (박자만 바꾼 판): 같은 조각을 두 칸에 넣고 같이 다시 튼다 ---------- */
function Twice({ title, note, every, tall, children }: { title: string; note: string; every: number; tall?: boolean; children: (id: number) => ReactNode }) {
  const [id, again] = useReplay(every)
  return (
    <Card title={title} note={note} onAgain={again}>
      <div className="grid grid-cols-2 gap-2">
        <Pane label="예전 판" tall={tall}>
          {children(id)}
        </Pane>
        <Pane label="박자만 바꾼 판" alt tall={tall}>
          {children(id)}
        </Pane>
      </div>
    </Card>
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
const PLANT_ACTS: PlantAct[] = ['hop', 'spin', 'wave', 'surprise', 'cheer', 'dance', 'sneeze', 'grow', 'groove', 'stretch']

function App() {
  const [kind, setKind] = useState<PixelKind>(KIND0)
  const [slow, setSlow] = useState(Number(Q.get('slow') ?? 1) || 1)
  if (STRIP)
    return (
      <main className="flex flex-col gap-4 bg-background p-3 text-foreground">
        {STRIP.map((m) => {
          const [name, at] = m.split('@')
          return <Strip key={m} move={name as ClawdMove} from={Number(at ?? 0)} />
        })}
      </main>
    )
  // 마음 몸짓 가운데 촘촘한 판이 하나뿐인 것(사이 장면을 채운 판)과 그 밖의 몸짓
  const feel = FEEL_MOMENTS.flatMap((g) => g.moves as ClawdMove[])
  const feelRest = FEEL_MOMENTS.map((g) => ({ ...g, moves: (g.moves as ClawdMove[]).filter((m) => !BOTH.includes(m)) })).filter((g) => g.moves.length)
  const rest = (Object.keys(CLAWD_MOVES) as ClawdMove[]).filter((m) => !feel.includes(m) && !RICH[m])
  return (
    <div className="mx-auto flex max-w-275 flex-col gap-12 px-4 py-8 break-keep text-foreground">
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold">촘촘한 판 나란히 보기</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          칸마다 맨 왼쪽이 예전 판이에요. 12월 25일에 촘촘한 판을 두 세션이 따로 만들어서, 겹친 곳이 두 군데 있어요. 몸짓 {BOTH.length}가지와 화면 효과 {FX_KINDS.length}가지예요. 그 두 군데는 세 칸으로 나란히 놓았으니 마음에 드는 쪽을 알려 주세요. 테두리가 있는
          칸이 지금 앱(설정 「움직임 그림」의 촘촘하게)에 나오는 판이에요. 단순하게를 고르면 어디서나 예전 판이 나와요.
        </p>
        {REDUCE && <p className="text-sm font-semibold text-warning">이 기기는 움직임 줄이기가 켜져 있어요. 앱에서처럼 몸짓은 멈춘 장면만 보이고 화면 효과와 연출은 나오지 않거나 줄인 판으로 나와요.</p>}
        <div className="flex flex-wrap gap-2">
          {[1, 2, 4].map((s) => (
            <Chip key={s} on={slow === s} onClick={() => setSlow(s)}>
              {s === 1 ? '제 빠르기' : `${s}배 느리게`}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {KINDS.slice(0, 8).map((k) => (
            <Chip key={k} on={kind === k} onClick={() => setKind(k)}>
              {CHARACTER_NAME[k]}
            </Chip>
          ))}
        </div>
      </header>

      <Section
        title={`고를 곳 1: 몸짓 ${BOTH.length}가지`}
        lead="가운데는 예전 몸짓에 사이 장면을 자동으로 채운 판이에요. 뛰기 전에 움츠리고, 닿을 때 눌리고, 팔이 반 칸씩 따라와요. 오른쪽은 몸짓마다 장면을 처음부터 새로 그린 판이에요. 소품과 먼지, 빛살이 같이 나와요. 지금 앱은 오른쪽을 쓰고, 여기 없는 나머지 몸짓은 모두 가운데 방식으로 움직여요."
      >
        <div className="grid gap-3 lg:grid-cols-2">
          {BOTH.map((m) => (
            <Card key={m} title={nameOf(m)} note={`${WHEN[m] ?? ''}, ${moveSec(m, true)}초`}>
              <div className="grid grid-cols-3 gap-2">
                <Pane label="예전 판">
                  <Stage move={m} kind={kind} fine={false} slow={slow} />
                </Pane>
                <Pane label="사이 장면을 채운 판">
                  <Stage move={m} kind={kind} fine="layer" slow={slow} />
                </Pane>
                <Pane label="새로 그린 판" now>
                  <Stage move={m} kind={kind} fine slow={slow} />
                </Pane>
              </div>
            </Card>
          ))}
        </div>
      </Section>

      <Section
        title={`고를 곳 2: 화면 효과 ${FX_KINDS.length}가지`}
        lead="답을 맞히거나 단계가 넘어갈 때 잠깐 뜨는 효과예요. 가운데는 메아리 고리, 꼬리 점, 색 조각처럼 조각을 더한 판이고, 오른쪽은 조각 수는 그대로 두고 움직이는 박자만 바꾼 판이에요. 지금 앱은 가운데를 써요. 움직임 줄이기를 켠 기기에서는 어느 판도 나오지 않아요."
      >
        <div className="grid gap-3 lg:grid-cols-2">
          {FX_KINDS.map((k) => (
            <FxTriple key={k} kind={k} />
          ))}
        </div>
      </Section>

      <Section title="나머지 마음 몸짓" lead="촘촘한 판이 하나뿐인 몸짓이에요. 칸마다 왼쪽이 예전, 오른쪽이 사이 장면을 채운 판이에요.">
        {feelRest.map((g) => (
          <div key={g.key} className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">{g.name}</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {g.moves.map((m) => (
                <Pair key={m} move={m} kind={kind} slow={slow} />
              ))}
            </div>
          </div>
        ))}
      </Section>

      <Section title="화분이" lead="뜨기 전에 움츠리고, 닿을 때 눌리고, 흔들린 뒤 되튀어요.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PLANT_ACTS.map((a) => (
            <PlantPair key={a} act={a} slow={slow} />
          ))}
        </div>
      </Section>

      <Section title={`그 밖의 몸짓 ${rest.length}가지`} lead="예전부터 있던 몸짓이에요. 모두 사이 장면을 채운 판으로 움직여요.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((m) => (
            <Pair key={m} move={m} kind={kind} slow={slow} />
          ))}
        </div>
      </Section>

      <Section
        title="도파민 모드 연출 (박자만 바꾼 판)"
        lead="도파민 모드의 움직임도 두 세션이 따로 만들었어요. 지금 앱은 도파민 세션이 만든 판(관절이 있는 족쇄, 채팅, 축포)을 쓰고, 그 판은 따로 만든 견주기 화면에서 봐요. 아래는 예전 그림에 박자만 바꾼 다른 판이에요. 지금 앱에는 나오지 않아요. 소리가 나는 때와 화면에서 사라지는 때는 예전 판과 같아요."
      >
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
