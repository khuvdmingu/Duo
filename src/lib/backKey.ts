import { useEffect, useRef } from 'react'
import { foldMoving } from './fold'

/*
 * 휴대폰 뒤로 키 (12/14 U1). 화면의 「뒤로」와 같은 일을 하게 한 곳에서 받는다.
 *
 * 예전: 화면마다 history 에 한 칸씩 쌓고 popstate 를 따로 들었다. 지킴이가 없는 화면(설정 · 단어장 · 통계 · 지문 · 도감 …)에서는
 * 뒤로 키가 아무 일도 안 하거나 앱이 내려갔고, 쌓인 칸은 빠지지 않아 홈에서 뒤로 키가 여러 번 헛돌았다.
 *
 * 지금: history 에는 표식 한 칸만 둔다. 뒤로 키(popstate)가 오면 맨 위에 등록된 화면의 「뒤로」를 부르고 표식을 다시 건다.
 * 등록된 화면이 없으면(홈) 그대로 둔다 → 한 번 더 누르면 앱이 닫힌다.
 * 윗줄(TopBar)이 onBack 을 저절로 등록하므로, 윗줄이 있는 화면은 따로 부르지 않아도 된다.
 * 나갈지 묻는 화면은 useBackGuard(leave) 를 직접 부른다 — 화면의 effect 가 윗줄보다 나중에 돌아 맨 위에 올라간다.
 *
 * 아이폰과 맥 사파리는 다르게 한다 (12/24 사용자: 「듀오에서 뒤로 가는 제스처가 안 먹는다」).
 * WebKit 은 손가락 동작 없이 쌓은 칸이 맨 위에 있으면 건너뛰고, 더 갈 곳이 없으면 밀어서 뒤로 가기를 아예 시작하지 않는다
 * (bugs.webkit.org 241885, 241932, 248303). popstate 안에서 다시 건 표식이 바로 그 칸이라, 한 번 뒤로 간 다음부터 제스처가 죽었다.
 * 그래서 여기서는 (1) 누를 때(click)만 칸을 쌓고 (2) 잇달아 밀어도 되게 등록된 화면 수보다 두 칸 넉넉히 두고
 * (3) 그래도 칸이 없으면 왼쪽 끝에서 민 손가락을 직접 알아챈다. 홈에 칸이 남아도 앱이 닫히는 기기가 아니라서 해롭지 않다.
 * 아이폰 앱(feat/ios)은 카패시터가 웹뷰의 밀어서 뒤로 가기를 켜지 않아서 늘 (3) 으로만 돈다.
 */
const stack: { current: () => void }[] = []
let armed = false

export const isAppleWebKit = (ua: string) => /iPhone|iPad|iPod|Macintosh/.test(ua) && !/Chrome\/|Firefox\//.test(ua)
const APPLE = typeof window !== 'undefined' && typeof navigator !== 'undefined' && isAppleWebKit(navigator.userAgent)

function arm() {
  if (armed || APPLE || typeof window === 'undefined') return
  window.history.pushState({ duoBack: true }, '')
  armed = true
}

// 스크롤 자리는 앱이 다룬다 (scrollMemory.ts, 설정 메뉴). 그냥 두면 뒤로 키 뒤에 브라우저가 옛 자리(대개 맨 위)로 다시 옮긴다 (12/23)
if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) window.history.scrollRestoration = 'manual'

if (typeof window !== 'undefined' && !APPLE)
  window.addEventListener('popstate', () => {
    armed = false
    const top = stack.at(-1)
    if (!top) return
    arm()
    top.current()
  })

/* ---------------- 아이폰, 맥 사파리 ---------------- */

/** 등록된 화면 수보다 더 쌓아 둘 칸. 누르지 않고 잇달아 두 번 밀어도 되게 */
const SPARE = 2
const MOST = 8
/** 왼쪽 끝에서 이만큼 안에서 시작해 이만큼 넘게 옆으로 밀면 뒤로 */
const EDGE = 24
const SWIPE = 60
/** 스스로 옆으로 끄는 것 위에서는 우리가 끼어들지 않는다 */
const DRAGS = '[data-swipe], input, textarea, [role="slider"]'

export const isEdgeSwipe = (dx: number, dy: number, ms: number) => dx >= SWIPE && Math.abs(dy) < dx * 0.6 && ms < 900

if (APPLE) {
  const at = (s: unknown) => {
    const n = (s as { duoBack?: unknown } | null)?.duoBack
    return typeof n === 'number' ? n : 0
  }
  // 지금 서 있는 칸 번호 (0 = 앱을 연 칸). 새로고침해도 칸은 남으므로 history 에서 읽는다
  let depth = at(window.history.state)
  let poppedAt = -1
  // capture: 화면을 여는 단추의 onClick 보다 먼저, 손가락 동작 안에서 쌓는다
  window.addEventListener(
    'click',
    () => {
      const want = Math.min(stack.length + SPARE, MOST)
      while (depth < want) window.history.pushState({ duoBack: ++depth }, '')
    },
    true,
  )
  window.addEventListener('popstate', (e) => {
    const n = at(e.state)
    const back = n < depth
    depth = n
    poppedAt = performance.now()
    // 오른쪽 끝에서 밀어 「앞으로」 온 것이면 아무 일도 하지 않는다
    if (back) stack.at(-1)?.current()
  })

  // 사파리가 제스처를 시작하면 여기에는 touchcancel 이 온다. touchend 까지 왔으면 사파리는 뒤로 가지 않은 것이다
  let from: { x: number; y: number; t: number } | null = null
  window.addEventListener(
    'touchstart',
    (e) => {
      const t = e.touches[0]
      const free = e.touches.length === 1 && !!t && t.clientX <= EDGE && !foldMoving() && !(e.target as Element | null)?.closest?.(DRAGS)
      from = free ? { x: t.clientX, y: t.clientY, t: performance.now() } : null
    },
    { capture: true, passive: true },
  )
  window.addEventListener('touchcancel', () => void (from = null), { capture: true, passive: true })
  window.addEventListener(
    'touchend',
    (e) => {
      const a = from
      const t = e.changedTouches[0]
      from = null
      if (!a || !t || !isEdgeSwipe(t.clientX - a.x, t.clientY - a.y, performance.now() - a.t)) return
      // 만에 하나 둘 다 오면 한 번만
      setTimeout(() => poppedAt < a.t && stack.at(-1)?.current(), 80)
    },
    { capture: true, passive: true },
  )
}

/** 뒤로 가기를 받을 곳을 맨 위에 올린다. 돌려준 함수를 부르면 내린다 */
export function addBack(h: { current: () => void }) {
  stack.push(h)
  arm()
  return () => {
    const i = stack.indexOf(h)
    if (i >= 0) stack.splice(i, 1)
  }
}

/** 이 화면이 떠 있는 동안 휴대폰 뒤로 키를 onBack 으로 받는다. onBack 이 없으면 아무것도 안 한다 */
export function useBackGuard(onBack?: () => void) {
  const ref = useRef(onBack)
  ref.current = onBack
  const has = !!onBack
  useEffect(() => {
    if (!has) return
    return addBack({ current: () => ref.current?.() })
  }, [has])
}
