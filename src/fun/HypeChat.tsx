import { useEffect, useRef, useState } from 'react'
import { sfx } from '@/lib/sfx'
import { hype, onHype, type HypeEv, type HypeLine, type HypeShow } from './hype'

/*
 * 주접 채팅 화면 (도파민 모드, 12/13). 학습 화면 위에 떠서 누르기를 막지 않는다 (pointer-events: none).
 * 채팅은 글자·그림·입력칸을 가리지 않는 가장 큰 빈 띠(아래쪽 단추 줄 바로 위를 먼저)에 쌓였다 사라진다.
 * 빈 띠가 없으면(자판이 올라왔을 때 등) 아래 단추 줄 윗여백에 한 줄만.
 * 하트는 오른쪽 가장자리에서 떠오르고, 큰 폭발 때만 도장 글씨·이모지 비·후원 알림·번쩍.
 */

const NICK_COLORS = ['#ff8a8a', '#ffcf6b', '#8fe3a1', '#7cc8ff', '#c9a2ff', '#ff9de2', '#6ee7e0', '#ffb37c']
const colorOf = (s: string) => NICK_COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % NICK_COLORS.length]
const HEARTS = { love: ['❤️', '🧡', '💛', '💜', '💙', '👍', '😍'], pat: ['🫶', '🙏', '💪', '🍀'] }
const LINE_MS = 3600
const LINE_GAP = { small: 280, big: 170 }

