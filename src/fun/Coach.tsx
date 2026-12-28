import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { back } from '@/components/motionKit'
import { CLAWD_MOVES, clawdMovePose, drawClawd, type ClawdMove } from '@/components/clawd'
import { Button } from '@/components/ui/button'
import { getKV, setKV } from '@/db/db'
import { sfx } from '@/lib/sfx'
import { useBackGuard } from '@/lib/backKey'
import { cn } from '@/lib/utils'
import { stick } from '@/components/Lines'
import './coach.css'

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/*
 * 클라드 코치 (12/8, 도파민 모드 온보딩).
 * - 기능을 처음 만나는 그 자리에서 한 번만 (앞에 몰아서 하는 둘러보기는 대개 건너뛰니까)
 * - 클라드가 몸짓을 하며 말풍선으로 두세 마디, 설명하는 단추·칸은 밝게 비춘다 (data-coach="이름")
 * - 말마다 「재미」 한 줄 + 「공부 효과」 한 줄: 재미 장치가 모두 공부 장치라는 걸 같이 보여 준다
 * - 본 것은 KV coachSeen 에 남긴다. 설정 → 도파민 모드에서 다시 볼 수 있다
 * - 12/22: 홈과 탭 안내(features/tour)도 같이 쓴다. 움직임은 coach.css — 클라드가 말풍선 뒤에서 올라오고, 비추는 칸은 다음 칸으로 미끄러진다
 */
export interface CoachStep {
  say: string
  /** 공부 효과 한 줄 (근거) */
  why?: string
  move: ClawdMove
  /** 밝게 비출 칸: data-coach 값 */
  target?: string
}

let seenCache: Record<string, number> | null = null

async function seenMap(): Promise<Record<string, number>> {
  seenCache ??= await getKV<Record<string, number>>('coachSeen', {})
  return seenCache
}

export async function markCoach(...ids: string[]) {
  await seenMap()
  // 기다린 뒤의 목록에 더한다: 거의 같이 두 번 불려도 앞의 것이 지워지지 않게
  const m = { ...seenCache, ...Object.fromEntries(ids.map((id) => [id, Date.now()])) }
  seenCache = m
  await setKV('coachSeen', m)
}

/** 백업을 되돌린 뒤: 되돌린 「본 코치」 목록을 다시 읽게 (Duet X7) */
export function forgetCoachCache() {
  seenCache = null
}

/** 이 안내들만 다시 보게 (「앱 둘러보기」의 다시 보기) */
export async function forgetCoach(ids: string[]) {
  const m = Object.fromEntries(Object.entries(await seenMap()).filter(([k]) => !ids.includes(k)))
  seenCache = m
  await setKV('coachSeen', m)
}

export async function resetCoach() {
  seenCache = {}
  await setKV('coachSeen', {})
}

/** when 이 참이 되면, 아직 안 본 코치를 한 번 띄운다. also: 닫을 때 같이 본 것으로 칠 안내. [보이나, 닫기] */
export function useCoach(id: string, when: boolean, also: readonly string[] = []): [boolean, () => void] {
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (!when) return
    let live = true
    void seenMap().then((m) => live && !m[id] && setShow(true))
    return () => {
      live = false
    }
  }, [id, when])
  return [
    show,
    () => {
      setShow(false)
      void markCoach(id, ...also)
    },
  ]
}

/**
 * 여러 코치 중 지금 띄울 하나 (학습 화면처럼 한 화면에 여럿이 겹칠 때).
 * cands: 지금 띄울 수 있는 코치 id (아니면 false), 앞에 있을수록 먼저. [띄울 id, 닫기]
 */
export function useCoachPick(cands: (string | false | null | undefined)[]): [string | null, () => void] {
  const [seen, setSeen] = useState<Record<string, number> | null>(seenCache)
  const [active, setActive] = useState<string | null>(null)
  useEffect(() => {
    if (!seen) void seenMap().then(setSeen)
  }, [seen])
  const key = cands.map((c) => c || '-').join('|')
  useEffect(() => {
    if (!seen || active) return
    const pick = cands.find((c): c is string => !!c && !seen[c])
    if (pick) setActive(pick)
  }, [key, seen, active]) // eslint-disable-line react-hooks/exhaustive-deps
  return [
    active,
    () => {
      if (!active) return
      setSeen((m) => ({ ...(m ?? {}), [active]: Date.now() }))
      void markCoach(active)
      setActive(null)
    },
  ]
}

