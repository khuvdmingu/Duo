import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

/*
 * 폴더블 (12/24): 접을 때와 펼 때를 한 곳에서 알아채고, 화면과 카드 시계가 같은 신호를 쓰게 한다.
 * - 접힘은 창의 「폭」이 크게 바뀌는 것으로 안다. 자판은 높이만 바꾸므로 여기에 걸리지 않는다.
 *   안드로이드 웹뷰는 자세 감지(Device Posture)를 지원하지 않고, Z 폴드8 은 플렉스 모드가 없어서 폭이면 충분하다.
 *   화면 돌리기, 화면 나누기도 폭이 바뀌니 같은 길로 간다.
 * - 바뀌는 동안(moving) 카드 시계를 멈춘다. 바뀐 직후(guarding)에는 가장자리에 스친 손가락을 무시한다.
 * - html 에 data-win(narrow, wide)과 data-panes(one, two)를 달아 CSS 가 배치를 고른다.
 *   배치는 CSS 로만 바꾼다: 컴포넌트를 갈아 끼우면 쓰던 글과 커서가 사라진다.
 */

/** 이 폭부터 펼친 화면 (안드로이드와 웹이 함께 쓰는 600 기준) */
export const WIDE_W = 600
/** 두 칸을 나란히 놓을 수 있는 폭 (한 칸이 340 은 되게) */
const TWO_W = 720
/** 세로로 든 펼친 화면은 이 폭은 되어야 두 칸 */
const TWO_PORTRAIT_W = 840
/** 마지막으로 크기가 바뀐 뒤 화면이 자리 잡고 눈이 따라올 때까지 */
export const SETTLE_MS = 700
/** 바뀐 직후 누름을 무시하는 시간 (시계보다 짧게: 펴자마자 누른 단추가 안 먹으면 답답하다) */
export const GUARD_MS = 350

export type WinSize = 'narrow' | 'wide'
export const winOf = (w: number): WinSize => (w >= WIDE_W ? 'wide' : 'narrow')

/** 접었거나 폈나: 폭이 15% 넘게 바뀜 */
export const isTurn = (from: number, to: number) => from > 0 && to > 0 && Math.abs(to - from) / Math.min(from, to) > 0.15

/**
 * 두 칸으로 놓을까. 가로인지는 창이 아니라 화면(screen)으로 본다:
 * 세로로 든 채 자판이 올라오면 창이 가로로 길어져서, 창으로 보면 글을 쓰는 도중에 배치가 바뀐다
 */
export const isTwoPane = (w: number, screenW: number, screenH: number) => w >= TWO_PORTRAIT_W || (w >= TWO_W && screenW > screenH)

/**
 * 접은 아이폰 듀오의 카메라 자리 (12/24 사용자: 「접으면 카메라에 설정 단추가 가려진다」).
 * 접은 화면은 폭 466 이고 오른쪽 84 가 시계와 카메라 자리다. 보통은 safe-area-inset-right 로 알려 주지만 홈 화면에 깐 웹앱은 문서가 없어서,
 * 창이 466 을 다 쓰면 값이 0 이어도 비우고(side), 이미 빠진 382(돌리면 594)로 오면 또 비우지 않는다(inside).
 * 다른 아이폰에는 없는 폭이라 이것만으로 가린다
 */
export const camOf = (ua: string, w: number): 'side' | 'inside' | null =>
  !/iPhone/.test(ua) ? null : Math.abs(w - 466) <= 2 ? 'side' : Math.abs(w - 382) <= 2 || Math.abs(w - 594) <= 2 ? 'inside' : null

/* ---------------- 카드 시계 ---------------- */

/**
 * 답한 시간을 재되 멈춘 동안은 뺀다.
 * turned = 이 카드를 푸는 동안 접거나 폈다, away = 그동안 화면을 떠났거나 창이 덮였다.
 * 멈춘 사이에도 머릿속으로는 떠올릴 수 있으니, 이 표시가 있으면 「바로 앎」을 주지 않는다 (grading.ts capBroken)
 */
export class CardClock {
  private start = 0
  private stopped = 0
  private since: number | null = null
  turned = false
  away = false

  reset(now: number, why: { turn: boolean; away: boolean }) {
    this.start = now
    this.stopped = 0
    this.turned = false
    this.away = false
    this.since = null
    this.set(now, why)
  }
  /** 멈출 까닭이 하나라도 있으면 멈추고, 모두 없어지면 다시 간다 */
  set(now: number, why: { turn: boolean; away: boolean }) {
    if (why.turn) this.turned = true
    if (why.away) this.away = true
    const stop = why.turn || why.away
    if (stop && this.since === null) this.since = now
    if (!stop && this.since !== null) {
      this.stopped += now - this.since
      this.since = null
    }
  }
  elapsed(now: number) {
    return now - this.start - this.stopped - (this.since === null ? 0 : now - this.since)
  }
}

/* ---------------- 접힘 신호 ---------------- */

let installed = false
let stableW = 0
let moving = false
let timer: ReturnType<typeof setTimeout> | undefined
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
const subscribe = (f: () => void) => {
  subs.add(f)
  return () => void subs.delete(f)
}

function mark() {
  const d = document.documentElement.dataset
  d.win = winOf(window.innerWidth)
  d.panes = isTwoPane(window.innerWidth, window.screen.width, window.screen.height) ? 'two' : 'one'
  const cam = camOf(navigator.userAgent, window.innerWidth)
  if (cam) d.cam = cam
  else delete d.cam
}