interface Band {
  top: number
  bottom: number
  /** 채팅을 붙인 빈 띠의 윗변 (도장 글씨는 채팅 위 남은 빈자리에) */
  gapTop?: number
}
interface Line extends HypeLine {
  id: number
  color: string
  leaving?: boolean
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

/** 학습 화면에 하나만 둔다. outro 를 주면 뜨자마자 그 일로 한 번 반응 (한 판 끝 화면) */
export function HypeChat({ outro }: { outro?: HypeEv }) {
  const [lines, setLines] = useState<Line[]>([])
  const [band, setBand] = useState<Band | null>(null)
  const [hearts, setHearts] = useState<Particle[]>([])
  const [rain, setRain] = useState<Particle[]>([])
  const [stamp, setStamp] = useState<{ id: number; text: string; tone: string; y: number } | null>(null)
  const [donate, setDonate] = useState<{ id: number; nick: string; amount: number; msg: string; top: number } | null>(null)
  const [flashId, setFlashId] = useState(0)
  const [viewers, setViewers] = useState(() => 800 + Math.floor(Math.random() * 600))
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const later = (ms: number, f: () => void) => {
    const t = setTimeout(() => {
      timers.current.delete(t)
      f()
    }, ms)
    timers.current.add(t)
  }

  useEffect(() => {
    const ts = timers.current
    const off = onHype((s) => play(s))
    // 제목용 글꼴(네모반듯체)을 미리 받아 둔다 — 첫 도장 글씨가 기본 글꼴로 번쩍이지 않게
    void document.fonts?.load("400 1em 'NemoBandeut'", '폼미쳤다').catch(() => {})
    if (outro) later(500, () => hype(outro))
    return () => {
      off()
      ts.forEach(clearTimeout)
      ts.clear()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function play(s: HypeShow) {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    // 다음 카드·피드백 화면이 그려진 뒤에 빈 곳을 잰다
    later(140, () => {
      const b = freeBand()
      setBand(b)
      const gap = s.big ? LINE_GAP.big : LINE_GAP.small
      s.lines.forEach((ln, i) =>
        later(i * gap, () => {
          const id = next()
          setLines((xs) => [...xs.slice(-7), { ...ln, id, color: ln.bot ? '#9ad0ff' : colorOf(ln.nick) }])
          sfx.chat()
          later(LINE_MS - 320, () => setLines((xs) => xs.map((x) => (x.id === id ? { ...x, leaving: true } : x))))
          later(LINE_MS, () => setLines((xs) => xs.filter((x) => x.id !== id)))
        }),
      )
      if (s.viewers) setViewers((v) => v + s.viewers!)
      if (s.hearts && !reduce) {
        const ps = Array.from({ length: s.hearts }, (_, i) => {
          const set = HEARTS[s.heartSet]
          return { id: next(), ch: set[Math.floor(Math.random() * set.length)], x: 0, y: b.bottom - 8, dx: (Math.random() - 0.5) * 50, dur: 1600 + Math.random() * 900, delay: i * 90 + Math.random() * 120, size: 18 + Math.random() * 10 }
        })
        setHearts((h) => [...h.slice(-30), ...ps])
        const ids = new Set(ps.map((p) => p.id))
        later(3400, () => setHearts((h) => h.filter((p) => !ids.has(p.id))))
      }
      if (s.big) {
        sfx.airhorn()
        if (!reduce) setFlashId(next())
      }
      if (s.stamp) {
        const id = next()
        // 채팅 위 남은 빈자리가 넉넉하면 그 가운데, 아니면 화면 42% 높이 (채팅과 겹치지 않게)
        const above = b.gapTop !== undefined ? b.top - b.gapTop : 0
        const y = above > 90 ? b.gapTop! + above / 2 : window.innerHeight * 0.42
        setStamp({ id, text: s.stamp.text, tone: s.stamp.tone, y })
        later(1300, () => setStamp((x) => (x?.id === id ? null : x)))
      }
      if (s.rain && !reduce) {
        const set = s.rain
        const ps = Array.from({ length: 18 }, () => ({ id: next(), ch: set[Math.floor(Math.random() * set.length)], x: Math.random() * 100, y: 0, dx: (Math.random() - 0.5) * 80, dur: 1400 + Math.random() * 900, delay: Math.random() * 500, size: 22 + Math.random() * 14 }))
        setRain(ps)
        const ids = new Set(ps.map((p) => p.id))
        later(3000, () => setRain((r) => r.filter((p) => !ids.has(p.id))))
      }
      if (s.donate) {
        const d = s.donate
        // 뿔피리(0.75초)가 끝날 즈음 후원 알림 + 후원 곡 (금액이 클수록 길고 화려하게)
        later(s.big ? 700 : 300, () => {
          const id = next()
          sfx.donate(d.amount >= 30000 ? 3 : d.amount >= 5000 ? 2 : 1)
          setDonate({ id, ...d, top: topBarBottom() + 8 })
          later(d.amount >= 30000 ? 3400 : 3000, () => setDonate((x) => (x?.id === id ? null : x)))
        })
      }
    })
  }

  const h = band ? band.bottom - band.top : 0
  return (
    <div data-hype aria-hidden className="pointer-events-none">
      {/* 채팅: 아래부터 쌓이고, 넘치면 위가 흐려지며 잘린다 */}
      {band && lines.length > 0 && (
        <div className="hype-chat fixed left-4 z-[35] flex flex-col justify-end gap-1 overflow-hidden" style={{ top: band.top, height: h, right: 64 }}>
          {h >= 96 && (
            <span className="hype-live mb-0.5 self-start rounded-md bg-danger px-1.5 py-px text-[11px] font-black tracking-wide text-white">
              LIVE · 👀 {viewers >= 10000 ? `${(viewers / 10000).toFixed(1)}만` : viewers.toLocaleString()}
            </span>
          )}
          {lines.map((ln) => (
            <div
              key={ln.id}
              className={
                'flex max-w-full shrink-0 items-baseline gap-1.5 self-start rounded-2xl bg-black/60 px-3 py-1 text-[14px] leading-5 text-white shadow-md backdrop-blur-sm ' +
                (ln.leaving ? 'hype-line-out' : 'hype-line-in') +
                (ln.reply ? ' ml-5' : '') +
                (ln.bot ? ' ring-1 ring-sky-300/50' : '')
              }
            >
              <span className="shrink-0 font-bold" style={{ color: ln.color }}>
                {ln.reply && <span className="mr-1 text-white/60">ㄴ</span>}
                {ln.nick}
              </span>
              {/* 🤖 줄은 길어서(최대 50자쯤) 세 줄까지, 나머지는 두 줄 */}
              <span className={(ln.bot ? 'line-clamp-3' : 'line-clamp-2') + ' break-keep'}>{ln.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* 오른쪽 가장자리에서 떠오르는 하트 (라이브 방송처럼) */}
      {hearts.map((p) => (
        <span
          key={p.id}
          className="hype-heart fixed right-5 z-[35]"
          style={{ top: p.y, fontSize: p.size, animationDuration: `${p.dur}ms`, animationDelay: `${p.delay}ms`, ['--dx' as string]: `${p.dx}px` }}
        >
          {p.ch}
        </span>
      ))}

      {/* 큰 폭발 */}
      {flashId > 0 && <div key={flashId} className="hype-flash fixed inset-0 z-[34]" />}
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
        <div key={stamp.id} className="fixed left-1/2 z-[37] -translate-x-1/2 -translate-y-1/2" style={{ top: stamp.y }}>
          <span className={`hype-title hype-stamp hype-stamp-${stamp.tone} block text-[48px] leading-none whitespace-nowrap`}>{stamp.text}</span>
        </div>
      )}
      {donate && (
        <div
          key={donate.id}
          className={'hype-donate fixed inset-x-4 z-[37] flex flex-col items-center gap-0.5 rounded-2xl border-2 border-warning bg-black/80 px-4 py-3 text-center text-white shadow-xl backdrop-blur' + (donate.amount >= 30000 ? ' hype-donate-big' : '')}
          style={{ top: donate.top, animationDuration: donate.amount >= 30000 ? '3.4s' : '3s' }}
        >
          <span className="hype-title text-[17px]">
            💸 <span style={{ color: colorOf(donate.nick) }}>{donate.nick}</span>님이 <span className="text-warning">{donate.amount.toLocaleString()}원</span> 후원!
          </span>
          <span className="text-[13px] text-white/85">「{donate.msg}」</span>
        </div>
      )}
    </div>
  )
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
  root.querySelectorAll('img, svg, canvas, video, input, textarea, select, [role="img"]').forEach((el) => !hidden(el) && add(el.getBoundingClientRect()))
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
  if (!best || room(best) < 40) return { top: barTop - 6, bottom: floor }
  // 한 번에 다섯 줄쯤만 (빈 띠의 아래쪽에 붙여서, 아래 글자와는 10px 띄움)
  const bottom = best.bottom - 10
  return { top: Math.max(best.top + 8, bottom - 180), bottom, gapTop: best.top }
}