/**
 * 몸짓을 되풀이하는 클라드 (몸짓 사이에 잠깐 숨 고르기). 몸짓을 여러 개 주면 돌아가며 한다.
 * 처음 나올 때는 위에서 뛰어내려 납작해졌다 일어나고, 발밑에 먼지와 반짝이가 튄다 (12/22).
 * roomy: 옆에 든 물건(칠판, 디제잉 판)이 잘리지 않게 그리는 칸만 양옆으로 넓힌다. 차지하는 자리는 그대로라 옆이 빈 곳에서만 쓴다 (12/22)
 */
export function ClawdActor({ move, px = 6, className, roomy = false }: { move: ClawdMove | readonly ClawdMove[]; px?: number; className?: string; roomy?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const list = typeof move === 'string' ? move : move.join(' ')
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const d = Math.min(2, window.devicePixelRatio || 1)
    const side = roomy ? 8 * px : 0
    const W = 22 * px + side * 2
    const H = 19 * px
    cv.width = W * d
    cv.height = H * d
    cv.style.width = `${W}px`
    cv.style.marginInline = side ? `${-side}px` : ''
    cv.style.height = `${H}px`
    cv.style.maxWidth = 'none'
    const c = cv.getContext('2d')!
    c.imageSmoothingEnabled = false
    const moves = list.split(' ') as ClawdMove[]
    const total = moves.reduce((n, m) => n + CLAWD_MOVES[m] + REST, 0)
    const t0 = performance.now()
    let raf = 0
    if (reducedMotion()) {
      drawClawd(c, cv.width / 2, cv.height - 2 * d, Math.max(1, Math.round(px * d)), { eyes: 'happy' }, 1)
      return
    }
    // 보일 때만 30fps 로 돈다 (12/20 D25: 스크롤 밖·앱이 뒤로 가도 화면 주사율로 계속 그리던 것)
    let onScreen = true
    let last = 0
    const want = () => onScreen && !document.hidden
    const kick = () => {
      if (!raf && want()) raf = requestAnimationFrame(frame)
    }
    const stop = () => {
      cancelAnimationFrame(raf)
      raf = 0
    }
    const frame = (now: number) => {
      raf = 0
      if (!want()) return
      raf = requestAnimationFrame(frame)
      if (now - last < 1000 / 30 - 1) return
      last = now
      const p = Math.max(1, Math.round(px * d))
      const kk = p / 0.075
      const x = cv.width / 2
      const ground = cv.height - 2 * d
      c.clearRect(0, 0, cv.width, cv.height)
      const age = (now - t0) / 1000
      if (age < ENTER) return drawEnter(c, x, ground, p, age)
      let t = (age - ENTER) % total
      let i = 0
      while (t > CLAWD_MOVES[moves[i]] + REST && i < moves.length - 1) t -= CLAWD_MOVES[moves[i++]] + REST
      const T = CLAWD_MOVES[moves[i]]
      if (t <= T) {
        const r = clawdMovePose(moves[i], t)
        drawClawd(c, x, ground - r.lift * kk * 0.5, p, r.pose, 1)
      } else {
        // 쉬는 동안: 가슴을 폈다 내리며 숨 쉬고, 한 번 깜빡
        const k = (t - T) / REST
        drawClawd(c, x, ground, p, { eyes: k > 0.45 && k < 0.6 ? 'closed' : 'happy', sy: 1 + Math.sin(k * Math.PI * 2) * 0.05, breath: k < 0.5 }, 1)
      }
    }
    const onVis = () => (document.hidden ? stop() : kick())
    document.addEventListener('visibilitychange', onVis)
    const io =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(([e]) => {
            onScreen = !!e && e.isIntersecting
            if (onScreen) kick()
            else stop()
          })
    io?.observe(cv)
    kick()
    return () => {
      stop()
      onScreen = false
      document.removeEventListener('visibilitychange', onVis)
      io?.disconnect()
    }
  }, [list, px, roomy])
  return <canvas ref={ref} aria-hidden className={className} />
}

/**
 * 「공부 효과」 한 줄 (12/19): 끝 괄호 속 근거(해가 든 것)는 아래 작은 줄로 떼어 낸다 — 「…McGaugh 2004 · 유머 / 효과」처럼
 * 근거 가운데서 줄이 갈리던 것. 근거가 여럿이면(「 · 」로 이음) 하나씩 끊기지 않게 묶는다. 가운뎃점은 화면에 안 쓴다.
 */
