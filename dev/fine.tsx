// 예전 판과 촘촘한 판 나란히 보기 (12/25): npm run dev 뒤 /dev/fine.html
//   앱 코드를 그대로 쓴다. 왼쪽이 예전(단순하게), 오른쪽이 촘촘하게. 같은 시계로 돈다.
//   ?kind=mushroom 친구 바꾸기 · ?slow=4 네 배 느리게 · ?strip=fist,droop 장면 띠(1/24초씩 스물네 장, 위가 예전 아래가 촘촘) · ?light=1
import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import '@/index.css'
import { CLAWD_MOVES, CLAWD_MOVE_NAME, clawdMovePose, drawClawd, type ClawdMove, type PixelKind } from '@/components/clawd'
import { RICH } from '@/components/clawdRich'
import { FEEL_MOMENTS } from '@/components/clawdFeel'
import { FX_MS, FX_NAME, FX_WHEN, MomentFx, type FxKind } from '@/components/MomentFx'
import { PLANT_ACT_NAME, PLANT_ACT_SEC, drawPlant, drawPlantAct, plantActPose, plantCells, plantTop, type PlantAct } from '@/components/plant'
import { finePlant } from '@/charkit/fine'

const Q = new URLSearchParams(location.search)
if (Q.get('light')) document.documentElement.dataset.theme = 'light'
const KIND = (Q.get('kind') ?? 'clawd') as PixelKind
const STRIP = Q.get('strip')?.split(',') as ClawdMove[] | undefined
const nameOf = (m: ClawdMove) => CLAWD_MOVE_NAME[m] ?? m

const draws = new Set<(now: number) => void>()
function tick(now: number) {
  for (const f of draws) f(now)
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)

function drawOne(c: CanvasRenderingContext2D, m: ClawdMove, t: number, fine: boolean, x: number, ground: number, px: number, kind: PixelKind) {
  const r = clawdMovePose(m, Math.min(t, CLAWD_MOVES[m]), 0, fine)
  c.fillStyle = 'rgba(0,0,0,0.22)'
  c.beginPath()
  c.ellipse(x, ground, px * 7, px * 0.7, 0, 0, Math.PI * 2)
  c.fill()
  drawClawd(c, x, ground - (r.lift * px) / 0.075, px, r.pose, 1, kind)
}

/** 몸짓 하나를 두 판으로 */
function Pair({ move, slow }: { move: ClawdMove; slow: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const d = Math.min(2, Math.round(window.devicePixelRatio || 1))
    const [w, h, px] = [300, 150, 5]
    cv.width = w * d
    cv.height = h * d
    const c = cv.getContext('2d')!
    const T = CLAWD_MOVES[move]
    const t0 = performance.now()
    const f = (now: number) => {
      const t = ((now - t0) / 1000 / slow) % (T + 0.7)
      c.clearRect(0, 0, cv.width, cv.height)
      drawOne(c, move, t, false, cv.width * 0.22, cv.height - 12 * d, px * d, KIND)
      drawOne(c, move, t, true, cv.width * 0.72, cv.height - 12 * d, px * d, KIND)
    }
    draws.add(f)
    return () => void draws.delete(f)
  }, [move, slow])
  return (
    <figure className="rounded-xl border bg-card p-2">
      <canvas ref={ref} aria-hidden style={{ width: 300, maxWidth: '100%', aspectRatio: '2 / 1', imageRendering: 'pixelated' }} />
      <figcaption className="flex justify-between px-1 text-xs text-muted-foreground">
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
    const t0 = performance.now()
    const f = (now: number) => {
      const t = Math.min(((now - t0) / 1000 / slow) % (T + 0.7), T)
      c.clearRect(0, 0, cv.width, cv.height)
      ;[false, true].forEach((fine, i) => {
        const at = (x: number) => plantActPose(act, x)
        const p = fine ? finePlant(at, t, T) : at(t)
        const cells = plantCells(6, 'ok', p.mood, p.blink, { face: p.face })
        const x = cv.width * (i ? 0.74 : 0.24)
        drawPlant(c, cells, x, cv.height - 10 * d, 4 * d, { sway: p.sway, lift: p.lift, sy: p.sy, dx: p.dx, sx: p.sx, t })
        drawPlantAct(c, act, t, x, cv.height - 10 * d, 4 * d, plantTop(cells))
      })
    }
    draws.add(f)
    return () => void draws.delete(f)
  }, [act, slow])
  return (
    <figure className="rounded-xl border bg-card p-2">
      <canvas ref={ref} aria-hidden style={{ width: 300, maxWidth: '100%', aspectRatio: '300 / 170', imageRendering: 'pixelated' }} />
      <figcaption className="flex justify-between px-1 text-xs text-muted-foreground">
        <span>예전</span>
        <b className="text-foreground">{PLANT_ACT_NAME[act]}</b>
        <span>촘촘하게</span>
      </figcaption>
    </figure>
  )
}

