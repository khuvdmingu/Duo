import { useEffect, useRef, type RefObject } from 'react'

/*
 * 아래에서 올라온 창을 끌어내려 닫기 (12/22).
 *
 * - 손가락이 처음 움직인 방향으로 한 번만 정한다: 아래로 끌면 창이 따라오고, 위나 옆이면 그 손짓 내내 끼어들지 않는다.
 * - 안에 스크롤되는 목록이 있으면 맨 위까지 올라와 있을 때만 끌린다. 읽다가 위로 되돌리는 손짓에 창이 닫히지 않게.
 * - 조금 끌다 놓으면 제자리로 돌아가고, 많이 끌거나 빠르게 튕기면 끝까지 내려간 뒤 닫힌다.
 */

/** 손을 뗐을 때 닫을까. dy = 끌어내린 거리(px), height = 창 높이, v = 손을 뗄 때 빠르기(px/ms, 아래가 +) */
export function closesOnRelease(dy: number, height: number, v: number): boolean {
  if (dy < 24 || v < -0.2) return false // 살짝 스친 것, 도로 올리는 중
  return v > 0.5 || dy > Math.min(140, height * 0.3)
}

/** 손가락 아래에서 창까지 올라가며, 이미 아래로 스크롤해 둔 칸이 있는지 */
function scrolledDown(from: Element | null, panel: Element): boolean {
  for (let el = from; el; el = el.parentElement) {
    if (el.scrollTop > 0 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true
    if (el === panel) return false
  }
  return false
}

const SHADE = 0.55 // 뒤 화면을 덮는 어두움 (sheet.tsx 의 bg-black/55)
const OUT_MS = 180

/** panel 을 끌어내려 닫는다. on 이 false 면 아무것도 안 한다. shade 는 뒤의 어두운 막 (끌수록 옅어진다) */
export function useDragClose(panel: RefObject<HTMLElement | null>, shade: RefObject<HTMLElement | null>, on: boolean, onClose: () => void) {
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const el = panel.current
    if (!on || !el) return
    let mode: 'wait' | 'drag' | 'off' = 'off'
    let x0 = 0
    let y0 = 0
    let dy = 0
    let trail: { y: number; t: number }[] = []
    let timer = 0

    const place = (y: number, ms: number) => {
      const p = Math.min(1, y / (el.offsetHeight || 1))
      el.style.transition = ms ? `transform ${ms}ms cubic-bezier(.2,.8,.2,1)` : 'none'
      el.style.transform = y ? `translateY(${y}px)` : ''
      const s = shade.current
      if (s) {
        s.style.transition = ms ? `background-color ${ms}ms linear` : 'none'
        s.style.backgroundColor = y ? `rgb(0 0 0 / ${(SHADE * (1 - p)).toFixed(3)})` : ''
      }
    }
    const start = (e: TouchEvent) => {
      if (timer) return // 내려가는 중
      const t = e.touches[0]
      const from = e.target as Element
      // 두 손가락, 밀어서 고르는 막대, 돌리는 바퀴(data-nodrag), 글 쓰는 칸(글을 끌어 고르는 손짓), 이미 스크롤해 둔 목록은 건드리지 않는다
      if (e.touches.length > 1 || from.closest('input[type=range], textarea, [data-nodrag]') || scrolledDown(from, el)) {
        if (mode === 'drag') place(0, OUT_MS)
        mode = 'off'
        return
      }
      mode = 'wait'
      x0 = t.clientX
      y0 = t.clientY
      dy = 0
      trail = []
    }
    const move = (e: TouchEvent) => {
      if (mode === 'off') return
      const t = e.touches[0]
      const dx = t.clientX - x0
      let down = t.clientY - y0
      if (mode === 'wait') {
        if (Math.abs(dx) < 4 && Math.abs(down) < 4) return
        // cancelable 이 false 면 브라우저가 이미 스크롤을 시작한 것
        if (down <= Math.abs(dx) || !e.cancelable) {
          mode = 'off'
          return
        }
        mode = 'drag'
        y0 = t.clientY // 여기까지 움직인 만큼 창이 튀지 않게 이 자리부터 잰다
        down = 0
        // 올라오는 움직임(sheet-in)이 끝 모양을 붙들고 있어 꺼야 따라온다
        el.style.animation = 'none'
      }
      e.preventDefault()
      dy = Math.max(0, down)
      trail = [...trail.filter((p) => e.timeStamp - p.t < 90), { y: t.clientY, t: e.timeStamp }]
      place(dy, 0)
    }
    const end = (e: TouchEvent) => {
      if (mode !== 'drag') return
      mode = 'off'
      const a = trail[0]
      const b = trail[trail.length - 1]
      // 멈춰 있다가 놓으면 빠르기는 0
      const v = a && b && b.t > a.t && e.timeStamp - b.t < 60 ? (b.y - a.y) / (b.t - a.t) : 0
      if (e.type === 'touchcancel' || !closesOnRelease(dy, el.offsetHeight, v)) {
        place(0, OUT_MS)
        return
      }
      const ms = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : OUT_MS
      place(el.offsetHeight, ms)
      timer = window.setTimeout(() => {
        close.current()
        // 닫지 않기로 한 화면이면 제자리로 (보통은 이미 사라져 이 타이머도 지워졌다)
        timer = window.setTimeout(() => {
          timer = 0
          place(0, OUT_MS)
        }, 200)
      }, ms)
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false }) // 끄는 동안 스크롤을 막아야 해서
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => {
      window.clearTimeout(timer)
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
    }
  }, [on, panel, shade])
}
