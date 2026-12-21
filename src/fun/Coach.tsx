import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CLAWD_MOVES, clawdMovePose, drawClawd, type ClawdMove } from '@/components/clawd'
import { Button } from '@/components/ui/button'
import { getKV, setKV } from '@/db/db'
import { sfx } from '@/lib/sfx'
import { useBackGuard } from '@/lib/backKey'

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
import { cn } from '@/lib/utils'

/*
 * 클라드 코치 (12/8, 도파민 모드 온보딩).
 * - 기능을 처음 만나는 그 자리에서 한 번만 (앞에 몰아서 하는 둘러보기는 대개 건너뛰니까)
 * - 클라드가 몸짓을 하며 말풍선으로 두세 마디, 설명하는 단추·칸은 밝게 비춘다 (data-coach="이름")
 * - 말마다 「재미」 한 줄 + 「공부 효과」 한 줄: 재미 장치가 모두 공부 장치라는 걸 같이 보여 준다
 * - 본 것은 KV coachSeen 에 남긴다. 설정 → 도파민 모드에서 다시 볼 수 있다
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

export async function markCoach(id: string) {
  const m = { ...(await seenMap()), [id]: Date.now() }
  seenCache = m
  await setKV('coachSeen', m)
}

/** 백업을 되돌린 뒤: 되돌린 「본 코치」 목록을 다시 읽게 (Duet X7) */
export function forgetCoachCache() {
  seenCache = null
}

export async function resetCoach() {
  seenCache = {}
  await setKV('coachSeen', {})
}

/** when 이 참이 되면, 아직 안 본 코치를 한 번 띄운다. [보이나, 닫기] */
export function useCoach(id: string, when: boolean): [boolean, () => void] {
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
      void markCoach(id)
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

/** 몸짓을 되풀이하는 클라드 (몸짓 사이에 잠깐 숨 고르기) */
export function ClawdActor({ move, px = 6, className }: { move: ClawdMove; px?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const d = Math.min(2, window.devicePixelRatio || 1)
    const W = 22 * px
    const H = 19 * px
    cv.width = W * d
    cv.height = H * d
    cv.style.width = `${W}px`
    cv.style.height = `${H}px`
    const c = cv.getContext('2d')!
    c.imageSmoothingEnabled = false
    const T = CLAWD_MOVES[move]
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
      const t = ((now - t0) / 1000) % (T + 0.7)
      const p = Math.max(1, Math.round(px * d))
      const kk = p / 0.075
      c.clearRect(0, 0, cv.width, cv.height)
      if (t <= T) {
        const r = clawdMovePose(move, t)
        drawClawd(c, cv.width / 2, cv.height - 2 * d - r.lift * kk * 0.5, p, r.pose, 1)
      } else drawClawd(c, cv.width / 2, cv.height - 2 * d, p, { eyes: 'happy', sy: 1 + Math.sin(now / 300) * 0.015 }, 1)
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
  }, [move, px])
  return <canvas ref={ref} aria-hidden className={className} />
}

/**
 * 「공부 효과」 한 줄 (12/19): 끝 괄호 속 근거(해가 든 것)는 아래 작은 줄로 떼어 낸다 — 「…McGaugh 2004 · 유머 / 효과」처럼
 * 근거 가운데서 줄이 갈리던 것. 근거가 여럿이면(「 · 」로 이음) 하나씩 끊기지 않게 묶는다. 가운뎃점은 화면에 안 쓴다.
 */