function WhyLine({ why }: { why: string }) {
  const m = why.match(/^(.*\S)\s*\(([^()]*\d{4}[^()]*)\)\s*\.?$/)
  if (!m) return <>📚 <b className="text-foreground">공부 효과</b> {stick(why)}</>
  const body = stick(/[.!?]$/.test(m[1]) ? m[1] : `${m[1]}.`)
  const refs = m[2].split(/\s+·\s+/).map((r) => r.replace(/·/g, ', '))
  return (
    <>
      📚 <b className="text-foreground">공부 효과</b> {body}
      <span className="mt-1 flex flex-wrap gap-x-3 text-cap leading-4 text-muted-foreground">
        {refs.map((r) => (
          <span key={r} className="whitespace-nowrap">
            {r}
          </span>
        ))}
      </span>
    </>
  )
}

const REST = 0.7
/** 등장: 0.24초 떨어짐 → 납작 → 일어남 */
const ENTER = 0.62
function drawEnter(c: CanvasRenderingContext2D, x: number, ground: number, p: number, t: number) {
  const fall = Math.min(1, t / 0.24)
  if (fall < 1) return drawClawd(c, x, ground - (1 - fall * fall) * 12 * p, p, { eyes: 'closed', armF: 2, armB: 2, sy: 1.12, sx: 0.92 }, 1)
  const k = (t - 0.24) / (ENTER - 0.24)
  const up = back(Math.min(1, k * 1.4), 2.4)
  drawClawd(c, x, ground, p, { eyes: k < 0.35 ? 'closed' : 'happy', sy: 0.72 + 0.28 * up, sx: 1.16 - 0.16 * up, dust: Math.min(0.99, k * 1.5) }, 1)
  // 발밑에서 튀는 반짝이
  const colors = ['#FFD66B', '#ff8fb1', '#7cc8ff', '#fff8ea']
  c.globalAlpha = Math.max(0, 1 - k)
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * (0.12 + (0.76 * i) / 9)
    const r = (5 + (i % 3) * 2) * Math.sqrt(k) + 5
    c.fillStyle = colors[i % 4]
    c.fillRect(Math.round(x + Math.cos(a) * r * p), Math.round(ground - Math.sin(a) * r * 0.75 * p), p, p)
  }
  c.globalAlpha = 1
}