/*
 * 보던 자리: 폭이 바뀌면 글이 다시 흘러서, 같은 스크롤 값이 다른 문장을 가리킨다.
 * 화면 위쪽 4분의 1 높이에 있던 글을 기억해 두었다가, 접거나 편 뒤 그 글을 같은 높이로 되돌린다.
 * 크롬이 스스로 자리를 지키는 기능은 칸 너비를 스타일로 바꿀 때는 쉬어서 직접 한다
 */
const ANCHOR = 0.25
let anchor: { el: Element; frac: number } | null = null
let anchorTimer: ReturnType<typeof setTimeout> | undefined
function keepAnchor() {
  if (moving) return
  anchor = null
  if (window.scrollY < 16) return
  const y = window.innerHeight * ANCHOR
  const el = document.elementFromPoint(window.innerWidth / 2, y)
  if (!el || el === document.body || el === document.documentElement || el.id === 'root') return
  const r = el.getBoundingClientRect()
  if (r.height > 0) anchor = { el, frac: (y - r.top) / r.height }
}
function backToAnchor() {
  if (!anchor?.el.isConnected) return
  const r = anchor.el.getBoundingClientRect()
  if (r.height > 0) window.scrollBy(0, r.top + anchor.frac * r.height - window.innerHeight * ANCHOR)
}

const editable = (el: Element | null): el is HTMLElement => el instanceof HTMLElement && el.matches('input, textarea, [contenteditable="true"]')

/** 앱을 시작할 때 한 번 (main.tsx). 첫 그림 전에 불러야 배치가 번쩍이지 않는다 */
export function installFold() {
  if (installed || typeof window === 'undefined') return
  installed = true
  stableW = window.innerWidth
  mark()
  let lastW = stableW
  const settle = () => {
    // window.innerWidth 를 다시 읽지 않는다: 화면이 꺼진 사이에는 폭이 먼저 바뀌고 resize 는 나중에 온다.
    // 새 폭을 여기서 기준으로 삼으면 뒤이어 온 resize 가 「안 바뀜」으로 보여 접힘을 놓친다
    stableW = lastW
    moving = false
    // 쓰던 칸이 새 배치에서 화면 밖이나 아래 단추 뒤로 가지 않게. 커서와 글은 그대로 있다
    const el = document.activeElement
    if (editable(el)) el.scrollIntoView({ block: 'nearest' })
    emit()
    // 기준 글은 새로 잡지 않는다: 그대로 두어야 폈다가 바로 접을 때 처음 자리로 정확히 돌아온다. 손으로 스크롤하면 그때 새로 잡는다
  }
  window.addEventListener(
    'scroll',
    () => {
      clearTimeout(anchorTimer)
      anchorTimer = setTimeout(keepAnchor, 120)
    },
    { passive: true },
  )
  window.addEventListener('resize', () => {
    mark()
    if (window.innerWidth !== lastW) {
      lastW = window.innerWidth
      backToAnchor()
    }
    if (!moving && !isTurn(stableW, window.innerWidth)) {
      // 조금씩 바뀌는 폭(화면 나누기 막대를 천천히 끌 때)은 모아서 본다: 기준은 옮기지 않는다
      return
    }
    guard()
    clearTimeout(timer)
    timer = setTimeout(settle, SETTLE_MS)
    if (!moving) {
      moving = true
      emit()
    }
  })
}

/** 접고 펼 때 가장자리를 쥔 손가락이 카드를 밀거나 단추를 누르지 않게. 늘 달아 두면 스크롤이 느려져서 바뀐 직후에만 단다 */
const block = (e: Event) => {
  e.stopPropagation()
  if (e.cancelable) e.preventDefault()
}
const GUARDED = ['pointerdown', 'touchstart', 'click']
let guardTimer: ReturnType<typeof setTimeout> | undefined
function guard() {
  for (const t of GUARDED) window.addEventListener(t, block, { capture: true, passive: false })
  clearTimeout(guardTimer)
  guardTimer = setTimeout(() => GUARDED.forEach((t) => window.removeEventListener(t, block, { capture: true })), GUARD_MS)
}

/** 지금 접거나 펴는 중인가 */
export const foldMoving = () => moving
export const useFoldMoving = () => useSyncExternalStore(subscribe, foldMoving, () => false)

/** 지금 창 크기 (답 기록에 남긴다: 접은 화면과 펼친 화면의 타자 속도를 나중에 견주려고) */
export const winNow = (): WinSize => winOf(typeof window === 'undefined' ? 0 : window.innerWidth)

/** 화면이 꺼졌거나 앱이 가려졌나. 접으면 바깥 화면으로 이어지지 않고 꺼지는 설정이 많다 */
export function usePageHidden() {
  const [hidden, setHidden] = useState(typeof document !== 'undefined' && document.hidden)
  useEffect(() => {
    const on = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  return hidden
}

/** 카드 하나의 시계. id 가 바뀌면 처음부터. covered = 창이나 메뉴가 카드를 덮었다 */
export function useCardClock(id: string, covered = false) {
  const turn = useFoldMoving()
  const hidden = usePageHidden()
  const away = covered || hidden
  const clock = useRef<CardClock>(null as unknown as CardClock)
  if (!clock.current) {
    clock.current = new CardClock()
    clock.current.reset(performance.now(), { turn, away })
  }
  useEffect(() => clock.current.reset(performance.now(), { turn, away }), [id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => clock.current.set(performance.now(), { turn, away }), [turn, away])
  return { clock: clock.current, paused: turn || away, elapsed: () => clock.current.elapsed(performance.now()) }
}