function WhyLine({ why }: { why: string }) {
  const m = why.match(/^(.*\S)\s*\(([^()]*\d{4}[^()]*)\)\s*\.?$/)
  if (!m) return <>📚 <b className="text-foreground">공부 효과</b> {why}</>
  const body = /[.!?]$/.test(m[1]) ? m[1] : `${m[1]}.`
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

/** 클라드 코치: 말풍선 몇 마디 + 비춤 */
export function Coach({ steps, onDone, title = '클라드' }: { steps: CoachStep[]; onDone: () => void; title?: string }) {
  const [i, setI] = useState(0)
  const [n, setN] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const step = steps[i]
  const full = n >= step.say.length

  // 한 글자씩 (누르면 바로 다). 「애니메이션 줄이기」면 한 번에 (12/19 접근성)
  useEffect(() => {
    if (reducedMotion()) return setN(step.say.length)
    setN(0)
    const t = setInterval(() => setN((x) => (x >= step.say.length ? x : x + 1)), 26)
    return () => clearInterval(t)
  }, [i, step.say])
  useEffect(() => {
    sfx.stage()
  }, [])
  // 휴대폰 뒤로 키·Esc = 닫기 (12/19 접근성 A5)
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  useBackGuard(() => doneRef.current())
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && doneRef.current()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // 비출 칸 찾기: 화면 가운데로 굴린 뒤 자리를 잰다
  useLayoutEffect(() => {
    setRect(null)
    if (!step.target) return
    const el = document.querySelector<HTMLElement>(`[data-coach="${step.target}"]`)
    if (!el) return
    // 비출 칸을 화면 위쪽에 두고 말풍선은 아래에 (긴 칸도 가리지 않게)
    el.style.scrollMarginTop = '72px'
    el.scrollIntoView({ block: 'start', behavior: 'smooth' })
    const measure = () => setRect(el.getBoundingClientRect())
    const t = setTimeout(measure, 380)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      clearTimeout(t)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [step.target])

  const next = () => {
    if (!full) return setN(step.say.length)
    if (i < steps.length - 1) {
      sfx.milestone()
      setI(i + 1)
    } else onDone()
  }
  // 말풍선은 아래가 기본. 비춘 칸이 화면 끝이라 위로 못 올라와 아래를 차지하면 위로
  const atTop = !!rect && rect.bottom > window.innerHeight - 320 && rect.top > 320
  const pad = 6

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={`${title}의 설명`}>
      {rect ? (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-2xl ring-4 ring-warning/90 transition-all duration-300"
          style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, boxShadow: '0 0 0 200vmax rgb(0 0 0 / 0.62)' }}
        >
          <span className="absolute inset-0 animate-ping rounded-2xl ring-2 ring-warning/60" />
        </div>
      ) : (
        <div aria-hidden className="absolute inset-0 bg-black/62" />
      )}
      <div className={cn('absolute inset-x-0 flex flex-col px-4', atTop ? 'top-0 pt-[max(56px,env(safe-area-inset-top))]' : 'bottom-0 pb-sheet')}>
        <div className="mx-auto flex w-full max-w-[440px] flex-col">
          <ClawdActor key={`${i}-${step.move}`} move={step.move} px={6} className="-mb-1 ml-3" />
          <div className="sheet-in relative flex flex-col gap-3 rounded-3xl border bg-card px-5 pt-4 pb-4 text-left shadow-[0_12px_40px_rgba(0,0,0,0.45)]" onClick={next}>
            {/* 말풍선 꼬리 → 클라드 */}
            <span aria-hidden className="absolute -top-2 left-16 size-4 rotate-45 border-t border-l bg-card" />
            <div className="flex items-center justify-between text-cap font-semibold text-primary">
              <span>{title}</span>
              <span className="flex gap-1">
                {steps.map((_, k) => (
                  <span key={k} className={cn('size-1.5 rounded-full', k === i ? 'bg-primary' : 'bg-muted-foreground/30')} />
                ))}
              </span>
            </div>
            {/* 화면 읽기엔 한 글자씩이 아니라 한 번에 (aria-live) */}
            <p className="sr-only" aria-live="polite">
              {step.say} {step.why ? `공부 효과, ${step.why}` : ''}
            </p>
            <p aria-hidden className="min-h-14 text-lead leading-7 font-semibold break-keep">
              {step.say.slice(0, n)}
              {!full && <span className="animate-pulse">▍</span>}
            </p>
            {step.why && (
              <p className={cn('rounded-xl bg-muted/70 px-3 py-2 text-meta leading-5 text-muted-foreground transition-opacity break-keep', full ? 'opacity-100' : 'opacity-0')}>
                <WhyLine why={step.why} />
              </p>
            )}
            <div className="flex items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
              <button className="px-1 py-2 text-meta text-muted-foreground" onClick={onDone}>
                {i < steps.length - 1 ? '건너뛰기' : ''}
              </button>
              <Button size="sm" className="min-w-24" onClick={next}>
                {i < steps.length - 1 ? '다음' : '알겠어요!'}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
