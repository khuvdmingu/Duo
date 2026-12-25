import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { aside, sfx } from '@/lib/sfx'
import { FaceSprite } from './FaceSprite'
import { faceFor, type Face } from './emote'
import { hypeSfx } from './hypeSfx'
import { fineMotion, hypeFace } from './lab'
import { CountUp, Fliers, Impact, SlamText, emojiFliers, heartFliers, rainFliers, useSlide, type Flier } from './fine/parts'
import { cn } from '@/lib/utils'
import { hype, onHype, onHypeClear, type HypeEv, type HypeLine, type HypeShow } from './hype'

/*
 * 주접 채팅 화면 (도파민 모드, 12/13). 학습 화면 위에 떠서 누르기를 막지 않는다 (pointer-events: none).
 * 채팅은 글자·그림·입력칸을 가리지 않는 가장 큰 빈 띠(아래쪽 단추 줄 바로 위를 먼저)에 쌓인다.
 * 반응 하나는 마지막 줄이 뜬 뒤 읽을 만큼(줄 수에 따라 5~9초) 남았다가 흐려지며 사라진다. 그 전에 다음 반응이 오면 위로 밀린다.
 *   12/13 오후 「빨리 사라져서 못 읽겠어」 → 시간으로 안 지우게 했다가, 12/13 밤 폰 「계속 가만히 떠 있어 가려서」(새 단어 훑기에서
 *   지난 카드 대사가 새 카드 위에 남음) → 예전 3.6초보다 넉넉한 시간으로 다시 지운다 (lifeOf).
 *   12/21 폰: 앞 카드의 「잘한다」가 아직 안 푼 듣기 카드 위에 남아 채점처럼 보임 → 새 카드에 글자를 쓰기 시작하면 바로 지운다 (clearHype).
 * 지난 반응 줄은 흐리게. 남아 있는 동안 화면이 바뀌면(뜻 보기·피드백·스크롤) 빈 띠를 다시 재서 새 글자를 가리지 않게.
 * 빈 띠가 없으면(자판이 올라왔을 때 등) 아래 단추 줄 윗여백에 한 줄만.
 * 줄 앞 픽셀 프로필(12/22, emote.ts)은 바탕 없이 말풍선 밖에 서서 친 말에 맞춰 표정이 바뀐다. 설정에서 끌 수 있다.
 * 하트는 오른쪽 가장자리에서 떠오르고, 큰 폭발 때만 도장 글씨·이모지 비·후원 알림·번쩍.
 * 12/25: 촘촘한 움직임(fineMotion)이면 같은 때, 같은 자리에 fine/parts.tsx 의 부품을 쓴다. 뜨고 지는 시각과 소리는 두 판이 같다.
 */

const NICK_COLORS = ['#ff8a8a', '#ffcf6b', '#8fe3a1', '#7cc8ff', '#c9a2ff', '#ff9de2', '#6ee7e0', '#ffb37c']
const colorOf = (s: string) => NICK_COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % NICK_COLORS.length]
const HEARTS = { love: ['❤️', '🧡', '💛', '💜', '💙', '👍', '😍'], pat: ['🫶', '🙏', '💪', '🍀'] }
/** 한꺼번에 들고 있는 채팅 줄 수 (보이는 건 빈 띠에 들어가는 만큼, 나머지는 위로 잘림) */
const KEEP_LINES = 10
const LINE_GAP = { small: 280, big: 170, wave: 90 }
/** 반응 하나가 마지막 줄이 뜬 뒤 남는 시간 (줄이 많을수록 길게, 5~9초) */
const lifeOf = (lines: number) => Math.min(9000, 4000 + 1000 * lines)
/** 흐려지며 사라지는 시간 (줄의 transition-opacity duration-300 보다 조금 길게) */
const FADE_MS = 400
/** 촘촘한 판은 줄마다 조금씩 늦게 빠져서 더 오래 둔다 */
const FADE_FINE_MS = 700

interface Band {
  top: number
  bottom: number
  /** 채팅을 붙인 빈 띠의 윗변 (도장 글씨는 채팅 위 남은 빈자리에) */
  gapTop?: number
}
interface Line extends HypeLine {
  id: number
  color: string
  face?: Face
  /** 몇 번째 반응에서 나온 줄인지 (지난 반응은 흐리게) */
  batch: number
  /** 그 반응의 몇 번째 줄인지 (사라질 때 차례로) */
  nth: number
}
interface Particle {
  id: number
  ch: string
  x: number
  y: number
  dx: number
  dur: number
  delay: number
  size: number
}