/** 화면 효과를 두 판으로. 누르면 다시 */
function FxPair({ kind, auto }: { kind: FxKind; auto: number }) {
  const [id, setId] = useState(1)
  useEffect(() => setId((v) => v + 1), [auto])
  return (
    <button type="button" onClick={() => setId((v) => v + 1)} className="rounded-xl border bg-card p-2 text-left">
      <div className="grid grid-cols-2 gap-2">
        {[false, true].map((fine) => (
          <div key={String(fine)} className="relative h-36 overflow-hidden rounded-lg bg-background">
            <MomentFx kind={kind} id={id} n={8} fine={fine} />
            <span className="absolute bottom-1 left-2 text-xs text-muted-foreground">{fine ? '촘촘하게' : '예전'}</span>
          </div>
        ))}
      </div>
      <b className="mt-1 block text-sm">{FX_NAME[kind]}</b>
      <span className="block text-xs text-muted-foreground">
        {FX_WHEN[kind]}, {FX_MS[kind]}ms. 누르면 다시
      </span>
    </button>
  )
}

/** 장면 띠: 1/24초씩 스물네 장. 윗줄이 예전, 아랫줄이 촘촘하게 */
function Strip({ move, from = 0 }: { move: ClawdMove; from?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current!
    const [n, cw, ch, px] = [Number(Q.get('n') ?? 24), 150, 170, 6]
    cv.width = n * cw
    cv.height = ch * 2
    const c = cv.getContext('2d')!
    for (let i = 0; i < n; i++)
      [false, true].forEach((fine, row) => {
        c.save()
        c.beginPath()
        c.rect(i * cw, row * ch, cw, ch)
        c.clip()
        drawOne(c, move, from + i / Number(Q.get('fps') ?? 24), fine, i * cw + cw * 0.42, row * ch + ch - 14, px, KIND)
        c.restore()
      })
  }, [move, from])
  return (
    <figure>
      <figcaption className="text-sm font-bold">
        {nameOf(move)} ({from.toFixed(2)}초부터, 윗줄 예전, 아랫줄 촘촘하게)
      </figcaption>
      <canvas ref={ref} style={{ imageRendering: 'pixelated', maxWidth: 'none' }} />
    </figure>
  )
}

function App() {
  const [slow, setSlow] = useState(Number(Q.get('slow') ?? 1))
  const [auto, setAuto] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setAuto((v) => v + 1), 2600)
    return () => window.clearInterval(id)
  }, [])
  if (STRIP)
    return (
      <main className="flex flex-col gap-4 bg-background p-3 text-foreground">
        {STRIP.map((m) => {
          const [name, at] = m.split('@')
          return <Strip key={m} move={name as ClawdMove} from={Number(at ?? 0)} />
        })}
      </main>
    )
  const feel = FEEL_MOMENTS.flatMap((g) => g.moves as ClawdMove[])
  const rest = (Object.keys(CLAWD_MOVES) as ClawdMove[]).filter((m) => !feel.includes(m) && !RICH[m])
  const chip = (on: boolean) => `min-h-11 rounded-full border px-4 text-sm font-semibold ${on ? 'border-primary bg-primary/15 text-primary' : 'bg-card text-muted-foreground'}`
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 bg-background p-4 text-foreground">
      <header>
        <h1 className="text-2xl font-bold">몸짓 비교: 예전 판과 촘촘한 판</h1>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          칸마다 왼쪽이 예전, 오른쪽이 촘촘한 판이에요. 설정의 「움직임 그림」이 촘촘하게일 때 오른쪽처럼 움직여요. 느리게 보면 사이 장면이 잘 보여요.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {[1, 2, 4].map((s) => (
            <button key={s} type="button" aria-pressed={slow === s} className={chip(slow === s)} onClick={() => setSlow(s)}>
              {s === 1 ? '제 빠르기' : `${s}배 느리게`}
            </button>
          ))}
        </div>
      </header>
      <section>
        <h2 className="mb-2 text-xl font-bold">화면 효과 일곱 가지</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(FX_NAME) as FxKind[]).map((k) => (
            <FxPair key={k} kind={k} auto={auto} />
          ))}
        </div>
      </section>
      {FEEL_MOMENTS.map((g) => (
        <section key={g.key}>
          <h2 className="mb-2 text-xl font-bold">{g.name}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {g.moves.map((m) => (
              <Pair key={m} move={m} slow={slow} />
            ))}
          </div>
        </section>
      ))}
      <section>
        <h2 className="mb-2 text-xl font-bold">화분이</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(['hop', 'spin', 'wave', 'surprise', 'cheer', 'dance', 'sneeze', 'grow', 'groove', 'stretch'] as PlantAct[]).map((a) => (
            <PlantPair key={a} act={a} slow={slow} />
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-xl font-bold">나머지 몸짓 {rest.length}가지</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((m) => (
            <Pair key={m} move={m} slow={slow} />
          ))}
        </div>
      </section>
    </main>
  )
}

createRoot(document.getElementById('fine')!).render(<App />)