/** 안의 글이 길어지거나 짧아지면 높이가 부드럽게 따라가는 칸 */
function Grow({ children }: { children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null)
  const [h, setH] = useState<number>()
  useLayoutEffect(() => {
    const el = inner.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setH(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div className="coach-grow max-h-[44dvh] overflow-y-auto overscroll-contain [scrollbar-width:none]" style={{ height: h }}>
      <div ref={inner} className="flex flex-col gap-3">
        {children}
      </div>
    </div>
  )
}

/** 비출 칸을 화면 위에서 이만큼 아래에 둔다 */
const SPOT_TOP = 80

function isFixed(el: Element | null): boolean {
  for (let x = el; x; x = x.parentElement) if (getComputedStyle(x).position === 'fixed') return true
  return false
}

/** 클라드 코치: 말풍선 몇 마디 + 비춤 */
export function Coach({ steps, onDone, title = '클라드' }: { steps: CoachStep[]; onDone: () => void; title?: string }) {
  const [i, setI] = useState(0)
  const [n, setN] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  /** 비출 칸의 모서리 (둥근 단추는 동그랗게 비춘다) */
  const [radius, setRadius] = useState(24)
  const step = steps[i]
  /** 화면에 쓰는 글 (닫는 괄호와 조사가 줄 끝에서 갈리지 않게) */
  const say = stick(step.say)
  const full = n >= say.length
  // 닫을 때는 짧게 흐려진 뒤에 치운다. 두 번 눌러도 한 번만
  const [closing, setClosing] = useState(false)
  const closed = useRef(false)
  const close = () => {
    if (closed.current) return
    closed.current = true
    if (reducedMotion()) return doneRef.current()
    setClosing(true)
    setTimeout(() => doneRef.current(), 180)
  }
  const closeRef = useRef(close)
  closeRef.current = close

  // 한 글자씩 (누르면 바로 다). 「애니메이션 줄이기」면 한 번에 (12/19 접근성)
  useEffect(() => {
    if (reducedMotion()) return setN(say.length)
    setN(0)
    // 다 쓰면 멈춘다 (12/24 QA H7: 글이 다 나온 뒤에도 26ms 마다 돌았다). 시간이 아니라 다 썼는지로 멈춘다 (X2: 화면이 버벅이면 덜 쓴 채 멈췄다)
    const t = setInterval(
      () =>
        setN((x) => {
          if (x + 1 >= say.length) clearInterval(t)
          return Math.min(say.length, x + 1)
        }),
      26,
    )
    return () => clearInterval(t)
  }, [i, say])
  useEffect(() => {
    sfx.stage()
  }, [])
  // 휴대폰 뒤로 키·Esc = 닫기 (12/19 접근성 A5)
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  useBackGuard(() => closeRef.current())
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // 비출 칸 찾기: 화면 위쪽으로 굴린 뒤, 멈추면 자리를 잰다
  useLayoutEffect(() => {
    const el = step.target ? document.querySelector<HTMLElement>(`[data-coach="${step.target}"]`) : null
    if (!el) return setRect(null)
    setRadius(Math.max(24, (parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0) + 6))
    const measure = () => {
      const r = el.getBoundingClientRect()
      // 아직 안 뜬 칸(자료를 못 읽은 라디오 등)은 비추지 않는다
      setRect(r.width > 8 && r.height > 8 ? r : null)
    }
    let t: ReturnType<typeof setTimeout>
    const settle = (ms = 140) => {
      clearTimeout(t)
      t = setTimeout(measure, ms)
    }
    // 비출 칸을 화면 위쪽에 두고 말풍선은 아래에 (긴 칸도 가리지 않게). 떠 있는 메뉴는 굴릴 필요가 없다
    const root = document.documentElement
    const to = Math.min(root.scrollHeight - window.innerHeight, Math.max(0, window.scrollY + el.getBoundingClientRect().top - SPOT_TOP))
    if (!isFixed(el) && Math.abs(to - window.scrollY) > 8) {
      // 굴러가는 동안은 비춤을 끈다 (12/22: 지나가는 다른 칸을 비추며 따라다녔다). 안 굴러가면 앞 칸에서 미끄러져 간다
      setRect(null)
      window.scrollTo({ top: to, behavior: reducedMotion() ? 'auto' : 'smooth' })
      settle(380)
    } else settle(40)
    const again = () => settle()
    window.addEventListener('resize', again)
    window.addEventListener('scroll', again, true)
    // 위쪽 카드가 늦게 떠서 자리가 밀리면 다시 잰다
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(again)
    ro?.observe(document.body)
    // 화면 높이는 그대로인데 칸만 밀릴 때가 있다 (학습 화면의 친구 줄이 늦게 떠서 카드가 30px 내려간다).
    // 위의 세 가지로는 못 잡으니, 처음 3초 동안 가끔 다시 재서 달라졌을 때만 옮긴다 (12/24 QA).
    // 두 번 이어서 같은 자리일 때만 옮긴다: 굴러가거나 칸이 움직이는 동안에는 따라다니지 않는다
    type Box = { top: number; left: number; width: number; height: number }
    const same = (a: Box, b: Box) => Math.abs(a.top - b.top) < 1 && Math.abs(a.left - b.left) < 1 && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1
    let checks = 0
    let seen: Box | null = null
    const watch = setInterval(() => {
      if (++checks > 10) return clearInterval(watch)
      const r = el.getBoundingClientRect()
      const steady = !!seen && same(seen, r)
      seen = r
      if (!steady) return
      const ok = r.width > 8 && r.height > 8
      setRect((p) => (!ok ? null : p && same(p, r) ? p : r))
    }, 300)
    return () => {
      clearInterval(watch)
      clearTimeout(t)
      window.removeEventListener('resize', again)
      window.removeEventListener('scroll', again, true)
      ro?.disconnect()
    }
  }, [step.target])

  const next = () => {
    if (!full) return setN(say.length)
    if (i < steps.length - 1) {
      sfx.milestone()
      setI(i + 1)
    } else close()
  }
  // 말풍선은 아래가 기본. 비춘 칸이 화면 끝이라 위로 못 올라와 아래를 차지하면 위로
  // (12/22: 위아래 중 넓은 쪽으로. 큰 글자나 작은 폰에서 비춘 칸을 덜 가린다)
  const below = rect ? window.innerHeight - rect.bottom : 0
  const atTop = !!rect && below < 340 && rect.top > below
  const pad = 6

  return (
    <div className={cn('coach-root fixed inset-0 z-[60]', closing && 'coach-out')} role="dialog" aria-modal="true" aria-label={`${title}의 설명`}>
      {rect ? (
        <div
          aria-hidden
          className="coach-spot pointer-events-none absolute"
          style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, borderRadius: radius,
            // 노란 테두리와 바깥 어둠을 한 그림자에 (12/22: 어둠을 style 로 따로 주면 ring 클래스를 덮어 테두리가 안 보였다)
            boxShadow: '0 0 0 3px color-mix(in srgb, var(--warning) 90%, transparent), 0 0 0 200vmax rgb(0 0 0 / 0.62)' }}
        >
          <span key={i} className="coach-ping absolute inset-0 rounded-[inherit] ring-2 ring-warning/60" />
        </div>
      ) : (
        <div aria-hidden className="absolute inset-0 bg-black/62" />
      )}
      <div className={cn('absolute inset-x-0 flex flex-col px-side-4', atTop ? 'top-0 pt-[max(48px,env(safe-area-inset-top))]' : 'bottom-0 pb-sheet')}>
        <div className="mx-auto flex w-full max-w-[440px] flex-col">
          {/* 폰을 가로로 눕히면 비춘 칸이 말풍선 바로 위라 클라드가 그 제목을 가렸다: 제목이 없는 오른쪽 끝에 선다 (12/28) */}
          <div key={`${i}-${atTop}`} className={cn('-mb-1 ml-3 self-start [@media(max-height:500px)]:mr-3 [@media(max-height:500px)]:self-end', i === 0 ? 'coach-peek' : 'coach-hop')}>
            <ClawdActor move={step.move} px={6} roomy />
          </div>
          <div className="coach-bubble relative flex flex-col gap-3 rounded-3xl border bg-card px-5 pt-4 pb-4 text-left shadow-[0_12px_40px_rgba(0,0,0,0.45)]" onClick={next}>
            {/* 말풍선 꼬리 → 클라드 */}
            <span aria-hidden className="absolute -top-2 left-16 size-4 [@media(max-height:500px)]:right-16 [@media(max-height:500px)]:left-auto rotate-45 border-t border-l bg-card" />
            <div className="flex items-center justify-between text-cap font-semibold text-primary">
              <span>{title}</span>
              <span className="flex gap-1">
                {steps.map((_, k) => (
                  <span key={k} className={cn('h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none', k === i ? 'w-4 bg-primary' : 'w-1.5 bg-muted-foreground/30')} />
                ))}
              </span>
            </div>
            {/* 화면 읽기엔 한 글자씩이 아니라 한 번에 (aria-live) */}
            <p className="sr-only" aria-live="polite">
              {step.say} {step.why ? `공부 효과, ${step.why.replace(/\s*·\s*/g, ', ')}` : ''}
            </p>
            <Grow>
              {/* 아직 안 나온 글자도 투명하게 자리를 잡아 둔다: 낱말이 줄 끝에서 다음 줄로 튀거나 말풍선이 줄마다 커지지 않게 (12/22) */}
              <p aria-hidden className="min-h-14 text-lead leading-7 font-semibold break-keep">
                {say.slice(0, n)}
                {!full && <span className="opacity-0">{say.slice(n)}</span>}
              </p>
              {step.why && (
                <p className={cn('coach-why rounded-xl bg-muted/70 px-3 py-2 text-meta leading-5 text-muted-foreground break-keep', full ? 'opacity-100' : 'translate-y-2 opacity-0')}>
                  <WhyLine why={step.why} />
                </p>
              )}
            </Grow>
            <div className="flex items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
              {/* 마지막 장에는 빈 단추를 두지 않는다 (12/24 QA H5: 글 없는 단추가 「버튼」으로만 읽혔다) */}
              {i < steps.length - 1 ? (
                <button className="tap-44 px-1 py-2 text-meta text-muted-foreground" onClick={close}>
                  건너뛰기
                </button>
              ) : (
                <span />
              )}
              <Button size="sm" className={cn('min-w-24', full && 'coach-ready')} onClick={next}>
                {i < steps.length - 1 ? '다음' : '알겠어요!'}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