let uid = 0
const next = () => ++uid
let batchSeq = 0

/** 학습 화면에 하나만 둔다. outro 를 주면 뜨자마자 그 일로 한 번 반응 (한 판 끝 화면) */
export function HypeChat({ outro }: { outro?: HypeEv }) {
  const [lines, setLines] = useState<Line[]>([])
  /** 사라지는 중인 반응 묶음 (opacity 0 으로 흐려진 뒤 줄을 뺀다) */
  const [fading, setFading] = useState<ReadonlySet<number>>(() => new Set())
  /** 이 번호까지의 반응은 한꺼번에 흐리게 지우는 중 (clear) */
  const [cleared, setCleared] = useState(0)
  const [band, setBand] = useState<Band | null>(null)
  const [hearts, setHearts] = useState<Particle[]>([])
  const [rain, setRain] = useState<Particle[]>([])
  const [stamp, setStamp] = useState<{ id: number; text: string; tone: string; y: number } | null>(null)
  const [donate, setDonate] = useState<({ id: number; top: number } & NonNullable<HypeShow['donate']>) | null>(null)
  const [badge, setBadge] = useState('LIVE')
  const [flashId, setFlashId] = useState(0)
  const [fine] = useState(fineMotion)
  const [fliers, setFliers] = useState<{ hearts: Flier[]; rain: Flier[]; coins: Flier[] }>({ hearts: [], rain: [], coins: [] })
  const addFliers = (k: 'hearts' | 'rain' | 'coins', xs: Flier[]) => {
    setFliers((f) => ({ ...f, [k]: [...f[k].slice(-36), ...xs] }))
    const ids = new Set(xs.map((x) => x.id))
    const end = Math.max(...xs.map((x) => x.life + (x.delay ?? 0)))
    later(end * 1000 + 60, () => setFliers((f) => ({ ...f, [k]: f[k].filter((x) => !ids.has(x.id)) })))
  }
  const [viewers, setViewers] = useState(() => 800 + Math.floor(Math.random() * 600))
  const chatRef = useRef<HTMLDivElement>(null)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const later = (ms: number, f: () => void) => {
    const t = setTimeout(() => {
      timers.current.delete(t)
      f()
    }, ms)
    timers.current.add(t)
  }

  /** 이 번호까지의 반응은 지웠다 (아직 안 뜬 줄도 띄우지 않는다) */
  const cutoff = useRef(0)
  /**
   * 지운 횟수. 지우기 전에 시작한 반응의 늦게 뜨는 것(도장·후원·이모지 비·큰 소리)도 띄우지 않는다
   * (12/24 QA H4: 되돌리기나 다음 카드 입력으로 채팅 줄만 지워지고 되돌린 답의 도장과 후원은 그대로 떴다)
   */
  const clears = useRef(0)
  const clear = () => {
    clears.current++
    setStamp(null)
    setDonate(null)
    setRain((r: Particle[]) => (r.length ? [] : r)) // 글자마다 다시 그리지 않게 (X5)
    setFliers((f) => (f.rain.length || f.coins.length ? { ...f, rain: [], coins: [] } : f))
    if (cutoff.current === batchSeq) return
    cutoff.current = batchSeq
    const cut = batchSeq
    setCleared(cut)
    later(FADE_MS, () => setLines((xs) => xs.filter((x) => x.batch > cut)))
  }

  useEffect(() => {
    const ts = timers.current
    const off = onHype((s) => play(s))
    const offClear = onHypeClear(clear)
    // 답을 쓰기 시작하면 앞 카드의 반응은 치운다
    const onInput = () => clear()
    document.addEventListener('input', onInput)
    // 제목용 글꼴(네모반듯체)을 미리 받아 둔다 — 첫 도장 글씨가 기본 글꼴로 번쩍이지 않게
    void document.fonts?.load("400 1em 'NemoBandeut'", '폼미쳤다').catch(() => {})
    if (outro) later(500, () => hype(outro))
    return () => {
      off()
      offClear()
      document.removeEventListener('input', onInput)
      ts.forEach(clearTimeout)
      ts.clear()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function play(s: HypeShow) {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const c0 = clears.current
    const alive = () => clears.current === c0
    // 다음 카드·피드백 화면이 그려진 뒤에 빈 곳을 잰다
    later(140, () => {
      if (!alive()) return
      const b = freeBand()
      setBand(b)
      const gap = s.big ? LINE_GAP.big : LINE_GAP.small
      const batch = s.lines.length ? ++batchSeq : batchSeq
      const faces = hypeFace()
      // 도배 줄은 우르르, 나머지는 읽을 틈을 두고
      let at = 0
      const times = s.lines.map((ln, i) => (i ? (at += ln.wave ? LINE_GAP.wave : gap) : 0))
      s.lines.forEach((ln, i) =>
        later(times[i], () => {
          if (batch <= cutoff.current || !alive()) return
          const id = next()
          setLines((xs) => [...xs.slice(-(KEEP_LINES - 1)), { ...ln, id, batch, nth: i, color: ln.bot ? '#9ad0ff' : colorOf(ln.nick), face: faces && !ln.sys ? faceFor(s.tone, ln) : undefined }])
          if (ln.bot) hypeSfx.cue('bot')
          else if (ln.sys) hypeSfx.cue('notice')
          else if (!ln.wave || i % 2 === 0) {
            if (s.tone === 'live') aside(sfx.chat)
            else hypeSfx.tick(s.tone)
          }
        }),
      )
      // 마지막 줄이 뜨고 읽을 만큼 지나면 이 반응을 흐리게 지운다 (그 사이 새 반응이 오면 위로 밀려 먼저 빠질 수 있다)
      if (s.lines.length)
        later(times[times.length - 1] + lifeOf(s.lines.length), () => {
          setFading((f) => new Set(f).add(batch))
          later(fine ? FADE_FINE_MS : FADE_MS, () => {
            setLines((xs) => xs.filter((x) => x.batch !== batch))
            setFading((f) => {
              const nf = new Set(f)
              nf.delete(batch)
              return nf
            })
          })
        })
      if (s.lines.length) setBadge(s.badge)
      if (s.viewers) setViewers((v) => v + s.viewers!)
      if (s.hearts && fine) addFliers('hearts', heartFliers(s.hearts, HEARTS[s.heartSet], b.bottom))
      else if (s.hearts && !reduce) {
        const ps = Array.from({ length: s.hearts }, (_, i) => {
          const set = HEARTS[s.heartSet]
          return { id: next(), ch: set[Math.floor(Math.random() * set.length)], x: 0, y: b.bottom - 8, dx: (Math.random() - 0.5) * 50, dur: 1600 + Math.random() * 900, delay: i * 90 + Math.random() * 120, size: 18 + Math.random() * 10 }
        })
        setHearts((h) => [...h.slice(-30), ...ps])
        const ids = new Set(ps.map((p) => p.id))
        later(3400, () => setHearts((h) => h.filter((p) => !ids.has(p.id))))
      }
      // 순간 소리(동전, 칼)가 먼저, 큰 소리는 그 뒤에 이어진다
      if (s.cue) hypeSfx.cue(s.cue)
      if (s.big) {
        const { tone } = s
        later(s.cue ? 260 : 0, () => {
          if (!alive()) return
          if (s.heartSet === 'pat') hypeSfx.bad(tone)
          else if (tone === 'live') aside(sfx.airhorn)
          else hypeSfx.big(tone)
        })
        if (!reduce) setFlashId(next())
      }
      if (s.stamp) {
        const id = next()
        // 채팅 위 남은 빈자리가 넉넉하면 그 가운데, 아니면 화면 42% 높이 (채팅과 겹치지 않게)
        const above = b.gapTop !== undefined ? b.top - b.gapTop : 0
        const y = above > 90 ? b.gapTop! + above / 2 : window.innerHeight * 0.42
        setStamp({ id, text: s.stamp.text, tone: s.stamp.tone, y })
        // 글씨가 떨어져 닿는 때 (fun.css hype-stamp 14%)
        later(170, () => alive() && hypeSfx.cue('stamp'))
        // 글자마다 24ms 씩 늦게 떨어져서 그만큼 더 둔다 (fine.css fx-ch)
        later(fine ? 1340 + Math.min(16, s.stamp.text.length) * 24 : 1300, () => setStamp((x) => (x?.id === id ? null : x)))
      }
      if (s.rain && fine) {
        const bars = [...document.querySelectorAll('.action-bar')].map((x) => x.getBoundingClientRect()).filter((r) => r.height > 0)
        addFliers('rain', rainFliers(s.rain, bars.length ? Math.max(...bars.map((r) => r.top)) : window.innerHeight))
      } else if (s.rain && !reduce) {
        const set = s.rain
        const ps = Array.from({ length: 18 }, () => ({ id: next(), ch: set[Math.floor(Math.random() * set.length)], x: Math.random() * 100, y: 0, dx: (Math.random() - 0.5) * 80, dur: 1400 + Math.random() * 900, delay: Math.random() * 500, size: 22 + Math.random() * 14 }))
        setRain(ps)
        const ids = new Set(ps.map((p) => p.id))
        later(3000, () => setRain((r) => r.filter((p) => !ids.has(p.id))))
      }
      if (s.donate) {
        const d = s.donate
        // 큰 소리가 잦아들 즈음 후원 알림 + 후원 곡 (금액이 클수록 길고 화려하게)
        later(s.big ? (s.cue ? 1200 : 950) : 300, () => {
          if (!alive()) return
          const id = next()
          aside(() => sfx.donate(d.amount >= 30000 ? 3 : d.amount >= 5000 ? 2 : 1))
          const top = topBarBottom() + 8
          setDonate({ id, ...d, top })
          if (fine) addFliers('coins', emojiFliers(d.amount >= 30000 ? 16 : d.amount >= 5000 ? 10 : 6, d.gift.emoji, '50%', top + 34))
          later(d.amount >= 30000 ? 3400 : 3000, () => setDonate((x) => (x?.id === id ? null : x)))
        })
      }
    })
  }

  // 채팅이 남아 있는 동안 화면이 바뀌면(뜻 보기·피드백·다음 카드·스크롤) 빈 띠를 다시 잰다
  const hasLines = lines.length > 0
  useEffect(() => {
    if (!hasLines) return
    let raf = 0
    const remeasure = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() =>
        setBand((old) => {
          const b = freeBand()
          return old && Math.abs(old.top - b.top) < 2 && Math.abs(old.bottom - b.bottom) < 2 ? old : b
        }),
      )
    }
    const root = document.querySelector('[data-hype-root]') ?? document.body
    const mo = new MutationObserver((ms) => {
      // 채팅 자신이 바뀐 건 빼고
      if (ms.some((m) => !(m.target instanceof Element ? m.target : m.target.parentElement)?.closest('[data-hype]'))) remeasure()
    })
    mo.observe(root, { childList: true, subtree: true, characterData: true })
    window.addEventListener('resize', remeasure)
    window.addEventListener('scroll', remeasure, true)
    return () => {
      mo.disconnect()
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', remeasure)
      window.removeEventListener('scroll', remeasure, true)
    }
  }, [hasLines])
  // 넘치면 다 안 들어가는 줄은 통째로 숨긴다 (12/19 사용자 「주접 댓글 너무 잘려 있다」: 예전엔 위 줄이 반쯤 걸린 채 흐려졌다)
  useLayoutEffect(() => {
    const el = chatRef.current
    if (!el) return
    // 자리(offsetTop)로 잰다: 움직이는 중에 재면 다 들어가는 줄도 넘친 것으로 보인다 (12/25)
    for (const c of Array.from(el.children) as HTMLElement[]) c.style.visibility = c.offsetTop < 0 ? 'hidden' : ''
  }, [lines, band])
  // 새 줄이 오면 앞 줄이 툭 뛰지 않고 밀려 올라간다
  useSlide(chatRef, lines, fine, 'bottom')

  const h = band ? band.bottom - band.top : 0
  // 자리가 좁을 때(자판이 올라옴 등)는 가장 최근 한 줄만, 얇게 (12/13 폰: 두 줄 🤖 말풍선 위가 입력칸에 잘리던 것).
  // 12/19: 「…」로 자르지 않는다 — 다 안 들어가면 위 useLayoutEffect 가 그 줄을 숨긴다
  const compact = h < 40
  const shown = compact ? lines.slice(-1) : lines
  const lastBatch = lines.length ? lines[lines.length - 1].batch : 0
  const crowd = (n: number) => (n >= 10000 ? `${(n / 10000).toFixed(1)}만` : n.toLocaleString())
  return (
    <div data-hype aria-hidden className="pointer-events-none">
      {/* 채팅: 아래부터 쌓이고, 넘치면 위가 흐려지며 잘린다 */}
      {band && lines.length > 0 && (
        <div
          ref={chatRef}
          className="hype-chat fixed left-[calc(var(--gutter-l)+16px)] z-[35] flex flex-col justify-end gap-1 overflow-hidden"
          style={{ top: band.top, height: h, right: 'calc(var(--gutter-r) + 64px)' }}
        >
          {h >= 96 && (
            <span data-k="live" className={cn(fine ? 'fx-live' : 'hype-live', 'mb-0.5 self-start rounded-md bg-danger px-1.5 py-px text-cap font-black tracking-wide text-white')}>
              {badge} 👀 {fine ? <CountUp to={viewers} format={crowd} ms={900} /> : crowd(viewers)}
            </span>
          )}
          {shown.map((ln) => {
            const gone = fading.has(ln.batch) || ln.batch <= cleared
            const dim = gone && !fine ? ' opacity-0' : ln.batch < lastBatch ? ' opacity-55' : ''
            const move = !fine ? 'hype-line-in' : gone ? 'fx-line-out' : ln.wave ? 'fx-line fx-line-wave' : 'fx-line'
            // 지우라고 해서 지울 때(답을 쓰기 시작함)는 한꺼번에, 다 읽고 빠질 때는 차례로
            const style = fine ? { ['--i' as string]: ln.batch <= cleared ? 0 : ln.nth } : undefined
            if (ln.sys)
              return (
                <div key={ln.id} data-k={ln.id} style={style} className={move + ' shrink-0 self-start rounded-full bg-black/60 px-3 py-0.5 text-cap leading-5 text-white/80 backdrop-blur-sm transition-opacity duration-300' + dim}>
                  {ln.text}
                </div>
              )
            // 🤖: 이름 없이 이모지 자리 + 글 (줄이 길어 세 줄까지). 프로필을 켜면 로봇 얼굴이 대신한다
            // 12/13 밤 폰: 두 줄 말풍선에 둥근 모서리(16px)가 어색하고, 바깥 테두리(ring)가 채팅 칸 왼쪽 끝에서 잘려 보임 → 모서리 8px · 테두리는 안쪽(ring-inset)
            const face = ln.face && !compact
            const bubble = ln.bot ? (
              <div
                className={
                  'flex min-w-0 items-start gap-2 rounded-lg bg-sky-950/75 text-white shadow-md ring-1 ring-inset ring-sky-300/35 backdrop-blur-sm' + (compact ? ' px-3 py-0.5 text-meta leading-5' : ' px-3 py-1.5 text-note leading-5')
                }
              >
                {!face && <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-sky-300/20 text-cap leading-none">{ln.nick}</span>}
                <span className="min-w-0 break-keep text-balance">{ln.text}</span>
              </div>
            ) : (
              <div
                className={
                  // 이름과 말이 한 글로 이어진다: 길면 이름 아래로 꺾여 넓게 쓴다 (옆으로 나누면 좁은 칸에서 세 줄이 됐다)
                  'min-w-0 rounded-2xl break-keep text-white shadow-md backdrop-blur-sm' +
                  // 얇은 한 줄은 흐려지는 글 위에 얹히니 바탕을 더 진하게 (12/21 폰)
                  (compact ? ' bg-black/85 px-3 py-0.5 text-meta leading-5' : ' bg-black/60 px-3 py-1 text-note leading-5')
                }
              >
                <span className="mr-1.5 font-bold whitespace-nowrap" style={{ color: ln.color }}>
                  {ln.reply && <span className="mr-1 text-white/60">ㄴ</span>}
                  {ln.tag && (
                    <span className="mr-1 inline-block rounded px-1 text-cap leading-4 font-bold text-black/85" style={{ background: ln.tag.color }}>
                      {ln.tag.text}
                    </span>
                  )}
                  {ln.nick}
                </span>
                {ln.text}
              </div>
            )
            return (
              <div key={ln.id} data-k={ln.id} style={style} className={move + ' flex max-w-full shrink-0 items-start gap-1.5 self-start transition-opacity duration-300' + (ln.reply && !compact ? ' ml-5' : '') + dim}>
                {face && <FaceSprite face={ln.face!} text={ln.text} bot={ln.bot} fine={fine} />}
                {bubble}
              </div>
            )
          })}
        </div>
      )}

      {/* 오른쪽 가장자리에서 떠오르는 하트 (라이브 방송처럼) */}
      {hearts.map((p) => (
        <span
          key={p.id}
          className="hype-heart fixed right-[calc(var(--sr)+20px)] z-[35]"
          style={{ top: p.y, fontSize: p.size, animationDuration: `${p.dur}ms`, animationDelay: `${p.delay}ms`, ['--dx' as string]: `${p.dx}px` }}
        >
          {p.ch}
        </span>
      ))}

      {fine && (
        <>
          <Fliers items={fliers.hearts} className="fixed right-[calc(var(--sr)+20px)] z-[35]" />
          <Fliers items={fliers.rain} className="fixed z-[36]" />
          <Fliers items={fliers.coins} className="fixed z-[38]" />
        </>
      )}

      {/* 큰 폭발 */}
      {flashId > 0 &&
        (fine ? (
          <div key={flashId} className="contents">
            <div className="fx-flash-warm fixed inset-0 z-[34] opacity-0" />
            <div className="fx-flash-core fixed inset-0 z-[34] opacity-0" />
          </div>
        ) : (
          <div key={flashId} className="hype-flash fixed inset-0 z-[34]" />
        ))}
      {rain.map((p) => (
        <span
          key={p.id}
          className="hype-rain fixed -top-12 z-[36]"
          style={{ left: `${p.x}%`, fontSize: p.size, animationDuration: `${p.dur}ms`, animationDelay: `${p.delay}ms`, ['--dx' as string]: `${p.dx}px` }}
        >
          {p.ch}
        </span>
      ))}
      {stamp && (
        <div key={stamp.id} className="fixed left-[calc(50%+var(--shift))] z-[37] -translate-x-1/2 -translate-y-1/2" style={{ top: stamp.y }}>
          {fine ? (
            <span className={`hype-title hype-stamp-${stamp.tone} relative block leading-none whitespace-nowrap`} style={{ fontSize: stampSize(stamp.text) }}>
              {/* 첫 글자가 닿는 때(약 0.16초)에 둘레가 터진다 */}
              <Impact color="currentColor" rays={stamp.tone !== 'bad'} delay={150} />
              <SlamText text={stamp.text} className="fx-stamp fx-slam relative" />
            </span>
          ) : (
            <span className={`hype-title hype-stamp hype-stamp-${stamp.tone} block leading-none whitespace-nowrap`} style={{ fontSize: stampSize(stamp.text) }}>
              {stamp.text}
            </span>
          )}
        </div>
      )}
      {donate && (
        <div
          key={donate.id}
          className={(fine ? 'fx-donate' : 'hype-donate') + ' fixed right-[calc(var(--sr)+16px)] left-[calc(var(--sl)+16px)] z-[37] flex flex-col items-center gap-0.5 rounded-2xl border-2 border-warning bg-black/80 px-4 py-3 text-center text-white shadow-xl backdrop-blur' + (donate.amount >= 30000 ? ' hype-donate-big' : '')}
          style={{ top: donate.top, ...(fine ? { ['--life' as string]: donate.amount >= 30000 ? '3400ms' : '3000ms' } : { animationDuration: donate.amount >= 30000 ? '3.4s' : '3s' }) }}
        >
          {fine && <span className="fx-sheen" />}
          <span className="hype-title text-lead break-keep text-balance">
            <span className={cn(fine && 'fx-gift')}>{donate.gift.emoji}</span> <span style={{ color: colorOf(donate.nick) }}>{donate.nick}</span>
            {donate.gift.mid}
            <span className="text-warning">
              {fine ? <CountUp from={0} to={donate.amount} delay={260} ms={620} hold /> : donate.amount.toLocaleString()}
              {donate.gift.unit}
            </span>
            {donate.gift.tail}
          </span>
          <span className={cn('text-meta text-white/85', fine && 'fx-msg')}>「{donate.msg}」</span>
        </div>
      )}
    </div>
  )
}

/** 도장 글씨 크기: 보통 3rem, 글자가 많으면(「10연속 완판!」) 화면 폭에 들어가게 줄인다. 한글 한 자를 1.15, 숫자와 부호를 0.65 로 어림 */
function stampSize(text: string): string {
  const em = [...text].reduce((n, c) => n + (/[가-힣]/.test(c) ? 1.15 : 0.65), 0)
  return `min(3rem, calc((100vw - 56px) / ${em.toFixed(2)}))`
}

function topBarBottom() {
  const hd = document.querySelector('header.top-bar')
  return hd ? hd.getBoundingClientRect().bottom : 0
}

/**
 * 가리면 안 되는 것(글자·그림·입력칸)을 모아, 위 막대 아래 ~ 아래 단추 줄 사이의 빈 띠 중 채팅 자리를 고른다.
 * 아래 단추 줄 바로 위 띠가 세 줄 이상 들어가면 거기(카드 아래), 아니면 가장 큰 띠의 아래쪽.
 */
function freeBand(): Band {
  const vh = window.innerHeight
  const top0 = topBarBottom()
  const bars = [...document.querySelectorAll<HTMLElement>('.action-bar')].map((b) => b.getBoundingClientRect()).filter((r) => r.height > 0 && r.top < vh)
  const barTop = bars.length ? Math.max(...bars.map((r) => r.top)) : vh - 24
  // 단추 줄 윗여백(흐림 띠)까지는 써도 된다
  const floor = Math.min(vh - 8, barTop + 22)
  const spans: [number, number][] = []
  const add = (r: DOMRect) => {
    if (r.width < 1 || r.height < 1) return
    const a = Math.max(r.top, top0)
    const b = Math.min(r.bottom, floor)
    if (b > a) spans.push([a, b])
  }
  const hidden = (el: Element | null) => {
    if (!el || el.closest('.action-bar, [data-hype], header')) return true
    const cv = (el as HTMLElement & { checkVisibility?: (o: object) => boolean }).checkVisibility
    return cv ? !cv.call(el, { opacityProperty: true, visibilityProperty: true }) : false
  }
  const root = document.querySelector('[data-hype-root]') ?? document.body
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent?.trim() || hidden(n.parentElement)) continue
    range.selectNodeContents(n)
    for (const r of range.getClientRects()) add(r)
  }
  // 단추는 그림보다 큰 테두리까지 (12/21: 듣기 카드의 둥근 재생 단추 윗부분을 덮었다). 카드 전체가 단추인 것은 빈칸이 다 사라지니 뺀다
  root.querySelectorAll('button, [role="button"]').forEach((el) => {
    const r = el.getBoundingClientRect()
    if (r.height <= 120 && !hidden(el)) add(r)
  })
  root.querySelectorAll('img, svg, canvas, video, input, textarea, select, [role="img"], [role="progressbar"]').forEach((el) => !hidden(el) && add(el.getBoundingClientRect()))
  // 빈 띠 찾기
  spans.sort((x, y) => x[0] - y[0])
  const gaps: Band[] = []
  let cur = top0
  for (const [a, b] of spans) {
    if (a > cur) gaps.push({ top: cur, bottom: a })
    cur = Math.max(cur, b)
  }
  if (floor > cur) gaps.push({ top: cur, bottom: floor })
  const room = (g: Band) => g.bottom - g.top
  const last = gaps.length && gaps[gaps.length - 1].bottom >= floor - 1 ? gaps[gaps.length - 1] : null
  const best = last && room(last) >= 100 ? last : gaps.reduce<Band | null>((m, g) => (!m || room(g) > room(m) ? g : m), null)
  // 빈 띠가 없으면 아래 단추 줄 윗여백(32px) 안에 얇은 한 줄 — 입력칸에 닿지 않게 단추 줄 윗변 바로 아래부터
  if (!best || room(best) < 40) return { top: barTop + 3, bottom: barTop + 27 }
  // 한 번에 다섯 줄쯤만 (빈 띠의 아래쪽에 붙여서, 아래 글자와는 10px 띄움)
  const bottom = best.bottom - 10
  return { top: Math.max(best.top + 8, bottom - 180), bottom, gapTop: best.top }
}
